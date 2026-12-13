// The API client, answered by the test: set globalThis.__calculatePrice to a
// function returning the response the server would send.
const holidayPackagesAPI = {
  calculatePrice: async (body) => {
    if (typeof globalThis.__calculatePrice !== 'function') throw new Error('no __calculatePrice set by the test');
    return globalThis.__calculatePrice(body);
  },
};
module.exports = { holidayPackagesAPI };
