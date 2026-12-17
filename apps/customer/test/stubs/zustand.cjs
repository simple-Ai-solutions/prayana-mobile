// Enough of zustand's create() for modules that define a store at load time:
// create(init) and the typed create<T>()(init) form, with subscribe.
function make(init) {
  let state;
  const subs = new Set();
  const set = (p) => {
    const prev = state;
    state = { ...state, ...(typeof p === 'function' ? p(state) : p) };
    subs.forEach((fn) => fn(state, prev));
  };
  const get = () => state;
  state = init(set, get);
  const hook = (sel) => (sel ? sel(state) : state);
  hook.getState = get;
  hook.setState = set;
  hook.subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
  return hook;
}
function create(init) {
  return init ? make(init) : make;
}
module.exports = { create };
