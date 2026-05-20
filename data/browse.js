var folder = '';
var image_count = 0;
var mode = 'image';
var submode = 'browse';
var search = '';
var current = '';
var current_elem;
var scroll_timeout;
var folders_scroll_timeout;
var goto_visible_timeout;
var pending_add_timeouts = {};
var thumb_height = 120;

var selection_class = '.item';
var selected_file_per_class = {};

var exif_content = {};
var exif_filter = '';

var multi_selected = new Set();
var last_clicked_item = null;

function $(sel) {
  if (typeof sel === 'string') return document.querySelector(sel);
  return sel;
}

function $$(sel) {
  return Array.from(document.querySelectorAll(sel));
}

function log(msg) {}

function python(command) {
  log('Python command: ' + command);
  window.alert(new Date().getTime() + '|' + command);
}

function set_mode(new_mode) {
  mode = new_mode;
  if (mode === 'folder') {
    scroll_to_selected();
  }
}

function set_font_size(root_font_size) {
  document.documentElement.style.fontSize = root_font_size;
}

function set_thumb_height(new_thumb_height) {
  thumb_height = new_thumb_height;
}

function toggle_fullscreen(fullscreen) {}

function render_folders(data) {
  set_title(data.crumbs);
  data.categories.forEach(function(cat) {
    if (cat) refresh_category(cat);
  });
  on_contents_change();
  var foldersEl = $('#folders');
  if (foldersEl) foldersEl.style.display = '';
}

function on_contents_change() {
  if (search) {
    on_search();
  }
  if (current) {
    select(current);
  }
}

function ensure_category(category_label) {
  var id = get_id(category_label);
  var elem = document.getElementById(id);
  if (!elem) {
    add_folder_category(category_label);
  }
}

function refresh_category(category) {
  var id = get_id(category.label);
  var elem = document.getElementById(id);
  if (!elem) {
    add_folder_category(category.label);
    elem = document.getElementById(id);
  }
  var oldFolders = elem.querySelectorAll('.folder');
  oldFolders.forEach(function(f) { f.remove(); });

  category.items.forEach(function(item) {
    add_folder(category.label, item, '');
  });
}

function set_title(crumbs) {
  var titlePath = $('#title-path');
  titlePath.innerHTML = '';
  for (var i = 0; i < crumbs.length; i++) {
    var part = crumbs[i];
    var span = document.createElement('span');
    span.className = 'crumb clickable match';
    span.setAttribute('file', encode_path(part.path));
    span.setAttribute('filename', esc(part.name));
    span.textContent = part.name;
    titlePath.appendChild(span);
    if (i > 0 && i < crumbs.length - 1) {
      var sep = document.createElement('span');
      sep.textContent = '/';
      titlePath.appendChild(sep);
    }
  }
}

function get_id(s) {
  return s.replace(/[^A-Za-z0-9]/gi, '');
}

function add_folder_category(label) {
  if (label === 'Navigate') {
    var div = document.createElement('div');
    div.className = 'navigation';
    div.id = get_id(label);
    div.setAttribute('label', label);
    var title = $('#title');
    title.insertBefore(div, title.firstChild);
  } else {
    var div = document.createElement('div');
    div.className = 'folder-category';
    div.id = get_id(label);
    div.setAttribute('label', label);
    div.innerHTML = "<div class='folder-category-label'>" + esc(label) + '</div>';
    $('#folders').appendChild(div);
  }
}

