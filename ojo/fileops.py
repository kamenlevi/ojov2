import logging
import os
import shutil
import threading

from gi.repository import GObject


def _run_in_thread(fn, callback=None):
    def _wrapper():
        try:
            result = fn()
            if callback:
                GObject.idle_add(callback, True, result)
        except Exception as e:
            logging.exception("File operation failed")
            if callback:
                GObject.idle_add(callback, False, str(e))

    t = threading.Thread(target=_wrapper, daemon=True)
    t.start()


def delete_files(files, callback=None):
    def _do():
        deleted = []
        for f in files:
            if os.path.isfile(f):
                os.unlink(f)
                deleted.append(f)
        return deleted

    _run_in_thread(_do, callback)


def move_files(files, dest_folder, callback=None):
    def _do():
        moved = []
        os.makedirs(dest_folder, exist_ok=True)
        for f in files:
            if os.path.isfile(f):
                basename = os.path.basename(f)
                dest = os.path.join(dest_folder, basename)
                if os.path.exists(dest):
                    name, extension = os.path.splitext(basename)
                    counter = 1
                    while os.path.exists(dest):
                        dest = os.path.join(
                            dest_folder, "%s_%d%s" % (name, counter, extension)
                        )
                        counter += 1
                shutil.move(f, dest)
                moved.append((f, dest))
        return moved

    _run_in_thread(_do, callback)


def copy_files(files, dest_folder, callback=None):
    def _do():
        copied = []
        os.makedirs(dest_folder, exist_ok=True)
        for f in files:
            if os.path.isfile(f):
                basename = os.path.basename(f)
                dest = os.path.join(dest_folder, basename)
                if os.path.exists(dest):
                    name, extension = os.path.splitext(basename)
                    counter = 1
                    while os.path.exists(dest):
                        dest = os.path.join(
                            dest_folder, "%s_%d%s" % (name, counter, extension)
                        )
                        counter += 1
                shutil.copy2(f, dest)
                copied.append((f, dest))
        return copied

    _run_in_thread(_do, callback)


def trash_files(files, callback=None):
    def _do():
        trashed = []
        for f in files:
            if os.path.isfile(f):
                trash_dir = os.path.expanduser("~/.local/share/Trash")
                trash_files_dir = os.path.join(trash_dir, "files")
                trash_info_dir = os.path.join(trash_dir, "info")
                os.makedirs(trash_files_dir, exist_ok=True)
                os.makedirs(trash_info_dir, exist_ok=True)

                basename = os.path.basename(f)
                dest = os.path.join(trash_files_dir, basename)
                if os.path.exists(dest):
                    name, extension = os.path.splitext(basename)
                    counter = 1
                    while os.path.exists(dest):
                        dest = os.path.join(
                            trash_files_dir,
                            "%s_%d%s" % (name, counter, extension),
                        )
                        counter += 1

                import datetime

                info_content = (
                    "[Trash Info]\n"
                    "Path=%s\n"
                    "DeletionDate=%s\n"
                    % (f, datetime.datetime.now().strftime("%Y-%m-%dT%H:%M:%S"))
                )
                info_path = dest.replace(trash_files_dir, trash_info_dir) + ".trashinfo"
                with open(info_path, "w") as info_file:
                    info_file.write(info_content)

                shutil.move(f, dest)
                trashed.append(f)
        return trashed

    _run_in_thread(_do, callback)
