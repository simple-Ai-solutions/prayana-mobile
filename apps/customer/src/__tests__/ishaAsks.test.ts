import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askRequest, missingOf, dayLabels } from '../components/chat/askRequest';
import {
  cleanCity,
  cleanCount,
  learnFrom,
  prefsForServer,
  useIshaMemory,
} from '../components/chat/ishaMemory';
import type { AskCardData } from '../components/chat/types';

// The card the server sends for "cab to Mysore" with nothing remembered
const cab: AskCardData = {
  service: 'cab',
  title: 'Cab to Mysore',
  button: 'Show cab fares',
  parts: [
    { text: 'Outstation cab' },
    { id: 'from', text: ' from {}' },
    { text: ' to Mysore' },
    { id: 'date', text: ' on {}' },
    { id: 'trip', text: ', {}' },
    { id: 'people', text: ', for {}' },
  ],
  questions: [
    { id: 'from', label: 'Starting from?', type: 'place', options: [] },
    {
      id: 'date',
      label: 'Which day?',
      type: 'date',
      options: ['Tomorrow', 'Sat 19 Dec'],
      values: { Tomorrow: 'Fri, 18 Dec 2026', 'Sat 19 Dec': 'Sat, 19 Dec 2026' },
    },
    {
      id: 'people',
      label: 'How many people?',
      type: 'choice',
      options: ['1', '2', '7+'],
      values: { 1: '1 person', 2: '2 people', '7+': '7 or more people' },
    },
    {
      id: 'trip',
      label: 'One way or return?',
      type: 'choice',
      options: ['One way', 'Round trip'],
      default: 'One way',
      values: { 'One way': 'one way', 'Round trip': 'round trip' },
    },
  ],
};

test('the picks make one message, with the words for each option', () => {
  assert.equal(
    askRequest(cab, { from: 'Bengaluru', date: 'Sat 19 Dec', people: '2' }),
    'Outstation cab from Bengaluru to Mysore on Sat, 19 Dec 2026, one way, for 2 people'
  );
});

test('a calendar day sends its full date', () => {
  const day = dayLabels(new Date(2026, 11, 23));
  assert.deepEqual(day, { chip: 'Wed 23 Dec', said: 'Wed, 23 Dec 2026' });
  assert.match(
    askRequest(cab, { from: 'Pune', date: day.chip, people: '1' }, { [day.chip]: day.said }),
    /on Wed, 23 Dec 2026, one way, for 1 person$/
  );
});

test('required picks are listed until made; defaults count as made', () => {
  assert.deepEqual(
    missingOf(cab, {}).map((q) => q.id),
    ['from', 'date', 'people']
  );
  assert.deepEqual(missingOf(cab, { from: 'Pune', date: 'Tomorrow', people: '7+' }), []);
});

test('Isha learns the starting city and a whole number of people, nothing else', () => {
  assert.deepEqual(learnFrom('cab', { from: 'Bengaluru', people: '4' }), {
    homeCity: 'Bengaluru',
    travellers: 4,
  });
  assert.deepEqual(learnFrom('cab', { from: 'Your location', people: '7+' }), {});
  assert.deepEqual(learnFrom('hotel', { from: 'Delhi', people: '3' }), { travellers: 3 });
  assert.deepEqual(learnFrom('flight', { from: 'Bengaluru', people: '2' }), {
    homeCity: 'Bengaluru',
    travellers: 2,
  });
  assert.deepEqual(learnFrom('trip', { from: 'Mysuru', who: 'Couple' }), {
    homeCity: 'Mysuru',
    travellers: 2,
  });
  assert.equal(cleanCity('<b>x</b>'), null);
  assert.equal(cleanCount('25'), null);
});

test('remember, send, forget', () => {
  const m = useIshaMemory.getState();
  m.forget();
  assert.equal(prefsForServer(useIshaMemory.getState().prefs), undefined);
  m.remember({ homeCity: 'Bengaluru', travellers: 2 });
  m.remember({ homeCity: 'not a city!!' }); // ignored, keeps Bengaluru
  assert.deepEqual(prefsForServer(useIshaMemory.getState().prefs), {
    homeCity: 'Bengaluru',
    travellers: 2,
  });
  m.forget('travellers');
  assert.deepEqual(useIshaMemory.getState().prefs, { homeCity: 'Bengaluru', travellers: null });
  m.forget();
  assert.deepEqual(useIshaMemory.getState().prefs, { homeCity: null, travellers: null });
});