function add_folder(category_label, item, style) {
  var div = document.createElement('div');
  div.className = 'folder match';
  div.setAttribute('file', encode_path(item.path));
  div.setAttribute('filename', esc(item.filename));
  div.setAttribute('group', esc(item.group || ''));
  if (style) div.setAttribute('style', style);

  var html = esc(item.label);
  if (item.note) {
    html += "<span class='folder-note'>" + esc(item.note) + '</span>';
  }
  if (item.with_command) {
    html += "<span class='folder-command command' data-command='" +
      item.with_command.command + "'>" + esc(item.with_command.label) + '</span>';
  }
  div.innerHTML = html;

  if (item.path) {
    div.classList.add(item.nofocus ? 'clickable' : 'selectable');
  } else {
    div.classList.add('disabled');
  }

  if (item.icon) {
    var img = document.createElement('img');
    img.className = 'folder-icon';
    img.src = encode_path(item.icon);
    div.insertBefore(img, div.firstChild);
  }
  if (item.type === 'folder' && item.thumb) {
    var height = parseInt(item.thumb.split(':')[1]);
    var placeholder = document.createElement('div');
    placeholder.className = 'folder-thumb-placeholder';
    placeholder.style.minHeight = height + 'px';
    if (item.thumb.indexOf('~~pending~~') !== 0) {
      div.setAttribute('with_thumb', 'true');
      var thumbImg = document.createElement('img');
      thumbImg.className = 'folder-thumb';
      thumbImg.src = encode_path(item.thumb);
      placeholder.appendChild(thumbImg);
    }
    div.appendChild(placeholder);
  }

  var container = document.getElementById(get_id(category_label));
  if (container) container.appendChild(div);
}

function add_folderthumb(path, thumb_path) {
  var elem = document.querySelector(
    ".folder[file='" + encode_path(path) + "'][group=Subfolders]"
  );
  if (elem) {
    elem.setAttribute('with_thumb', 'true');
    var placeholder = elem.querySelector('.folder-thumb-placeholder');
    if (placeholder) {
      var old = placeholder.querySelector('.folder-thumb');
      if (old) old.remove();
      var img = document.createElement('img');
      img.className = 'folder-thumb';
      img.src = encode_path(thumb_path);
      placeholder.appendChild(img);
    }
  }
}

function add_group(label, is_first) {
  var h2 = document.createElement('h2');
  h2.className = 'group ' + (is_first ? 'first' : 'non-first');
  h2.setAttribute('label', esc(label));
  h2.textContent = label;
  $('#images').appendChild(h2);
}

function add_image_div(intended_folder, file, name, selected, show_caption, group, thumb, thumb_width) {
  if (intended_folder != folder || file.indexOf(folder) !== 0) {
    return;
  }

  var div = document.createElement('div');
  div.className = 'item selectable match';
  div.setAttribute('file', encode_path(file));
  div.setAttribute('filename', esc(name));
  div.setAttribute('group', esc(group || ''));
  if (thumb) div.setAttribute('with_thumb', 'true');

  var w = thumb ? 'initial' : thumb_width ? thumb_width + 'px' : (thumb_height * 3 / 2) + 'px';
  div.style.width = w;
  div.style.height = thumb_height + 'px';

  var holder = document.createElement('div');
  holder.className = 'holder';
  holder.style.height = thumb_height + 'px';
  if (thumb) {
    var img = document.createElement('img');
    img.src = encode_path(thumb);
    img.style.maxHeight = thumb_height + 'px';
    holder.appendChild(img);
  }
  div.appendChild(holder);

  var caption = document.createElement('div');
  caption.className = 'caption' + (show_caption ? ' caption_above' : '');
  caption.textContent = name;
  div.appendChild(caption);

  if (selected) div.classList.add('selected');

  if (search && !matches_search_elem(div)) {
    div.classList.add('nonmatch');
    div.classList.remove('match');
  }

  $('#images').appendChild(div);

  if (thumb) {
    update_progress();
  }

  if (selected) {
    current = encode_path(file);
    current_elem = div;
    setTimeout(function() { scroll_to_selected_el(div); }, 200);
  }
}

function set_image_count(count, folder_size, latest_date) {
  image_count = count;
  var info = (count > 0 ? count : 'No') + ' images in folder';
  if (folder_size) info += '<span class="separator"></span>' + folder_size;
  if (latest_date) info += '<span class="separator"></span>Last modified ' + latest_date;
  $('#title-info').innerHTML = info;
}

