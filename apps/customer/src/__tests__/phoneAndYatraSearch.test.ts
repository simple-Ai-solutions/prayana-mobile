// The +91 phone field in package checkout, and the Divya Darshana search
// (spelling-blind matching and the suggestions under the search box).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indianPhoneInput, fullIndianPhone, indianPhoneOk } from '../lib/phoneInput';
import { yatraMatches, darshanaSuggestions } from '../lib/darshana';

test('phone: plain 10 digits, saved with +91', () => {
  assert.equal(indianPhoneInput('98765 43210'), '9876543210');
  assert.equal(indianPhoneInput('98765432109'), '9876543210');
  assert.equal(indianPhoneInput('+91 98765 43210'), '9876543210');
  assert.equal(indianPhoneInput('919876543210'), '9876543210');
  assert.equal(indianPhoneInput('09876543210'), '9876543210');
  assert.equal(indianPhoneInput('abc98'), '98');
  assert.equal(fullIndianPhone('9876543210'), '+919876543210');
  assert.equal(fullIndianPhone(''), '');
  assert.ok(indianPhoneOk('9876543210'));
  assert.ok(!indianPhoneOk('987654321'));
  assert.ok(!indianPhoneOk('1234567890'));
});

test('phone: a foreign number with its own code is kept whole', () => {
  assert.equal(indianPhoneInput('+1 415 555 0100'), '+14155550100');
  assert.equal(fullIndianPhone('+14155550100'), '+14155550100');
  assert.ok(indianPhoneOk('+14155550100'));
});

const P = (title: string, dests: string[], tags: string[] = []) => ({
  _id: title, title, primaryDestination: dests[0], destinations: dests.map((name) => ({ name })), tags,
});
const PKGS = [
  P('Char Dham Yatra — 9N/10D', ['Haridwar', 'Kedarnath', 'Badrinath']),
  P('Kedarnath Helicopter Darshan', ['Dehradun', 'Kedarnath']),
  P('Varanasi, Prayagraj & Ayodhya — Group Tour', ['Varanasi', 'Prayagraj', 'Ayodhya'], ['grouptour']),
  P('Ujjain Omkareshwar Darshan', ['Ujjain', 'Omkareshwar']),
  P('Mathura Vrindavan Weekend', ['Mathura', 'Vrindavan']),
];

test('yatra search forgives spelling and finds circuits by name', () => {
  const titles = (q: string) => PKGS.filter((p) => yatraMatches(p, q)).map((p) => p.title);
  assert.equal(titles('kedarnat').length, 2);
  assert.deepEqual(titles('vrindaavan'), ['Mathura Vrindavan Weekend']);
  // Circuit names find yatras whose text never says them
  assert.deepEqual(titles('kaashi'), ['Varanasi, Prayagraj & Ayodhya — Group Tour']);
  assert.deepEqual(titles('jyotirlinga'), ['Ujjain Omkareshwar Darshan']);
  assert.equal(titles('').length, PKGS.length);
});

test('suggestions: circuits, places and yatras as you type', () => {
  assert.deepEqual(darshanaSuggestions(PKGS, 'k'), []);
  const ked = darshanaSuggestions(PKGS, 'ked');
  assert.deepEqual(ked[0], { kind: 'place', label: 'Kedarnath', count: 2 });
  assert.ok(ked.some((s) => s.kind === 'yatra' && s.label === 'Kedarnath Helicopter Darshan'));
  const char = darshanaSuggestions(PKGS, 'char');
  assert.deepEqual(char[0], { kind: 'circuit', key: 'chardham', label: 'Char Dham', count: 2 });
  const vri = darshanaSuggestions(PKGS, 'brindavan'.replace('b', 'v'));
  assert.ok(vri.some((s) => s.kind === 'place' && s.label === 'Vrindavan'));
  assert.ok(darshanaSuggestions(PKGS, 'ayod').some((s) => s.kind === 'circuit' && s.label === 'Ayodhya'));
  assert.ok(!darshanaSuggestions(PKGS, 'ayod').some((s) => s.kind === 'place' && s.label === 'Ayodhya'));
  assert.ok(darshanaSuggestions(PKGS, 'ked', 3).length <= 3);
});
