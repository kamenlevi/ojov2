# PyExifTool <http://github.com/smarnach/pyexiftool>
# Copyright 2012 Sven Marnach. Licensed under GPL-3.

import json
import logging
import os
import subprocess
import sys
import threading

sentinel = b"{ready}"
block_size = 4096


def _fsencode(filename):
    if isinstance(filename, bytes):
        return filename
    return filename.encode(sys.getfilesystemencoding(), "surrogateescape")


class ExifTool:
    def __init__(self, executable=None):
        self.executable = executable or "exiftool"
        logging.info("ExifTool: Using executable path: %s", self.executable)
        self.running = False
        self.lock = threading.RLock()

    def start(self, show_version=False):
        with self.lock:
            if self.running:
                logging.warning("ExifTool already running, starting again is a noop.")
                return self
            with open(os.devnull, "w") as devnull:
                self._process = subprocess.Popen(
                    [self.executable, "-stay_open", "True", "-@", "-"],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    stderr=devnull,
                )
            self.running = True
            if show_version and logging.getLogger().isEnabledFor(logging.INFO):
                logging.info("ExifTool Version: %s", self.execute("-ver"))
            return self

    def terminate(self):
        with self.lock:
            if not self.running:
                return
            try:
                self._process.stdin.write(b"-stay_open\nFalse\n")
                self._process.stdin.flush()
            except BrokenPipeError:
                pass
            self._process.communicate()
            del self._process
            self.running = False

    def __enter__(self):
        return self.start()

    def __exit__(self, exc_type, exc_val, exc_tb):
        self.terminate()

    def execute(self, *params):
        with self.lock:
            if not self.running:
                raise ValueError("ExifTool instance not running.")
            encoded = [
                (p.encode("utf-8") if isinstance(p, str) else p) for p in params
            ]
            self._process.stdin.write(b"\n".join(encoded + [b"-execute\n"]))
            self._process.stdin.flush()
            output = b""
            fd = self._process.stdout.fileno()
            while not output[-32:].strip().endswith(sentinel):
                output += os.read(fd, block_size)
            return output.strip()[: -len(sentinel)].decode("utf-8")

    def execute_json(self, *params):
        encoded = [_fsencode(p) for p in params]
        return json.loads(self.execute(b"-j", b"-l", *encoded))

    def get_metadata_batch(self, filenames):
        return self.execute_json(*filenames)

    def get_metadata(self, filename):
        return self.execute_json(filename)[0]

    def get_tags_batch(self, tags, filenames):
        if isinstance(tags, (bytes, str)):
            raise TypeError("The argument 'tags' must be an iterable of strings")
        if isinstance(filenames, (bytes, str)):
            raise TypeError("The argument 'filenames' must be an iterable of strings")
        params = ["-" + t for t in tags]
        params.extend(filenames)
        return self.execute_json(*params)

    def get_tags(self, tags, filename):
        return self.get_tags_batch(tags, [filename])[0]

    def get_tag_batch(self, tag, filenames):
        data = self.get_tags_batch([tag], filenames)
        result = []
        for d in data:
            d.pop("SourceFile")
            result.append(next(iter(d.values()), None))
        return result

    def get_tag(self, tag, filename):
        return self.get_tag_batch(tag, [filename])[0]

    def extract_previews(self, filename, to_folder):
        params = [
            "-a",
            "-b",
            "-W",
            "{}/%f_%t%-c.%s".format(to_folder),
            "-preview:all",
            filename,
        ]
        self.execute(*params)
