// Vehicle rentals and booking amounts. Fixtures are shaped like the live
// answers of GET /vehicles, /vehicles/:id/price-estimate and
// /transport-bookings/my-bookings, so a field the server doesn't send can't
// creep back in (the screens used to read name/perDay/city and got nothing).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  VEHICLE_FILTERS,
  bookingBody,
  canBook,
  canCancelRide,
  canPayRide,
  driverProblem,
  dropPointsOf,
  estimateQuery,
  filterRides,
  firstFreePoint,
  kmRule,
  pickupPointsOf,
  pickupTimes,
  priceLines,
  rentalsOnly,
  rideDates,
  rideStatus,
  rideTitle,
  rideTotal,
  shopPlace,
  tripProblem,
  vehicleName,
  vehiclePhotos,
  vehiclePlace,
  vehicleRate,
  word,
  type RentalForm,
  type RideBooking,
  type Vehicle,
} from '../lib/vehicles';
import { bookingTitle, bookingTotal } from '../lib/bookingAmount';
import { requiredDocsFor } from '../lib/legalRegistry';

const baleno: Vehicle = {
  _id: '6a75e1b389d1e73e41b224e8',
  slug: 'maruti-suzuki-baleno-self-drive-si9f26',
  title: 'Maruti Suzuki Baleno – Self Drive',
  serviceType: 'self_drive_4wheeler',
  vehicleType: 'hatchback',
  primaryImage: 'https://x/0.jpg',
  images: [{ url: 'https://x/0.jpg' }, { url: 'https://x/1.jpg' }],
  business: { businessName: 'Northeastride.India' },
  location: { city: 'Guwahati', state: 'Assam', pickupPoints: [] },
  vehicleDetails: { make: 'Maruti Suzuki', model: 'Baleno', seatingCapacity: 5, luggageCapacity: 4, fuelType: 'petrol', transmission: 'manual' },
  pricing: { dailyRate: 1900, originalDailyRate: 2200, hourlyRate: 0, perKmRate: 12, minimumKm: 0, excessKmRate: 12, securityDeposit: 2000 },
  customerRequirements: { minimumAge: 21 },
  cancellationPolicy: 'strict',
};
const ignis: Vehicle = {
  ...baleno,
  _id: '6aefcfeaa983c70757cbbc6b',
  business: { businessName: 'EZ cars' },
  location: {
    city: 'Prayagraj',
    state: 'Uttar Pradesh',
    pickupPoints: [
      { _id: 'air', name: 'Prayagraj Airport', isAirport: true, deliveryCharge: 500, availableForDrop: false },
      { _id: 'civil', name: 'EZ cars, Civil Lines', address: 'Stretchy Rd', deliveryCharge: 0 },
      { _id: 'old', name: 'Closed', deliveryCharge: 0, isActive: false },
    ],
  },
};
const form: RentalForm = {
  pickupDate: '2027-01-10', dropDate: '2027-01-12', pickupTime: '10:00', dropTime: '10:00',
  pickupPointId: '', dropPointId: '', pickupText: '', dropText: '',
  name: ' Asha Rao ', age: '29', phone: '9876543210', email: ' asha@example.com ',
};
const now = new Date(2026, 11, 17, 14, 20);

describe('a vehicle listing', () => {
  test('shows the name, place, photos and rate the server sends', () => {
    assert.equal(vehicleName(baleno), 'Maruti Suzuki Baleno – Self Drive');
    assert.equal(vehiclePlace(baleno), 'Guwahati, Assam');
    assert.deepEqual(vehiclePhotos(baleno), ['https://x/0.jpg', 'https://x/1.jpg']);
    assert.deepEqual(vehicleRate(baleno), { price: '₹1,900', per: 'a day', was: '₹2,200' });
    assert.equal(word('suv'), 'SUV');
    assert.equal(word('hatchback'), 'Hatchback');
  });

  test('can be booked only with a daily rate and a slug', () => {
    assert.equal(canBook(baleno), true);
    assert.equal(canBook({ ...baleno, pricing: { dailyRate: 0, perKmRate: 12 } }), false);
    assert.equal(canBook({ ...baleno, slug: undefined }), false);
  });

  test('filters ask for the service types the server has', () => {
    assert.deepEqual(VEHICLE_FILTERS.map((f) => f.serviceType), [undefined, 'self_drive_4wheeler', 'self_drive_2wheeler', 'chauffeur_driven']);
  });

  test('says the daily distance only when the shop set one', () => {
    assert.equal(kmRule(baleno), '');
    assert.equal(kmRule({ ...baleno, pricing: { minimumKm: 120, excessKmRate: 8 } }), '120 km a day included, then ₹8 a km, paid at the shop.');
    assert.equal(kmRule({ ...baleno, pricing: { minimumKm: 250 } }), '250 km a day included.');
  });

  test('pickup points: closed ones hidden, a free one picked first', () => {
    assert.deepEqual(pickupPointsOf(ignis).map((p) => p._id), ['air', 'civil']);
    assert.deepEqual(dropPointsOf(ignis).map((p) => p._id), ['civil']);
    assert.equal(firstFreePoint(pickupPointsOf(ignis)), 'civil');
    assert.equal(firstFreePoint([{ _id: 'a', deliveryCharge: 300 }]), '');
  });
});