function update_progress() {
  var done = $$('.item[with_thumb=true]').length;
  var progress = done >= image_count ? 0 : Math.min(100, (100 * done) / (image_count || 1));
  $('#progress').style.width = progress + '%';
}

function add_image(file, thumb) {
  if (file.indexOf(folder) !== 0) {
    return;
  }

  clearTimeout(pending_add_timeouts[file]);
  var item = document.querySelector(".item[file='" + encode_path(file) + "']");
  if (item) {
    item.setAttribute('with_thumb', 'true');
    item.style.width = 'initial';
    var holder = item.querySelector('.holder');
    holder.innerHTML = "<img src='" + encode_path(thumb) + "' style='max-height: " + thumb_height + "px' />";
    update_progress();
  } else {
    pending_add_timeouts[file] = setTimeout(function() {
      add_image(file, thumb);
    }, 200);
  }
}

function remove_image_div(file) {
  var to_remove = document.querySelector(".item[file='" + encode_path(file) + "']");
  if (!to_remove) return;

  if (to_remove.classList.contains('selected')) {
    var next = nextSiblingMatch(to_remove, '.selectable');
    if (!next) next = document.querySelector('.selectable');
    if (next) select(decode_path(next.getAttribute('file')));
  }
  to_remove.remove();

  image_count = Math.max(0, image_count - 1);
  update_progress();
}

function change_folder(new_folder) {
  folder = new_folder;
  current = '';
  selection_class = '.item';
  selected_file_per_class = {};
  current_elem = undefined;
  multi_selected.clear();
  last_clicked_item = null;
  update_multi_select_ui();
  clearTimeout(scroll_timeout);
  clearTimeout(folders_scroll_timeout);
  clearTimeout(goto_visible_timeout);

  Object.values(pending_add_timeouts).forEach(clearTimeout);
  pending_add_timeouts = {};

  var title = $('#title');
  if (title) title.innerHTML = '';
  var folders_el = $('#folders');
  if (folders_el) folders_el.innerHTML = '';
  var images_el = $('#images');
  if (images_el) images_el.innerHTML = '';

  toggle_exif(false);
}

function set_file_info(file, info, thumb_width) {
  var item = document.querySelector(".item[file='" + encode_path(file) + "']");
  if (item) {
    item.setAttribute('dimensions', esc(info.dimensions));
    item.setAttribute('filename', esc(info.filename));
    item.setAttribute('data-file-date', esc(info.file_date));
    item.setAttribute('data-file-size', esc(info.file_size));
    item.setAttribute('data-exif-info', esc(info.exif_info));
    if (thumb_width) {
      item.style.width = thumb_width + 'px';
    }
  }
  if (file === current) {
    $('#filename').innerHTML = esc(info.filename);
    $('#dimensions').innerHTML = esc(info.dimensions);
    $('#file-size').innerHTML = esc(info.file_size);
    $('#file-date').innerHTML = esc(info.file_date);
    $('#exif-info').innerHTML = esc(info.exif_info).replace(/\|/g, '<span class="separator"></span>');
    $('#label').style.display = '';
    $('#file-info').style.display = '';
    update_exif_content(info['exif']);
  }
}

function update_exif_content(exif) {
  if (exif !== undefined) {
    exif_content = exif;
  }
  var content = $('#exif-content');
  content.innerHTML = '';
  for (var key in exif_content) {
    if (exif_content.hasOwnProperty(key)) {
      var obj = exif_content[key];
      var searchIn = (obj['desc'] + ' ' + obj['val']).toLowerCase();
      if (exif_filter === '' ||
        exif_filter.trim().toLowerCase().split(' ').every(function(word) {
          return searchIn.indexOf(word) >= 0;
        })
      ) {
        var div = document.createElement('div');
        div.className = 'exif-item';
        div.innerHTML = '<div class="exif-key">' + esc_html(obj['desc']) +
          ':</div><div class="exif-value">' + esc_html(String(obj['val'])) + '</div>';
        content.appendChild(div);
      }
    }
  }
}

