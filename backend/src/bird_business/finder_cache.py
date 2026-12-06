"""Short account-local reuse of a complete, validated finder response."""

import json
from collections import OrderedDict
from copy import deepcopy
from hashlib import sha256
from threading import RLock
from time import monotonic


class FinderResults:
    def __init__(self):
        self.lock = RLock()
        self.items = OrderedDict()

    @staticmethod
    def key(owner, body):
        raw = json.dumps([owner, body.model_dump(exclude={"forceRefresh"})], sort_keys=True)
        return sha256(raw.encode()).hexdigest()

    def get(self, owner, body):
        with self.lock:
            key = self.key(owner, body)
            entry = self.items.get(key)
            if not entry:
                return None
            if entry[0] <= monotonic():
                del self.items[key]
                return None
            self.items.move_to_end(key)
            return {**deepcopy(entry[1]), "cached": True}

    def put(self, owner, body, value):
        if len(json.dumps(value)) > 180000:
            return
        with self.lock:
            self.items[self.key(owner, body)] = (monotonic() + 120, deepcopy(value))
            self.items.move_to_end(self.key(owner, body))
            while len(self.items) > 64:
                self.items.popitem(last=False)
