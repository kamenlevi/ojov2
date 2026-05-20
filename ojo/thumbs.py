import hashlib
import logging
import multiprocessing
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor

from ojo import imaging
from ojo.config import options
from ojo.util import _bytes, ext, get_failed_image

POOL_SIZE = max(1, multiprocessing.cpu_count() - 1)


def _safe_thumbnail(filename, cached, width, height, kill_event):
    try:
        if kill_event.is_set():
            return filename, cached

        if os.path.exists(cached):
            return filename, cached

        if os.path.isfile(filename) and not imaging.is_image(filename):
            return filename, cached

        if os.path.isdir(filename):
            return imaging.folder_thumbnail(filename, cached, width, height, kill_event)
        else:
            return imaging.thumbnail(filename, cached, width, height)
    except Exception:
        logging.exception("Error creating thumb for %s, using error image", filename)
        return filename, get_failed_image() if os.path.isfile(filename) else None


class Thumbs:
    def __init__(self, ojo):
        self.ojo = ojo
        self.pool = None
        self.killed = False
        self.lock = threading.Lock()
        self.processing_lock = threading.Lock()

    @staticmethod
    def get_thumbs_cache_dir(height):
        return os.path.expanduser("~/.config/ojo/cache/%d" % height)

    @staticmethod
    def get_folderthumbs_cache_dir(height):
        return os.path.expanduser("~/.config/ojo/cache/folderthumbs_%d" % height)

    def reset_queues(self):
        self.queue = []

    def stop(self):
        self.killed = True
        with self.lock:
            self.queue = []
            self.kill_event.set()
            self.thumbs_event.set()
            if self.pool:
                logging.info("%s: Shutting down ThreadPoolExecutor...", self)
                self.pool.shutdown(wait=True)
                self.pool = None
                self.thread.join()
                logging.info("%s: Stopped", self)

    def init_pool(self):
        with self.lock:
            self.pool = ThreadPoolExecutor(max_workers=POOL_SIZE)

    def start(self, ojo):
        self.queue = []
        self.processing = set()
        self.pool = None
        self.kill_event = multiprocessing.Manager().Event()
        self.thumbs_event = threading.Event()

        def _thumbs_thread():
            start_time = time.time()
            while self.ojo.mode == "image" and time.time() - start_time < 2:
                if self.killed:
                    return
                time.sleep(0.1)

            self.init_pool()

            cache_dir = self.get_thumbs_cache_dir(options["thumb_height"])
            os.makedirs(cache_dir, exist_ok=True)

            logging.info("Starting thumbs thread")

            while True:
                if self.killed:
                    return
                self.thumbs_event.wait(timeout=0.5)
                self.thumbs_event.clear()
                if self.killed:
                    return

                while self.queue:
                    if self.killed:
                        return

                    with self.processing_lock:
                        processing_count = len(self.processing)
                    if processing_count >= POOL_SIZE:
                        break

                    while time.time() - self.ojo.last_action_time < 0.5 and self.ojo.mode == "image":
                        if self.killed:
                            return
                        time.sleep(0.1)

                    try:
                        img = self.queue.pop(0)
                        self.add_thumbnail(img)
                    except IndexError:
                        pass
                    except Exception:
                        logging.exception("Exception in thumbs thread:")

        from ojo.ojo import OjoThread

        self.thread = OjoThread(ojo=ojo, target=_thumbs_thread)
        if not self.killed:
            self.thread.start()

    def priority_thumbs(self, files):
        if self.killed:
            return
        pq = set(files)
        self.queue = files + [f for f in self.queue if f not in pq]
        self.thumbs_event.set()

    def enqueue(self, files):
        if self.killed:
            return
        self.queue = self.queue + [f for f in files if f not in self.queue]
        self.thumbs_event.set()

    @staticmethod
    def get_cached_thumbnail_path(filename, force_cache=False, thumb_height=None):
        if not force_cache and ext(filename) == ".gif":
            return filename

        if thumb_height is None:
            thumb_height = options["thumb_height"]

        mtime = os.path.getmtime(filename)
        h = hashlib.sha256(_bytes(filename + "{0:.2f}".format(mtime))).hexdigest()[:16]
        folder = os.path.dirname(filename)
        if folder.startswith(os.sep):
            folder = folder[1:]
        return os.path.join(
            Thumbs.get_thumbs_cache_dir(thumb_height),
            folder,
            os.path.basename(filename) + "_" + h + ".jpg",
        )

    @staticmethod
    def get_folder_thumbnail_path(folder):
        if not os.path.isdir(folder):
            raise Exception("Requested folder thumb for non-folder: " + folder)

        folder = os.path.abspath(folder)
        mtime = os.path.getmtime(folder)
        h = hashlib.sha256(_bytes(folder + "{0:.2f}".format(mtime))).hexdigest()[:16]

        parent = os.path.dirname(folder)
        if parent.startswith(os.sep):
            parent = parent[1:]

        return os.path.join(
            Thumbs.get_folderthumbs_cache_dir(options["thumb_height"]),
            parent,
            os.path.basename(folder) + "_" + h + ".png",
        )

    def on_thumb_ready(self, img, thumb_path):
        with self.processing_lock:
            self.processing.discard(img)
        self.thumbs_event.set()
        if thumb_path:
            self.ojo.on_thumb_ready(img, thumb_path)

    def on_thumb_failed(self, img, thumb_path):
        with self.processing_lock:
            self.processing.discard(img)
        self.thumbs_event.set()
        self.ojo.on_thumb_failed(img, thumb_path)

    def add_thumbnail(self, img):
        th = options["thumb_height"]
        self.prepare_thumbnail(img, 3 * th, th)

    def prepare_thumbnail(self, filename, width, height):
        with self.processing_lock:
            self.processing.add(filename)

        is_folder = os.path.isdir(filename)
        cached = (
            self.get_folder_thumbnail_path(filename)
            if is_folder
            else self.get_cached_thumbnail_path(filename)
        )

        def _thumbnail_ready(future):
            try:
                filename, thumb_path = future.result()
                if thumb_path is None:
                    self.on_thumb_ready(filename, None)
                elif not os.path.isfile(thumb_path) or not os.path.getsize(thumb_path):
                    self.on_thumb_failed(filename, "Could not create thumbnail")
                else:
                    self.on_thumb_ready(filename, thumb_path)
            except Exception:
                logging.exception("Thumbnail future failed for %s", filename)
                with self.processing_lock:
                    self.processing.discard(filename)
                self.thumbs_event.set()

        if self.killed:
            return

        future = self.pool.submit(
            _safe_thumbnail, filename, cached, width, height, self.kill_event
        )
        future.add_done_callback(_thumbnail_ready)

    def clear_thumbnails(self, folder):
        for img in imaging.list_images(folder):
            if self.killed:
                return

            cached = self.get_cached_thumbnail_path(img, True)
            if os.path.isfile(cached) and cached.startswith(
                self.get_thumbs_cache_dir(options["thumb_height"]) + os.sep
            ):
                try:
                    os.unlink(cached)
                except IOError:
                    logging.exception("Could not delete %s", cached)