function refresh_submode() {
  $$('.submode-link').forEach(function(el) { el.classList.remove('submode-link-active'); });
  var active = document.querySelector('.submode-link[data-submode=' + submode + ']');
  if (active) active.classList.add('submode-link-active');
}

function toggle_exif(visible) {
  if (visible === undefined) {
    visible = submode !== 'exif';
  }
  submode = visible ? 'exif' : 'browse';
  exif_filter = '';
  var exifField = $('#exif-search-field');
  if (exifField) exifField.value = '';
  update_exif_content();

  if (visible) {
    if (selection_class !== '.item') {
      switch_pane('.item');
    }
    $('#exif').style.display = '';
    $('#folders').style.display = 'none';
    var field = $('#exif-search-field');
    if (field) field.focus();
    python('ojo-exif:true');
  } else {
    $('#exif').style.display = 'none';
    $('#folders').style.display = '';
    python('ojo-exif:false');
  }

  refresh_submode();
}

function show_error(error) {
  $('#filename').innerHTML = error;
}

function show_spinner(msg) {
  $('#filename').innerHTML = '<img src="images/spinner.svg" class="spinner"/>' + msg;
}

function select(file, dontScrollTo, elem) {
  var el = elem || document.querySelector(".match.selectable[file='" + encode_path(file) + "']");

  if (!el) return;
  if (current === file && current_elem === el) {
    return;
  }

  set_current_elem(el);
  current = file;

  var fn = el.getAttribute('filename');
  $('#filename').innerHTML = fn ? fn : '&nbsp;';

  python('ojo-select:' + file);
  if (!dontScrollTo) {
    scroll_to_selected_el(el);
  }
}

function scroll_to_selected(unused) {
  var el = document.querySelector('.selected');
  if (el) scroll_to_selected_el(el);
}

function scroll_to_selected_el(el) {
  if (!el) return;
  var baseDelta = el.classList.contains('item') ? thumb_height : 80;
  var container = el.closest('.scroll-container');
  if (!container) return;
  var scrollTop = container.scrollTop;
  var top = scrollTop + el.offsetTop - container.offsetTop;
  var containerHeight = container.clientHeight;

  var scrollTo;
  if (top > scrollTop + containerHeight - baseDelta * 2) {
    scrollTo = top - containerHeight + baseDelta * 2;
  } else if (top < scrollTop + baseDelta * 1.2) {
    scrollTo = Math.max(0, top - baseDelta * 1.2);
  }

  if (scrollTo !== undefined) {
    container.scrollTop = scrollTo;
  }
}

function set_current_elem(new_current_elem) {
  if (current_elem) {
    var current_sel_class = current_elem.classList.contains('folder') ? '.folder' : '.item';
    selected_file_per_class[current_sel_class] = current;
  }

  if (!new_current_elem ||
    (new_current_elem.classList.contains('folder') && current_elem && current_elem.classList.contains('item'))) {
    hide_exif_info();
  }
  current_elem = new_current_elem;

  $$('.selectable').forEach(function(el) { el.classList.remove('selected'); });
  if (new_current_elem) {
    selection_class = new_current_elem.classList.contains('folder') ? '.folder' : '.item';
    new_current_elem.classList.add('selected');
  } else {
    selection_class = '.item';
  }
}

function goto_elem(elem, dontScrollTo) {
  if (elem) {
    var file = decode_path(elem.getAttribute('file'));
    select(file, dontScrollTo, elem);
  }
}

function nextSiblingMatch(el, sel) {
  var next = el.nextElementSibling;
  while (next) {
    if (next.matches(sel)) return next;
    next = next.nextElementSibling;
  }
  return null;
}

function prevSiblingMatch(el, sel) {
  var prev = el.previousElementSibling;
  while (prev) {
    if (prev.matches(sel)) return prev;
    prev = prev.previousElementSibling;
  }
  return null;
}

