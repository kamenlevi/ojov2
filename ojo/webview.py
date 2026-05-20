import logging

import gi

try:
    gi.require_version("WebKit2", "4.1")
except ValueError:
    gi.require_version("WebKit2", "4.0")

from gi.repository import WebKit2, GObject

from ojo import util
from ojo import ojoconfig


class WebView:
    def __init__(self):
        self.web_view = None
        self.is_loaded = False
        self.js_queue = []

    def add_to(self, widget):
        if not self.web_view:
            raise Exception("add_to called when WebView not yet loaded")
        widget.add(self.web_view)

    def grab_focus(self):
        if self.web_view:
            self.web_view.grab_focus()

    def js(self, command=None, commands=None):
        all_commands = []
        if command:
            all_commands.append(command)
        if commands:
            all_commands += commands

        if self.is_loaded:
            def _do_queue():
                batch = list(self.js_queue) + all_commands
                self.js_queue.clear()
                if batch:
                    combined = ";\n".join(batch)
                    self.web_view.run_javascript(combined, None, None, None)

            GObject.idle_add(_do_queue)
        else:
            for cmd in all_commands:
                self.js_queue.append(cmd)
            GObject.timeout_add(100, lambda: self.js())

    def load(self, html_filename, on_load_fn=None, on_action_fn=None):
        self.web_view = WebKit2.WebView()
        self.web_view.set_can_focus(True)

        def nav(wv, dialog):
            try:
                command = dialog.get_message()
                logging.debug("Received command: %s", command)
                if on_action_fn and command:
                    command = command[command.index("|") + 1:]
                    index = command.index(":")
                    action = command[:index]
                    argument = command[index + 1:]
                    on_action_fn(action, argument)
            finally:
                return True

        self.web_view.connect("script-dialog", nav)

        def _on_load(webview, event, *args):
            if event == WebKit2.LoadEvent.FINISHED:
                self.is_loaded = True
                if on_load_fn:
                    on_load_fn()

        self.web_view.connect("load-changed", _on_load)
        self.web_view.load_uri(util.path2url(ojoconfig.get_data_file(html_filename)))

        util.make_transparent(self.web_view)
        self.web_view.set_visible(True)
