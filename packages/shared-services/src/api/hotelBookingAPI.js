// hotelBookingAPI.js - Hotel search and booking (/api/hotels), the same calls
// the website makes (travel-ai-nextjs/services/api/hotelBookingAPI.js).
//
// Two kinds of hotel come back:
//   - partner hotels ("own"): rates we hold with the hotel, booked on request;
//   - TBO hotels: a live search that fills in over some seconds, booked and
//     paid for at once.
// Not hotelAPI.js, which is the itinerary's older hotel lookup.
//
// makeAPICall adds the signed-in customer's token itself and never repeats a
// POST, so a booking or a cancellation can't be sent twice.
import { makeAPICall } from "../apiConfig";

const enc = encodeURIComponent;

function qs(params = {}) {
  const parts = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "" || v === false) continue;
    parts.push(`${enc(k)}=${enc(Array.isArray(v) ? v.join(",") : String(v))}`);
  }
  return parts.length ? `?${parts.join("&")}` : "";
}

const post = (path, body, timeout) =>
  makeAPICall(path, { method: "POST", body: JSON.stringify(body || {}), ...(timeout ? { timeout } : {}) });

class HotelBookingAPI {
  // → { mode: "off" | "sandbox" | "live" }
  async config() {
    return makeAPICall("/hotels/config");
  }

  // ---- where ----
  // TBO's cities → [{ code, name, region, country, countryCode }] (no q: popular ones)
  async cities(q = "") {
    return makeAPICall(`/hotels/cities${qs({ q })}`);
  }

  // Google's places for the search box → [{ placeId, name, detail, kind }]
  async places(q, { session, near } = {}) {
    return makeAPICall(`/hotels/places${qs({ q, session, near })}`);
  }

  // A picked place → { lat, lng, countryCode, city: { code, name, … } | null, stayPlace, near }
  async place(placeId, { session, name } = {}) {
    return makeAPICall(`/hotels/places/${enc(placeId)}${qs({ session, name })}`);
  }

  // ---- partner hotels ----
  // → { data: [card], nights }. near ("lat,lng"): nearest that spot first.
  async ownHotels({ place, checkIn, checkOut, rooms, near, limit, lift, elderly, veg } = {}) {
    return makeAPICall(`/hotels/own${qs({ place, in: checkIn, out: checkOut, rooms, near, limit, lift, elderly, veg })}`, { timeout: 25000 });
  }

  // → { hotel: { …card, address, rooms: [{ name, maxOccupancy, options }] }, search, instant, own }
  async ownHotel(id, { checkIn, checkOut, rooms } = {}) {
    return makeAPICall(`/hotels/own/${enc(id)}${qs({ in: checkIn, out: checkOut, rooms })}`, { timeout: 25000 });
  }

  // Can this partner hotel be booked at once through TBO? → { available, searchId, code, price, … }
  async ownHotelInstant(id, { checkIn, checkOut, rooms } = {}) {
    return makeAPICall(`/hotels/own/${enc(id)}/instant${qs({ in: checkIn, out: checkOut, rooms })}`, { timeout: 40000 });
  }

  // Ask our desk to confirm a partner room; nothing is paid → { reference, total, existing }
  async requestOwnHotel(id, body) {
    return post(`/hotels/own/${enc(id)}/request`, body, 30000);
  }

  // ---- TBO search ----
  // { cityCode, checkIn, checkOut, rooms: "2,5|1", nationality } → { searchId, status, progress, found, expiresAt }
  async search(query) {
    return post("/hotels/search", query, 60000);
  }

  // Progress and one page of cards for the filters.
  async results(searchId, filters = {}) {
    return makeAPICall(`/hotels/search/${enc(searchId)}${qs(filters)}`, { timeout: 25000 });
  }

  // → { search, hotel, options: [option] }
  async hotel(searchId, code) {
    return makeAPICall(`/hotels/search/${enc(searchId)}/hotels/${enc(code)}`, { timeout: 40000 });
  }

  // The rate priced again with the hotel, and what it needs from the guests.
  async prebook({ searchId, hotelCode, optionId }) {
    return post("/hotels/prebook", { searchId, hotelCode, optionId }, 60000);
  }

  // ---- bookings (signed in) ----
  async createBooking(payload) {
    return post("/hotels/bookings", payload, 60000);
  }

  async getBooking(id) {
    return makeAPICall(`/hotels/bookings/${enc(id)}`);
  }

  // Hotels switched off isn't an error here, just no hotel bookings.
  async myBookings() {
    try {
      return await makeAPICall("/hotels/bookings/my");
    } catch (e) {
      if (e?.status === 404 && e?.code === "HOTELS_OFF") return { success: true, data: [] };
      throw e;
    }
  }

  // live: { orderId, amount (paise), currency, keyId, timeoutSec, reference } · test mode: { simulated: true }
  async createPaymentOrder(id) {
    return post(`/hotels/bookings/${enc(id)}/payment/create-order`, {}, 30000);
  }

  // { razorpayOrderId, razorpayPaymentId, razorpaySignature } or { simulated: true } → the booking
  async verifyPayment(id, payload) {
    return post(`/hotels/bookings/${enc(id)}/payment/verify`, payload, 60000);
  }

  // What cancelling now costs and gives back.
  async cancelQuote(id) {
    return makeAPICall(`/hotels/bookings/${enc(id)}/cancel-quote`);
  }

  async cancel(id, { reason } = {}) {
    return post(`/hotels/bookings/${enc(id)}/cancel`, { reason: reason || "" }, 60000);
  }
}

export const hotelBookingAPI = new HotelBookingAPI();