function get_next_in_direction(elem, direction) {
  if (!elem) return null;
  var currentTop = elem.offsetTop + (direction < 0 ? -10 : elem.offsetHeight);
  var applicable = $$('.selectable.match' + selection_class).filter(function(el) {
    var candidateTop = el.offsetTop;
    return direction < 0
      ? candidateTop < currentTop && candidateTop > currentTop - 3 * thumb_height
      : candidateTop > currentTop && candidateTop < currentTop + 3 * thumb_height;
  });
  if (applicable.length > 0) {
    return applicable.reduce(function(closest, el) {
      return distance(el, elem) < distance(closest, elem) ? el : closest;
    });
  }
  return null;
}

function goto_visible(first_or_last, onlyClass, immediate) {
  clearTimeout(goto_visible_timeout);

  function _go() {
    var visible;
    for (var attempt = 0; attempt <= 1; attempt++) {
      var sel = '.selectable.match' + (onlyClass ? onlyClass : attempt === 0 ? selection_class : '');
      visible = $$(sel).filter(function(x) {
        var container = x.closest('.scroll-container');
        if (!container) return false;
        var pos = x.getBoundingClientRect().top - container.getBoundingClientRect().top;
        return pos >= -5 && pos + x.offsetHeight < container.clientHeight + 5;
      });
      if (visible.length) break;
    }
    if (!visible || !visible.length) return;
    var target = first_or_last ? visible[0] : visible[visible.length - 1];
    var file = decode_path(target.getAttribute('file'));
    select(file, true);
    python('ojo-select:' + file);
  }

  goto_visible_timeout = setTimeout(_go, immediate ? 10 : 100);
}

function switch_pane(new_selection_class) {
  var new_file = selected_file_per_class[new_selection_class];
  if (new_file && document.querySelector(".match.selectable[file='" + encode_path(new_file) + "']")) {
    select(new_file);
  } else {
    var elems = $$('.selectable.match' + new_selection_class);
    if (elems.length) {
      goto_elem(elems[0]);
      selection_class = new_selection_class;
    }
  }

  if (new_selection_class === '.folder') {
    $('#exif-info').innerHTML = '';
    $('#file-info').style.display = 'none';
  }
}

function hide_exif_info() {
  $('#exif-info').innerHTML = '';
  $('#file-info').style.display = 'none';
  update_exif_content({});
}

function on_key(key) {
  var sel = document.querySelector('.selected');
  if (key === 'slash') {
    if (search && search !== '/' && sel && sel.classList.contains('folder')) {
      python('ojo-search:' + sel.getAttribute('file'));
    }
  } else if (key === 'Tab') {
    if (submode === 'exif') return;
    switch_pane(selection_class === '.item' ? '.folder' : '.item');
  } else if (key === 'Up' || key === 'Down') {
    var next = get_next_in_direction(sel, key === 'Up' ? -1 : 1);
    if (next) goto_elem(next, false);
  } else if (key === 'Right') {
    if (selection_class === '.item') {
      var nextEl = nextSiblingMatch(sel, '.selectable.match' + selection_class);
      if (nextEl) goto_elem(nextEl);
    }
  } else if (key === 'Left') {
    if (selection_class === '.item') {
      var prevEl = prevSiblingMatch(sel, '.selectable.match' + selection_class);
      if (prevEl) goto_elem(prevEl);
    }
  } else if (key === 'Page_Up' || key === 'Page_Down') {
    var direction = key === 'Page_Up' ? -1 : 1;
    var container = sel ? sel.closest('.scroll-container') : null;
    if (container) {
      container.scrollTop += direction * container.clientHeight;
      setTimeout(function() {
        goto_visible(key === 'Page_Up', sel && sel.classList.contains('item') ? '.item' : '.folder', true);
      }, 0);
    }
  } else if (key === 'Home') {
    var first = document.querySelector(selection_class + '.selectable.match');
    if (first) goto_elem(first);
  } else if (key === 'End') {
    var all = $$(selection_class + '.selectable.match');
    if (all.length) goto_elem(all[all.length - 1]);
  } else if (key === 'BackSpace') {
    python('ojo-handle-key:' + key);
  } else if (key === 'Escape') {
    if (submode === 'exif') {
      toggle_exif(false);
    } else {
      python('ojo-handle-key:' + key);
    }
  }
}