describe('booking a rental', () => {
  test('today only offers the hours still to come', () => {
    assert.equal(pickupTimes('2026-12-17', now)[0], '15:00');
    assert.equal(pickupTimes('2026-12-18', now)[0], '07:00');
  });

  test('dates are checked before anything is sent', () => {
    assert.equal(tripProblem(baleno, form, now), null);
    assert.match(tripProblem(baleno, { ...form, pickupDate: '' }, now)!, /collect/);
    assert.match(tripProblem(baleno, { ...form, pickupDate: '2026-12-01' }, now)!, /passed/);
    assert.match(tripProblem(baleno, { ...form, dropDate: '2027-01-09' }, now)!, /before the pickup/);
    assert.match(tripProblem(baleno, { ...form, dropDate: '2027-01-10', dropTime: '09:00' }, now)!, /return time/);
    assert.match(tripProblem({ ...baleno, serviceType: 'chauffeur_driven' }, form, now)!, /picks you up/);
  });

  test('a self-drive needs a driver old enough, with a phone and email', () => {
    assert.equal(driverProblem(baleno, form), null);
    assert.match(driverProblem(baleno, { ...form, age: '20' })!, /21 or over/);
    assert.match(driverProblem(baleno, { ...form, age: '' })!, /age/);
    assert.match(driverProblem(baleno, { ...form, phone: '98765' })!, /10-digit/);
    assert.match(driverProblem(baleno, { ...form, email: 'asha' })!, /email/);
    // With a driver provided, nobody's age matters
    assert.equal(driverProblem({ ...baleno, serviceType: 'chauffeur_driven' }, { ...form, age: '' }), null);
  });

  test('sends what the server reads', () => {
    const legal = requiredDocsFor('booking:transport_self_drive').map((d) => ({ slug: d.slug, version: d.version }));
    const body = bookingBody(baleno, form, { phone: '+919876543210', legal });
    assert.deepEqual(body, {
      vehicleListingId: baleno._id,
      bookingType: 'daily',
      tripDetails: {
        pickupDate: '2027-01-10', dropDate: '2027-01-12', pickupTime: '10:00', dropTime: '10:00',
        pickupLocation: { name: 'Northeastride.India, Guwahati' },
        dropLocation: { name: 'Northeastride.India, Guwahati' },
      },
      passengers: { count: 1 },
      driver: { name: 'Asha Rao', age: 29, phone: '+919876543210' },
      customerName: 'Asha Rao', customerEmail: 'asha@example.com', customerPhone: '+919876543210',
      acceptedLegalDocs: legal,
    });
    assert.ok(legal.some((d) => d.slug === 'self-drive-rental'));
  });

  test('a chosen point goes by id, with its name to read', () => {
    const body = bookingBody(ignis, { ...form, pickupPointId: 'air', dropPointId: 'civil' }, { phone: '1', legal: [] });
    assert.equal(body.tripDetails.pickupPointId, 'air');
    assert.equal(body.tripDetails.pickupLocation.name, 'Prayagraj Airport');
    assert.equal(body.tripDetails.dropLocation.name, 'EZ cars, Civil Lines, Stretchy Rd');
    assert.equal(estimateQuery({ ...form, pickupPointId: 'air' }).pickupPointId, 'air');
  });

  test('with a driver: the typed place, and no driver details', () => {
    const body = bookingBody({ ...baleno, serviceType: 'chauffeur_driven' }, { ...form, pickupText: ' Hotel Taj ' }, { phone: '1', legal: [] });
    assert.equal(body.tripDetails.pickupLocation.name, 'Hotel Taj');
    assert.equal(body.tripDetails.dropLocation.name, 'Hotel Taj');
    assert.equal('driver' in body, false);
  });

  test('the bill is the server\'s lines', () => {
    const estimate = { duration: 2, rentalAmount: 3800, gstPercent: 5, gstAmount: 190, platformFee: 59, totalAmount: 4049 };
    const lines = priceLines(estimate);
    assert.deepEqual(lines, [
      { label: 'Rental for 2 days', amount: 3800 },
      { label: 'GST (5%)', amount: 190 },
      { label: 'Platform fee', amount: 59 },
    ]);
    assert.equal(lines.reduce((n, l) => n + l.amount, 0), estimate.totalAmount);
  });

  test('the shop\'s place reads well without a name', () => {
    assert.equal(shopPlace({ ...baleno, business: null }), 'The rental shop, Guwahati');
  });
});

