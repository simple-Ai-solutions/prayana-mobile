// @prayana/shared-services - Barrel export for all API services and config
// This package provides all API services, socket service, and configuration
// for the Prayana AI React Native monorepo.

// ===== Firebase =====
export { app, auth } from './firebase';

// ===== Location Detection =====
export { locationDetectionService } from './locationDetectionService';

// ===== API Configuration =====
export {
  API_CONFIG,
  makeAPICall,
  makeItineraryAPICall,
  makeChatAPICall,
  replaceUrlParams,
  apiHelpers,
  setBaseURL,
  getBaseURL,
  setAuthTokenProvider,
  getAuthToken,
  getAuthHeaders,
} from './apiConfig';

// ===== Auth API =====
export {
  syncUserWithBackend,
  fetchUserProfile,
  updateUserProfile,
  saveEmailPreference,
  saveNotificationPreferences,
  saveFcmToken,
  deleteFcmToken,
  sendPhoneOtp,
  verifyPhoneOtp,
  linkPhoneToAccount,
  sendEmailOtp,
  verifyEmailOtp,
} from './authAPI';

// ===== Socket Service =====
export { default as socketService } from './socketService';

// ===== Payment Service (Razorpay) =====
export { openCheckout, toPaise } from './paymentService';
export type { PaymentResult, RazorpayOptions, RazorpaySuccess } from './paymentService';

// ===== API Services =====

// Activity Marketplace
export { activityMarketplaceAPI } from './api/activityMarketplaceAPI';

// Admin
export { adminAPI, setAdminStorage } from './api/adminAPI';

// Booking
export { bookingAPI } from './api/bookingAPI';

// Business
export { businessAPI } from './api/businessAPI';

// Country Content
export { default as countryContentAPI } from './api/countryContentAPI';

// Create Trip
export { createTripAPI } from './api/createTripAPI';

// Destination (with streaming support)
export {
  destinationAPI,
  hierarchicalSearch,
  streamingSearch,
  quickSearch,
  StreamingErrorTypes,
  StreamingConfig,
} from './api/destinationAPI';

// Dispute
export { default as disputeAPI, setDisputeAdminTokenGetter } from './api/disputeAPI';

// eSIM
export { esimAPI } from './api/esimAPI';

// Membership / VIP
export { membershipAPI } from './api/membershipAPI';

// ONDC monument ticket booking (Beckn TRV14 BAP — async, poll-based)
export { ondcAPI } from './api/ondcAPI';

// Outstation Cabs (chauffeur-driven intercity; server-side pricing + Razorpay)
export { cabAPI } from './api/cabAPI';

// Holiday Packages
export { holidayPackagesAPI } from './api/holidayPackagesAPI';

// Transport Rentals (taxi, self-drive 2W/4W, airport transfer)
export { transportAPI } from './api/transportAPI';

// Support tickets (shared by vendor + customer)
export { supportAPI } from './api/supportAPI';

// Identity Vault (user-stored passport, Aadhaar, PAN, visa)
export { identityAPI } from './api/identityAPI';

// Saved Payment Methods (Razorpay tokenized)
export { paymentMethodsAPI } from './api/paymentMethodsAPI';

// Favorites
export { default as favoritesAPI } from './api/favoritesAPI';

// Itineraries (Quick Itinerary + detail)
export { itineraryAPI } from './api/itineraryAPI';

// Videos (destination "Videos" tab)
export { videosAPI } from './api/videosAPI';

// Tickets (place-detail "Tickets" tab — official/partner booking links)
export { ticketsAPI } from './api/ticketsAPI';

// Captain Tours (guide-run trips)
export { captainAPI } from './api/captainAPI';

// Community Q&A
export { default as communityAPI } from './api/communityAPI';

// Feedback
export { feedbackAPI } from './api/feedbackAPI';

// Hotel
export { default as hotelAPI, setHotelSearchAPIURL, setHotelSupplierAPIURL } from './api/hotelAPI';

// Hotel search and booking (/api/hotels): partner hotels on request, TBO hotels at once
export { hotelBookingAPI } from './api/hotelBookingAPI';

// Centralized API index (destinationAPI, tripPlanningAPI, userAPI)
export { default as apiServices } from './api/index';

// Interest
export { interestAPI } from './api/interestAPI';

// Invoice
export { invoiceAPI } from './api/invoiceAPI';

// Message
export { messageAPI } from './api/messageAPI';

// Packing
export { getPackingList, updatePackingList, togglePackingItem } from './api/packingAPI';

// Payout
export { payoutAPI, setPayoutAdminTokenGetter } from './api/payoutAPI';

// Photo
export { uploadPhoto, getTripPhotos, likePhoto, addComment, deletePhoto } from './api/photoAPI';

// Poll
export { createPoll, getTripPolls, voteOnPoll, closePoll, deletePoll } from './api/pollAPI';

// Question
export { questionAPI } from './api/questionAPI';

// Route-Based Suggestions
export { routeBasedSuggestionsAPI } from './api/routeBasedSuggestionsAPI';

// Route Optimization
export {
  optimizeRoute,
  optimizeRouteWithAI,
  optimizeAllDays,
  calculateTravelTime,
  routeOptimizationAPI,
} from './api/routeOptimizationAPI';

// Share & Export
export {
  generateShareLink,
  generateICalendar,
  generatePDFHTML,
  requestPDFExport,
  shareExportAPI,
} from './api/shareExportAPI';

// Time Slot
export { timeSlotAPI } from './api/timeSlotAPI';

// Transportation
export { transportationAPI } from './api/transportationAPI';

// Trip Planning
export { tripPlanningAPI, setTripPlanningStorage } from './api/tripPlanningAPI';

// User
export { userAPI, setUserAPIStorage } from './api/userAPI';

// Variant
export { variantAPI } from './api/variantAPI';

// Holiday Packages (vendor management)
export { packageAPI } from './api/packageAPI';

// Vehicle rentals (vendor management)
export { vehicleAPI } from './api/vehicleAPI';

// Drivers (vendor management)
export { driverAPI } from './api/driverAPI';

// Refer & Earn
export { referralAPI } from './api/referralAPI';