function matches_search_elem(elem) {
  var filename = (elem.getAttribute('filename') || '').replace(/ /g, ' ');
  var file = (elem.getAttribute('file') || '').replace(/ /g, ' ');
  var group = (elem.getAttribute('group') || '').replace(/ /g, ' ');

  var strippedFolders = search.charAt(0) === '/' ? search.substr(search.lastIndexOf('/') + 1) : search;
  var words = strippedFolders.split(' ').filter(Boolean);

  return words.every(function(word) {
    var wordLow = word.toLowerCase();
    return (
      (filename && filename.toLowerCase().indexOf(wordLow) >= 0) ||
      (group && group.toLowerCase().indexOf(wordLow) >= 0) ||
      (file && file.substring(0, 'command:'.length) === 'command:' &&
        file.substring('command:'.length + 1).toLowerCase().indexOf(wordLow) >= 0)
    );
  });
}

function on_search(bypass_python) {
  if (!bypass_python) {
    python('ojo-search:' + search);
  }

  toggle_exif(false);

  var selectables = $$('.selectable');
  selectables.forEach(function(el) {
    if (!matches_search_elem(el)) {
      el.classList.remove('match');
      el.classList.add('nonmatch');
    } else {
      el.classList.remove('nonmatch');
      el.classList.add('match');
    }
  });
  var matches = $$('.selectable.match');

  var firstGroup = true;
  $$('.group, .folder-category').forEach(function(g) {
    var gLabel = g.getAttribute('label');
    var keep = search.trim() === '' ||
      matches.some(function(m) { return m.getAttribute('group') === gLabel; });
    g.classList.toggle('match', keep);
    g.classList.toggle('nonmatch', !keep);

    if (g.classList.contains('group')) {
      if (keep) {
        g.classList.toggle('first', firstGroup);
        firstGroup = false;
      } else {
        g.classList.remove('first');
      }
    }
  });

  var sel = document.querySelector('.selected');
  if (matches.length && (!sel || !matches.includes(sel))) {
    var newSel = selection_class
      ? matches.filter(function(m) { return m.classList.contains(selection_class.substr(1)); })
      : [];
    if (!newSel.length) newSel = matches;
    if (newSel.length) select(decode_path(newSel[0].getAttribute('file')));
  } else {
    scroll_to_selected();
  }

  setTimeout(scroll_to_selected, 200);

  clearTimeout(scroll_timeout);
  scroll_timeout = setTimeout(on_images_scroll, 200);
  clearTimeout(folders_scroll_timeout);
  folders_scroll_timeout = setTimeout(on_folders_scroll, 200);
}

function distance(el1, el2) {
  var r1 = el1.getBoundingClientRect();
  var r2 = el2.getBoundingClientRect();
  var dy = r1.top - r2.top;
  var dx = r1.left - r2.left;
  return dx * dx + dy * dy;
}

function files_needing_thumb_in_view(applicable, container) {
  var containerRect = container.getBoundingClientRect();
  return applicable.filter(function(x) {
    if (x.getAttribute('with_thumb')) return false;
    var r = x.getBoundingClientRect();
    return r.bottom >= containerRect.top && r.top <= containerRect.bottom + 200;
  }).map(function(x) {
    return decode_path(x.getAttribute('file'));
  });
}

function on_images_scroll() {
  var container = $('#images');
  var applicable = $$('.item.match');
  var files = files_needing_thumb_in_view(applicable, container);
  if (files.length > 0) {
    python('ojo-priority:' + JSON.stringify(files));
  }
}

