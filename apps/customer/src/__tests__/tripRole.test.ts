import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tripRoleFor } from '../lib/tripRole';

const trip = {
  userId: 'owner-1',
  collaborators: [
    { userId: 'ed-1', role: 'editor' },
    { userId: 'view-1', role: 'viewer' },
    { userId: 'odd-1', role: 'admin' },
  ],
};

test('the trip owner is the owner', () => {
  assert.equal(tripRoleFor(trip, 'owner-1'), 'owner');
  assert.equal(tripRoleFor({ ownerId: 'owner-1' }, 'owner-1'), 'owner');
});

test('collaborators get the role the owner gave them', () => {
  assert.equal(tripRoleFor(trip, 'ed-1'), 'editor');
  assert.equal(tripRoleFor(trip, 'view-1'), 'viewer');
});

test('anyone else, or an unknown role, can only view (same as the server)', () => {
  assert.equal(tripRoleFor(trip, 'stranger'), 'viewer');
  assert.equal(tripRoleFor(trip, 'odd-1'), 'viewer');
  assert.equal(tripRoleFor({ userId: 'owner-1' }, 'stranger'), 'viewer');
});

test('a new trip with no owner yet is yours; no trip or no sign-in gives no role', () => {
  assert.equal(tripRoleFor({ name: 'Goa' }, 'me'), 'owner');
  assert.equal(tripRoleFor(null, 'me'), null);
  assert.equal(tripRoleFor(trip, undefined), null);
});
