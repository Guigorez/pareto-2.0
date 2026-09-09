"""
TTLCache - In-Memory Thread-Safe Cache with Expiration & LRU Eviction
====================================================================
Single-process in-memory cache supporting TTLs and LRU eviction, ready
to be replaced or backed by Redis in the future.
"""

from collections import OrderedDict
import threading
import time
from typing import Any, Generic, Optional, Tuple, TypeVar

K = TypeVar("K")
V = TypeVar("V")


class TTLCache(Generic[K, V]):
    """
    Thread-safe in-memory cache with per-key TTL and LRU eviction.
    """

    def __init__(self, maxsize: int = 500, default_ttl: float = 300.0):
        self.maxsize = maxsize
        self.default_ttl = default_ttl
        # Maps key -> (value, expiry_timestamp, ttl_seconds)
        self._store: OrderedDict[K, Tuple[V, float, float]] = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key: K) -> Optional[V]:
        with self._lock:
            if key not in self._store:
                return None
            val, expiry, ttl = self._store[key]
            if time.time() > expiry:
                del self._store[key]
                return None
            # Move to end (most recently used)
            self._store.move_to_end(key)
            return val

    def set(self, key: K, value: V, ttl: Optional[float] = None) -> None:
        actual_ttl = ttl if ttl is not None else self.default_ttl
        expiry = time.time() + actual_ttl
        with self._lock:
            if key in self._store:
                del self._store[key]
            elif len(self._store) >= self.maxsize:
                # Evict oldest entry (LRU)
                self._store.popitem(last=False)
            self._store[key] = (value, expiry, actual_ttl)

    def delete(self, key: K) -> bool:
        with self._lock:
            if key in self._store:
                del self._store[key]
                return True
            return False

    def clear(self, prefix: Optional[str] = None) -> int:
        """
        Clears all entries, or only those where str(key) starts with prefix.
        Returns the number of evicted items.
        """
        count = 0
        with self._lock:
            if prefix is None:
                count = len(self._store)
                self._store.clear()
            else:
                keys_to_del = [k for k in self._store.keys() if str(k).startswith(prefix)]
                for k in keys_to_del:
                    del self._store[k]
                    count += 1
        return count

    def __len__(self) -> int:
        with self._lock:
            return len(self._store)
