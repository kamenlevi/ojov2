# ojov2 - A fast and modern image viewer for Linux

A major overhaul of [peterlevi/ojo](https://github.com/peterlevi/ojo). Same great design, completely reworked internals.

## What's new in v2

- All crash-causing bugs fixed (Python 3 / Pillow 10+ / GTK 3.20+ compatibility)
- Dramatically faster folder loading (batched rendering, no artificial delays)
- File operations: **move**, **copy**, **delete**, **trash** - single files or batches
- Multi-select: `Ctrl+Click` to toggle, `Shift+Click` for range selection
- Right-click context menu on images
- Removed jQuery and Underscore.js dependencies (pure vanilla JS)
- Support for modern image formats: WebP, AVIF, HEIC/HEIF, JPEG XL
- WebKit2 4.0 and 4.1 auto-detection
- LRU metadata cache (no more unbounded memory growth)
- Modern Python packaging with pyproject.toml

## Requirements

- Python 3.8+
- GTK 3 with PyGObject (`gir1.2-gtk-3.0`)
- WebKit2 GTK (`gir1.2-webkit2-4.0` or `gir1.2-webkit2-4.1`)
- GExiv2 (`gir1.2-gexiv2-0.10`)
- Pillow (`python3-pil` or `pip install Pillow`)
- Perl (for the bundled ExifTool)

## Installation

### Ubuntu / Debian

```bash
sudo apt install python3 python3-gi python3-pil gir1.2-gtk-3.0 \
    gir1.2-webkit2-4.1 gir1.2-gexiv2-0.10 gir1.2-gdkpixbuf-2.0 perl
```

If `gir1.2-webkit2-4.1` is not available (Ubuntu 22.04), use `gir1.2-webkit2-4.0` instead.

### Arch Linux

```bash
sudo pacman -S python python-gobject python-pillow gtk3 webkit2gtk-4.1 gexiv2 perl
```

### Fedora

```bash
sudo dnf install python3 python3-gobject python3-pillow gtk3 webkit2gtk4.1 gexiv2 perl
```

## Running

### From source (recommended)

```bash
git clone https://github.com/kamenlevi/ojov2.git
cd ojov2
python3 bin/ojo                    # opens the Pictures folder
python3 bin/ojo /path/to/folder    # opens a specific folder
python3 bin/ojo /path/to/image.jpg # opens a specific image
```

### As a module

```bash
cd ojov2
python3 -m ojo.ojo                 # opens the Pictures folder
python3 -m ojo.ojo /path/to/image  # opens a specific file
```

## Keyboard shortcuts

### Both modes
| Key | Action |
|-----|--------|
| `Enter` | Toggle between image / browse mode |
| `F11` | Toggle fullscreen |
| `Esc` | Clear search / close EXIF / go to browse / exit |
| `Ctrl+I` | Show or hide EXIF info |
| `Ctrl+D` | Toggle window decoration |

### Image mode
| Key | Action |
|-----|--------|
| `Arrows` / `PgUp/PgDn` | Navigate between images |
| `Home` / `End` | First / last image |
| `Z` | Toggle zoom (100% / fit-to-window) |
| `1` or `0` | Zoom to 100% |
| `/` or `*` | Fit to window |
| `Q` | Quit |
| Click and hold | Zoom to point, drag to look around |

### Browse mode
| Key | Action |
|-----|--------|
| `Arrows` / `PgUp/PgDn` | Navigate |
| `Home` / `End` | First / last item |
| `Tab` | Switch between files and folders pane |
| `Backspace` / `Ctrl+Up` | Go up one folder |
| `Ctrl+/` | Jump to filesystem root |
| `Ctrl+Left/Right` | History back / forward |
| `Ctrl++` / `Ctrl+-` | Increase / decrease thumbnail size |
| `F5` | Reload folder |
| `Ctrl+F5` | Recreate all thumbnails |
| `Ctrl+F` or just type | Search / filter |
| `Delete` | Move selected file to trash |
| `Ctrl+Click` | Toggle multi-select |
| `Shift+Click` | Select range |
| Right-click | Context menu (copy, move, trash, delete) |

## File operations

Right-click on any image (or a multi-selected group) to get the context menu:

- **Copy to...** - copy files to a chosen folder
- **Move to...** - move files to a chosen folder
- **Move to Trash** - send to `~/.local/share/Trash`
- **Delete permanently** - remove files from disk

You can also press `Delete` to quickly trash the currently selected file.

## Tech stack

Python 3, GTK 3, vanilla HTML/JS/CSS in an embedded WebKit2, Pillow for image processing, and the bundled [ExifTool](https://exiftool.org/) by Phil Harvey for metadata.

## Credits

Original ojo by [Peter Levi](https://github.com/peterlevi/ojo) (GPL-3.0).
