// The API client, answered by the test: set globalThis.__calculatePrice (or
// __packageSearch / __activitySearch / __esimCatalogue) to a function
// returning the response the server would send.
const call = (name) => async (arg) => {
  if (typeof globalThis[name] !== 'function') throw new Error(`no ${name} set by the test`);
  return globalThis[name](arg);
};
const holidayPackagesAPI = { calculatePrice: call('__calculatePrice'), search: call('__packageSearch') };
const activityMarketplaceAPI = { searchActivities: call('__activitySearch') };
const esimAPI = { getCatalogue: call('__esimCatalogue') };
module.exports = { holidayPackagesAPI, activityMarketplaceAPI, esimAPI };
