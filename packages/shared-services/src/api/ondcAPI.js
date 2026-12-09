// ondcAPI.js - ONDC (Beckn TRV14) monument ticket-booking BAP client.
// Mirrors /api/ondc/* on the server and the web services/api/ondcAPI.js.
//
// This is an ASYNC BAP flow: every outbound action (search/select/init/confirm)
// returns { transactionId, messageId } immediately, then the caller POLLS
// GET /ondc/transactions/:transactionId every 2s until the transaction's
// `currentAction` flips to the matching on_* callback. See waitFor below.
import { makeAPICall, getAuthHeaders } from "../apiConfig";

const POLL_INTERVAL = 2000;
const POLL_MAX_ATTEMPTS = 15; // ~30s ceiling, matching the web store
// Search results arrive in pages from several sellers: up to a minute.
const SEARCH_POLL_MAX_ATTEMPTS = 30;

// Seller error codes in words a visitor can act on (ONDC TRV14 error codes)
const SELLER_ERRORS = {
  93202: "Tickets aren't available for this date. Please pick another day (many monuments and museums are closed on Fridays).",
};
const friendlySellerError = (e) =>
  SELLER_ERRORS[e?.code] || e?.message || "The seller could not complete this step. Please try again.";

// Visitors can search without an account; the server hands out a guest token
// with the first search. Kept for this app session: polling a guest search
// needs it, and claim() moves the search to the account after sign-in.
let guestToken = null;

