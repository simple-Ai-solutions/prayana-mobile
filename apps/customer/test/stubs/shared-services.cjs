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
// Any other endpoint: globalThis.__api(endpoint, options) answers it.
const makeAPICall = async (endpoint, options) => {
  if (typeof globalThis.__api !== 'function') throw new Error('no __api set by the test');
  return globalThis.__api(endpoint, options || {});
};
const makeChatAPICall = makeAPICall;
const makeItineraryAPICall = makeAPICall;
const getBaseURL = () => 'http://test';
const getAuthHeaders = async () => ({});
module.exports = { holidayPackagesAPI, activityMarketplaceAPI, esimAPI, makeAPICall, makeChatAPICall, makeItineraryAPICall, getBaseURL, getAuthHeaders };