describe('a vehicle booking', () => {
  const base: RideBooking = {
    _id: 'b1', status: 'payment_pending', bookingType: 'daily',
    paymentDeadlineAt: '2026-12-17T14:35:00+05:30',
    tripDetails: { pickupDate: '2027-01-10T00:00:00.000Z', dropDate: '2027-01-12T00:00:00.000Z' },
    vehicleSnapshot: { title: 'Baleno' }, pricing: { totalAmount: 4049 }, payment: { status: 'unpaid' },
  };
  const at = (iso: string) => new Date(iso);
  const inTime = at('2026-12-17T14:25:00+05:30');
  const late = at('2026-12-17T14:40:00+05:30');

  test('can be paid for 15 minutes, then says it expired', () => {
    assert.equal(canPayRide(base, inTime), true);
    assert.equal(rideStatus(base, inTime).label, 'Not paid yet');
    assert.equal(canPayRide(base, late), false);
    assert.equal(rideStatus(base, late).label, 'Expired');
    assert.equal(rideStatus({ ...base, status: 'cancelled', cancellation: { requestedBy: 'system' } }, late).label, 'Expired');
    assert.equal(rideStatus({ ...base, status: 'cancelled', cancellation: { requestedBy: 'customer' } }, late).label, 'Cancelled');
  });

  test('a paid one is never asked for money again', () => {
    const paid: RideBooking = { ...base, status: 'confirmed', payment: { status: 'paid', paidAmount: 4049 } };
    assert.equal(canPayRide(paid, inTime), false);
    assert.equal(canPayRide({ ...base, payment: { status: 'paid' } }, inTime), false);
    assert.equal(canCancelRide(paid), true);
    assert.equal(canCancelRide({ ...paid, status: 'completed' }), false);
    assert.equal(rideTotal(paid), 4049);
    assert.equal(rideTitle(paid), 'Baleno');
    assert.match(rideDates(paid), /10 Jan to .*12 Jan/);
  });

  test('sorts into the same tabs as other bookings; cabs left out', () => {
    const confirmed: RideBooking = { ...base, _id: 'b2', status: 'confirmed', payment: { status: 'paid' } };
    const done: RideBooking = { ...base, _id: 'b3', status: 'completed', tripDetails: { pickupDate: '2026-01-01', dropDate: '2026-01-02' } };
    const cab: RideBooking = { ...base, _id: 'b4', bookingType: 'one_way' };
    const ids = (l: RideBooking[]) => l.map((b) => b._id);
    const list = rentalsOnly([base, confirmed, done, cab]);
    assert.deepEqual(ids(list), ['b1', 'b2', 'b3']);
    assert.deepEqual(ids(filterRides(list, 'upcoming', inTime)), ['b1', 'b2']);
    assert.deepEqual(ids(filterRides(list, 'upcoming', late)), ['b2']);
    assert.deepEqual(ids(filterRides(list, 'cancelled', late)), ['b1']);
    assert.deepEqual(ids(filterRides(list, 'completed', late)), ['b3']);
  });
});

describe('an activity booking', () => {
  test('shows what was paid, from the field the server fills', () => {
    assert.equal(bookingTotal({ pricing: { totalAmount: 2500 } }), 2500);
    assert.equal(bookingTotal({ pricing: { total: 900 }, totalAmount: 1 }), 900);
    assert.equal(bookingTotal({ totalAmount: 700 }), 700);
    assert.equal(bookingTotal(null), 0);
  });
  test('keeps its name after the listing is gone', () => {
    assert.equal(bookingTitle({ activity: null, activitySnapshot: { title: 'Splash Bungy' } }), 'Splash Bungy');
    assert.equal(bookingTitle({}), 'Activity');
  });
});