async function headers() {
  const auth = await getAuthHeaders();
  return { ...auth, ...(guestToken ? { "X-Guest-Token": guestToken } : {}) };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class OndcAPI {
  // === Outbound BAP actions (each returns { success, transactionId?, messageId }) ===

  // Fire an ONDC search. { monumentName, city, state?, date?, nationality, category }
  async searchMonuments(params) {
    const res = await makeAPICall(`/ondc/search`, {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify(params),
      timeout: 30000,
    });
    if (/^[a-f0-9]{32}$/.test(res?.guestToken || "")) guestToken = res.guestToken;
    return res;
  }

  /** True when the last search was made as a guest (claim before select). */
  hasGuestSearch() {
    return !!guestToken;
  }

  // After a guest signs in to book: move the search to the account.
  // Resolves to true when it's theirs (also when there was nothing to claim).
  async claim(transactionId) {
    if (!guestToken) return true;
    const res = await makeAPICall(`/ondc/claim`, {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify({ transactionId }),
      timeout: 15000,
    });
    return !!res?.success;
  }

  /**
   * Send the customer's choice to the seller.
   * { transactionId, providerId, bppId, items: [{ id, quantity, addOns?: [{ id, quantity }] }],
   *   visitDate: "YYYY-MM-DD", fulfillmentId?, monumentName }
   * The legacy single-ticket shape { itemId, quantity } still works.
   * @param {{ transactionId: string, providerId: string, bppId?: string,
   *   items?: Array<{ id: string, quantity: number, addOns?: Array<{ id: string, quantity: number }> }>,
   *   itemId?: string, quantity?: number, visitDate?: string, fulfillmentId?: string, monumentName?: string }} params
   */
  async selectTicket({ transactionId, providerId, bppId, items, itemId, quantity, visitDate, fulfillmentId, monumentName }) {
    const lines = Array.isArray(items) && items.length ? items : itemId ? [{ id: itemId, quantity: quantity || 1 }] : [];
    return makeAPICall(`/ondc/select`, {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify({
        transactionId,
        providerId,
        ...(bppId ? { bppId } : {}),
        items: lines,
        visitDate,
        ...(fulfillmentId ? { fulfillmentId } : {}),
        ...(monumentName ? { monumentName } : {}),
      }),
      timeout: 30000,
    });
  }

  // The seller's visitor forms still to fill: { forms: [{ key, title, itemId, fields }] }
  async getForms(transactionId) {
    return makeAPICall(`/ondc/forms/${encodeURIComponent(transactionId)}`, {
      headers: await headers(),
      timeout: 30000,
    });
  }

  // Submit one seller form: { remaining }. After the last one the server
  // sends select again; poll for on_select.
  async submitForm(transactionId, { key, values }) {
    return makeAPICall(`/ondc/forms/${encodeURIComponent(transactionId)}`, {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify({ key, values }),
      timeout: 45000,
    });
  }

  /**
   * @param {{ transactionId: string, billing: { name: string, email: string, phone: string }, visitors?: any }} params
   */
  async initOrder({ transactionId, billing, visitors }) {
    return makeAPICall(`/ondc/init`, {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify({ transactionId, billing, ...(visitors ? { visitors } : {}) }),
      timeout: 30000,
    });
  }

  // { success, bookingEnabled, paymentMode: "disabled"|"simulated"|"pilot"|"live", reason }
  async bookingAvailability() {
    return makeAPICall(`/ondc/booking-availability`, {
      headers: await headers(),
    });
  }

  // A Razorpay order for the seller's final price:
  // { data: { orderId, amount (paise), currency, keyId, prefill } }
  async pay({ transactionId }) {
    return makeAPICall(`/ondc/pay`, {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify({ transactionId }),
      timeout: 30000,
    });
  }

  /**
   * payment: { razorpayOrderId, razorpayPaymentId, razorpaySignature } ({} in simulated mode)
   * @param {{ transactionId: string, payment?: any }} params
   */
  async confirmOrder({ transactionId, payment }) {
    return makeAPICall(`/ondc/confirm`, {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify({ transactionId, payment: payment || {} }),
      timeout: 30000,
    });
  }

  async checkStatus({ transactionId }) {
    return makeAPICall(`/ondc/status`, {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify({ transactionId }),
      timeout: 30000,
    });
  }

  /**
   * Cancel a booking in two steps: { transactionId, step: "quote", reasonCode:
   * "001".."007", itemId?, cancelCount? } for the seller's refund and charges,
   * then { transactionId, step: "confirm" }.
   * @param {{ transactionId: string, step?: "quote" | "confirm", reasonCode?: string, itemId?: string, cancelCount?: number }} params
   */
  async cancelOrder({ transactionId, step = "quote", reasonCode, itemId, cancelCount }) {
    return makeAPICall(`/ondc/cancel`, {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify({
        transactionId,
        step,
        ...(reasonCode ? { reasonCode } : {}),
        ...(itemId ? { itemId } : {}),
        ...(cancelCount ? { cancelCount } : {}),
      }),
      timeout: 30000,
    });
  }

  // === Queries ===

  // The poll target. Returns { success, transaction: <full OndcTransaction doc> }.
  async getTransaction(transactionId) {
    return makeAPICall(`/ondc/transactions/${encodeURIComponent(transactionId)}`, {
      headers: await headers(),
    });
  }

  // === Complaints (ONDC IGM 2.0), same endpoints as the web ===

  /** Raise a complaint on a confirmed booking: { transactionId, type, description? } → { issueId } */
  async raiseIssue({ transactionId, type, description }) {
    return makeAPICall(`/ondc/issue`, {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify({ transactionId, type, ...(description ? { description } : {}) }),
      timeout: 30000,
    });
  }

  /** One complaint with the seller's latest reply. Polled while the complaint is open. */
  async getIssue(issueId) {
    return makeAPICall(`/ondc/issues/${encodeURIComponent(issueId)}`, {
      headers: await headers(),
    });
  }

  /** Reply on a complaint: { reply: info|accept|reject|escalate|close, text?, images?, resolutionId?, rating? } */
  async respondToIssue(issueId, body) {
    return makeAPICall(`/ondc/issues/${encodeURIComponent(issueId)}/respond`, {
      method: "POST",
      headers: await headers(),
      body: JSON.stringify(body),
      timeout: 30000,
    });
  }

  /** Photos for an answer (up to 4, 5 MB each): [{ uri, name?, type? }] → { urls } */
  async uploadIssueImages(issueId, photos) {
    const form = new FormData();
    photos.forEach((p, i) =>
      form.append("images", { uri: p.uri, name: p.name || `photo-${i + 1}.jpg`, type: p.type || "image/jpeg" })
    );
    return makeAPICall(`/ondc/issues/${encodeURIComponent(issueId)}/images`, {
      method: "POST",
      headers: await headers(),
      body: form,
      timeout: 60000,
    });
  }

  /** The signed-in customer's complaints: { issues: [...] } */
  async getMyIssues() {
    return makeAPICall(`/ondc/my-issues`, {
      headers: await headers(),
    });
  }

  // Confirmed tickets only. Returns { success, tickets: [...] }.
  async getMyTickets() {
    return makeAPICall(`/ondc/my-tickets`, {
      headers: await headers(),
    });
  }

  // === Polling helpers ===

  /**
   * Collect on_search pages until the server marks the search complete (every
   * seller's last page) or a minute passes. Resolves to { txn, error }: txn is
   * the latest transaction with results (null if no seller answered).
   * isStale() lets a screen stop a search it has replaced.
   * @param {string} transactionId
   * @param {{ onTick?: (txn: any) => void, isStale?: () => boolean }} [opts]
   * @returns {Promise<{ txn: any, error: string | null }>}
   */
  async pollSearch(transactionId, { onTick, isStale } = {}) {
    let latest = null;
    for (let attempt = 0; attempt < SEARCH_POLL_MAX_ATTEMPTS; attempt++) {
      await sleep(POLL_INTERVAL);
      if (isStale?.()) return { txn: latest, error: null };
      let txn;
      try {
        txn = (await this.getTransaction(transactionId))?.transaction;
      } catch {
        continue; // transient; keep polling
      }
      if (!txn) continue;
      if (txn.searchResults) {
        latest = txn;
        onTick?.(txn);
        if (txn.searchPagination?.complete) return { txn, error: null };
      }
      if (txn.currentAction === "search_failed" || txn.currentAction === "on_search_error" || txn.status === "error") {
        return { txn: latest, error: latest ? null : friendlySellerError(txn.lastError) };
      }
    }
    return { txn: latest, error: latest ? null : "The sellers didn't answer in time. Please try again." };
  }

  /**
   * Poll until currentAction is expectedAction (an on_* string). Resolves to
   * { txn, error }: error is set when the seller refused (`<action>_failed`,
   * `on_<action>_error`) or the wait timed out. on_confirm also counts as
   * reached once the transaction has an ondcOrderId.
   * @param {string} transactionId
   * @param {string} expectedAction
   * @param {{ onTick?: (txn: any) => void, attempts?: number }} [opts]
   * @returns {Promise<{ txn: any, error: string | null }>}
   */
  async waitFor(transactionId, expectedAction, { onTick, attempts = POLL_MAX_ATTEMPTS } = {}) {
    const sent = expectedAction.replace(/^on_/, "");
    for (let attempt = 0; attempt < attempts; attempt++) {
      await sleep(POLL_INTERVAL);
      let txn;
      try {
        txn = (await this.getTransaction(transactionId))?.transaction;
      } catch {
        continue;
      }
      if (!txn) continue;
      onTick?.(txn);
      if (txn.currentAction === `${sent}_failed` || txn.currentAction === `${expectedAction}_error`) {
        return { txn, error: friendlySellerError(txn.lastError) };
      }
      if (txn.currentAction === expectedAction || (expectedAction === "on_confirm" && txn.ondcOrderId)) {
        return { txn, error: null };
      }
    }
    return { txn: null, error: "The seller is taking too long to answer. Please try again." };
  }

  // Older helper kept for existing callers: the transaction once
  // currentAction === expectedAction, the failed transaction, or null on timeout.
  async pollForCallback(transactionId, expectedAction, onTick) {
    const { txn } = await this.waitFor(transactionId, expectedAction, { onTick });
    return txn;
  }
}

export const ondcAPI = new OndcAPI();
