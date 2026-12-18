// In-memory AsyncStorage.
const mem = new Map();
const AsyncStorage = {
  getItem: async (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: async (k, v) => { mem.set(k, String(v)); },
  removeItem: async (k) => { mem.delete(k); },
  multiRemove: async (ks) => { ks.forEach((k) => mem.delete(k)); },
  getAllKeys: async () => [...mem.keys()],
  clear: async () => { mem.clear(); },
};
module.exports = AsyncStorage;
module.exports.default = AsyncStorage;