function on_folders_scroll() {
  var container = $('#folders');
  var applicable = $$('.folder.match[group=Subfolders]');
  var folders = files_needing_thumb_in_view(applicable, container);
  if (folders.length > 0) {
    python('ojo-priority-folders:' + JSON.stringify(folders));
  }
}

function esc(string) {
  return String(string)
    .replace(/&/g, '&amp;')
    .replace(/ /g, '&nbsp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\//g, '&#x2F;');
}

function esc_html(string) {
  return String(string)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function encode_path(path) { return path; }
function decode_path(path) { return path; }

function on_clickable(event) {
  if (mode !== 'folder') {
    event.preventDefault();
    return;
  }
  var el = event.target.closest('.selectable, .clickable');
  if (el && el.getAttribute('file')) {
    python('ojo:' + decode_path(el.getAttribute('file')));
  }
}

function toggle_captions(visible) {
  $$('.caption').forEach(function(el) { el.classList.toggle('caption_above', visible); });
  select('command:captions:' + (visible ? 'false' : 'true'));
}

function toggle_search(visible, bypass_search, set_search_field_to, search_for) {
  var searchBox = $('#search-box');
  searchBox.style.opacity = visible ? 1 : 0;
  searchBox.style.zIndex = visible ? 500 : -1;
  $('#search-button').style.display = visible ? 'none' : '';
  $('#title-info').style.display = visible ? 'none' : '';

  if (visible) {
    if (set_search_field_to) {
      search = search_for;
      $('#search-field').value = set_search_field_to;
      if (!bypass_search) {
        on_search(true);
      }
    }
    setTimeout(function() { $('#search-field').focus(); }, 10);
    setTimeout(function() { $('#search-field').focus(); }, 100);
  } else {
    search = '';
    $('#search-field').value = '';
    if (!bypass_search) {
      on_search();
    }
  }
}

// Multi-select
function toggle_multi_select(elem, event) {
  if (!elem || !elem.classList.contains('item')) return;
  var file = elem.getAttribute('file');

  if (event && event.shiftKey && last_clicked_item) {
    var items = $$('.item.match');
    var startIdx = items.indexOf(last_clicked_item);
    var endIdx = items.indexOf(elem);
    if (startIdx >= 0 && endIdx >= 0) {
      var from = Math.min(startIdx, endIdx);
      var to = Math.max(startIdx, endIdx);
      for (var i = from; i <= to; i++) {
        multi_selected.add(items[i].getAttribute('file'));
        items[i].classList.add('multi-selected');
      }
    }
  } else if (event && event.ctrlKey) {
    if (multi_selected.has(file)) {
      multi_selected.delete(file);
      elem.classList.remove('multi-selected');
    } else {
      multi_selected.add(file);
      elem.classList.add('multi-selected');
    }
  } else {
    multi_selected.clear();
    $$('.item.multi-selected').forEach(function(el) { el.classList.remove('multi-selected'); });
    multi_selected.add(file);
    elem.classList.add('multi-selected');
  }
  last_clicked_item = elem;
  update_multi_select_ui();
}

function update_multi_select_ui() {
  var count = multi_selected.size;
  var indicator = $('#multi-select-indicator');
  if (indicator) {
    indicator.style.display = count > 1 ? '' : 'none';
    indicator.textContent = count + ' selected';
  }
}

function get_selected_files() {
  if (multi_selected.size > 0) {
    return Array.from(multi_selected);
  }
  if (current) return [current];
  return [];
}

// Context menu
function show_context_menu(x, y) {
  var files = get_selected_files();
  if (!files.length) return;

  hide_context_menu();

  var menu = document.createElement('div');
  menu.id = 'context-menu';

  var items = [
    { label: 'Copy to...', action: 'copy' },
    { label: 'Move to...', action: 'move' },
    { label: 'Move to Trash', action: 'trash' },
    { label: 'Delete permanently', action: 'delete' },
  ];

  items.forEach(function(item) {
    var div = document.createElement('div');
    div.className = 'context-menu-item';
    div.textContent = item.label;
    div.addEventListener('click', function(e) {
      e.stopPropagation();
      hide_context_menu();
      var payload = JSON.stringify({ files: files });
      python('ojo-fileop:' + item.action + '|' + payload);
    });
    menu.appendChild(div);
  });

  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
  document.body.appendChild(menu);

  setTimeout(function() {
    document.addEventListener('click', hide_context_menu, { once: true });
  }, 10);
}

function hide_context_menu() {
  var menu = document.getElementById('context-menu');
  if (menu) menu.remove();
}

// Init
document.addEventListener('DOMContentLoaded', function() {
  change_folder('');
  refresh_submode();

  document.addEventListener('contextmenu', function(event) {
    var item = event.target.closest('.item');
    if (item) {
      event.preventDefault();
      if (!multi_selected.has(item.getAttribute('file'))) {
        toggle_multi_select(item, event);
      }
      show_context_menu(event.pageX, event.pageY);
    } else {
      event.preventDefault();
    }
  });

  document.addEventListener('keydown', function(e) {
    if (e.target === $('#exif-search-field')) {
      exif_filter = e.target.value.trim();
      update_exif_content();
      return;
    }

    var searchField = $('#search-field');
    if (searchField) searchField.focus();
    if (mode !== 'folder') {
      e.preventDefault();
      return;
    }
    if (e.keyCode === 9 || e.keyCode === 27 || (e.keyCode >= 35 && e.keyCode <= 40)) {
      e.preventDefault();
    }
  });

  var imagesEl = $('#images');
  if (imagesEl) {
    imagesEl.addEventListener('scroll', function() {
      clearTimeout(scroll_timeout);
      scroll_timeout = setTimeout(on_images_scroll, 200);
    });
  }

  var foldersEl = $('#folders');
  if (foldersEl) {
    foldersEl.addEventListener('scroll', function() {
      clearTimeout(folders_scroll_timeout);
      folders_scroll_timeout = setTimeout(on_folders_scroll, 200);
    });
  }

  window.addEventListener('resize', function() {
    if (current) select(current);
  });

  document.addEventListener('click', function(e) {
    var selectable = e.target.closest('.selectable, .clickable');
    if (selectable) {
      if (mode !== 'folder') {
        e.preventDefault();
        return;
      }
      if (selectable.classList.contains('item')) {
        toggle_multi_select(selectable, e);
      }
      if (selectable.getAttribute('file')) {
        if (!e.ctrlKey && !e.shiftKey) {
          python('ojo:' + decode_path(selectable.getAttribute('file')));
        }
      }
    }

    var cmd = e.target.closest('.command');
    if (cmd) {
      var cmdStr = cmd.getAttribute('data-command');
      if (cmdStr) python(cmdStr);
      e.stopPropagation();
    }

    var fileInfo = e.target.closest('#file-info');
    if (fileInfo) {
      toggle_exif();
      e.stopPropagation();
    }

    var submodeLink = e.target.closest('.submode-link');
    if (submodeLink) {
      submode = submodeLink.getAttribute('data-submode');
      toggle_exif(submode === 'exif');
    }
  });

  var searchField = $('#search-field');
  if (searchField) {
    searchField.addEventListener('input', function() {
      if (this.value !== search) {
        search = this.value;
        on_search();
      }
    });
    searchField.addEventListener('keydown', function(e) {
      if (e.keyCode === 27 || (e.keyCode >= 35 && e.keyCode <= 40)) {
        e.preventDefault();
      }
    });
  }

  var searchButton = $('#search-button');
  if (searchButton) {
    searchButton.addEventListener('click', function() {
      python('ojo-show-search:');
    });
  }

  var closeButton = $('#close-button');
  if (closeButton) {
    closeButton.addEventListener('click', function() {
      python('ojo-exit:');
    });
  }
});
