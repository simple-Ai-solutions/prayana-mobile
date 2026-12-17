import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numberPlaces, numberByName } from '../components/chat/placeNumbers';
import { editableTrips, dayHas, stopFrom } from '../components/chat/addToTrip';
import { voiceErrorText } from '../components/chat/useVoiceInput';
import { slimMessages } from '../components/chat/useChatStore';

const goa = [
  { name: 'Baga Beach', latitude: 15.55, longitude: 73.75 },
  { name: 'Fort Aguada', latitude: 15.49, longitude: 73.77 },
  { name: 'No Coords Cafe' },
  { name: 'Basilica of Bom Jesus', latitude: 15.5, longitude: 73.91 },
];

test('places are numbered in the order Isha mentions them, unmentioned ones last, no coordinates no pin', () => {
  const list = numberPlaces('Start at **Fort Aguada**, then **Baga Beach**. Also see No Coords Cafe.', goa as any);
  assert.deepEqual(list.map((x) => [x.n, x.place.name]), [[1, 'Fort Aguada'], [2, 'Baga Beach'], [3, 'Basilica of Bom Jesus']]);
  assert.equal(numberByName(list).get('baga beach'), 2);
});

test('one located place is not a map', () => {
  assert.deepEqual(numberPlaces('x', [goa[0]] as any), []);
  assert.deepEqual(numberPlaces('x', null), []);
});

test('only trips you own or edit, with days, are offered; upcoming soonest first', () => {
  const day = [{ dayNumber: 1, activities: [] }];
  const trips = [
    { tripId: 'past', userId: 'me', startDate: '2026-01-01', days: day },
    { tripId: 'later', userId: 'me', startDate: '2027-03-01', days: day },
    { tripId: 'soon', userId: 'other', collaborators: [{ userId: 'me', role: 'editor' }], startDate: '2027-01-02', days: day },
    { tripId: 'viewing', userId: 'other', collaborators: [{ userId: 'me', role: 'viewer' }], startDate: '2027-01-01', days: day },
    { tripId: 'nodays', userId: 'me', startDate: '2027-01-01', days: [] },
  ];
  assert.deepEqual(editableTrips(trips, 'me', new Date(2026, 11, 17)).map((t) => t.tripId), ['soon', 'later', 'past']);
});

test('a place becomes the next stop of the day, with its coordinates; repeats are caught', () => {
  const day = { dayNumber: 2, activities: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] };
  const stop = stopFrom(goa[1] as any, day, 'https://img/x.jpg');
  assert.equal(stop.name, 'Fort Aguada');
  assert.equal(stop.timeSlot, 'afternoon');
  assert.equal(stop.order, 3);
  assert.deepEqual(stop.coordinates, { lat: 15.49, lng: 73.77 });
  assert.equal(stop.image, 'https://img/x.jpg');
  assert.equal(dayHas({ dayNumber: 1, activities: [{ name: 'fort aguada ' }] }, goa[1] as any), true);
  assert.equal(dayHas(day, goa[1] as any), false);
});

test('voice errors read as plain advice; a cancelled listen says nothing', () => {
  assert.match(voiceErrorText('not-allowed') || '', /Allow the microphone/);
  assert.match(voiceErrorText('no-speech') || '', /Didn't catch that/);
  assert.equal(voiceErrorText('aborted'), null);
});

test("a saved chat keeps Isha's newest cards and the rating, within a size budget", () => {
  const big = 'x'.repeat(30000);
  const messages: any[] = [
    { id: 'u1', role: 'user', content: 'Goa?', timestamp: 't' },
    { id: 'a1', role: 'assistant', content: 'old', timestamp: 't', topPlaces: [{ name: 'Old', description: big }] },
    ...Array.from({ length: 4 }, (_, i) => ({
      id: `a${i + 2}`, role: 'assistant', content: `r${i}`, timestamp: 't',
      images: [{ url: `https://i/${i}.jpg` }], topPlaces: [{ name: `P${i}`, description: big }],
      metadata: { messageId: `srv-${i}`, model: 'x' }, feedback: i === 3 ? 'up' : undefined,
    })),
  ];
  const slim = slimMessages(messages);
  const last = slim[slim.length - 1] as any;
  assert.equal(last.topPlaces[0].name, 'P3');
  assert.equal(last.images[0].url, 'https://i/3.jpg');
  assert.deepEqual(last.metadata, { messageId: 'srv-3' });
  assert.equal(last.feedback, 'up');
  // The budget runs out before the oldest reply: it keeps only its words
  assert.equal((slim[1] as any).topPlaces, undefined);
  assert.equal(slim[1].content, 'old');
  assert.equal(slim[0].role, 'user');
});

test('a place far from the rest gets no pin, so the map stays on the trip', () => {
  const places = [
    { name: 'Baga', latitude: 15.55, longitude: 73.75 },
    { name: 'Old Goa', latitude: 15.5, longitude: 73.91 },
    { name: 'Palolem', latitude: 15.01, longitude: 74.02 },
    { name: 'Udupi Temple', latitude: 13.34, longitude: 74.75 },
  ];
  assert.deepEqual(numberPlaces('', places as any).map((x) => x.place.name), ['Baga', 'Old Goa', 'Palolem']);
});
