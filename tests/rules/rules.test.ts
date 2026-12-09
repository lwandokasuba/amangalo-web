import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, it } from 'vitest';
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { ref, set, get } from 'firebase/database';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-amangalo-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    database: { rules: readFileSync('database.rules.json', 'utf8'), host: '127.0.0.1', port: 9000 },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'competitions/c1'), { name: 'Cup', ownerId: 'owner' });
    await setDoc(doc(ctx.firestore(), 'competitions/c1/participants/p1'), { name: 'A', claimTokenHash: 'secret' });
    await setDoc(doc(ctx.firestore(), 'joinCodes/ABC123'), { competitionId: 'c1' });
    await set(ref(ctx.database(), 'competitionAdmins/c1'), { owner: true });
    await set(ref(ctx.database(), 'live/c1/matches/m1'), { homeScore: 0, awayScore: 0, updatedAt: 1, updatedBy: 'owner' });
    await setDoc(doc(ctx.firestore(), 'venues/v1'), { name: 'East Park', ownerId: 'owner' });
    await setDoc(doc(ctx.firestore(), 'venues/v1/bookings/b1'), { customerName: 'A', customerPhone: '260977000000', customerUid: 'u1' });
    await setDoc(doc(ctx.firestore(), 'venues/v1/days/20261205'), { busy: {} });
    await setDoc(doc(ctx.firestore(), 'venues/v1/payments/p1'), { amount: 100 });
    await setDoc(doc(ctx.firestore(), 'venueSecrets/v1'), { creds: 'x' });
    await set(ref(ctx.database(), 'venueLive/v1/20261205'), 1);
  });
});

afterAll(async () => {
  await env?.cleanup();
});

describe('Firestore', () => {
  it('anyone can read a competition', async () => {
    await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'competitions/c1')));
  });
  it('clients cannot write competitions, even the owner', async () => {
    await assertFails(setDoc(doc(env.authenticatedContext('owner').firestore(), 'competitions/c1'), { name: 'Hacked' }));
    await assertFails(setDoc(doc(env.authenticatedContext('x').firestore(), 'competitions/new'), { name: 'X' }));
  });
  it('participants (with claim token hashes) are never readable', async () => {
    await assertFails(getDoc(doc(env.authenticatedContext('owner').firestore(), 'competitions/c1/participants/p1')));
  });
  it('server-only collections are locked', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'joinCodes/ABC123')));
  });
  it('users can read only their own profile', async () => {
    await assertSucceeds(getDoc(doc(env.authenticatedContext('u1').firestore(), 'users/u1')));
    await assertFails(getDoc(doc(env.authenticatedContext('u2').firestore(), 'users/u1')));
  });
});

describe('Venues', () => {
  it('venue profiles are public but read-only', async () => {
    await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'venues/v1')));
    await assertFails(setDoc(doc(env.authenticatedContext('owner').firestore(), 'venues/v1'), { name: 'X' }));
  });
  it('bookings (names, phones), days, payments and secrets are server-only, even for the booker and owner', async () => {
    await assertFails(getDoc(doc(env.authenticatedContext('u1').firestore(), 'venues/v1/bookings/b1')));
    await assertFails(getDoc(doc(env.authenticatedContext('owner').firestore(), 'venues/v1/bookings/b1')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'venues/v1/days/20261205')));
    await assertFails(getDoc(doc(env.authenticatedContext('owner').firestore(), 'venues/v1/payments/p1')));
    await assertFails(getDoc(doc(env.authenticatedContext('owner').firestore(), 'venueSecrets/v1')));
    await assertFails(setDoc(doc(env.authenticatedContext('owner').firestore(), 'venues/v1/bookings/b2'), { customerName: 'B' }));
  });
  it('venueLive signal is readable by anyone and writable by no client', async () => {
    await assertSucceeds(get(ref(env.unauthenticatedContext().database(), 'venueLive/v1')));
    await assertFails(set(ref(env.authenticatedContext('owner').database(), 'venueLive/v1/20261205'), 2));
  });
});

describe('Realtime Database', () => {
  const score = (by: string) => ({ homeScore: 2, awayScore: 1, updatedAt: Date.now(), updatedBy: by });
  it('anyone can read live scores', async () => {
    await assertSucceeds(get(ref(env.unauthenticatedContext().database(), 'live/c1')));
  });
  it('organizers can update a live score', async () => {
    await assertSucceeds(set(ref(env.authenticatedContext('owner').database(), 'live/c1/matches/m1'), score('owner')));
  });
  it('non-organizers and anonymous visitors cannot', async () => {
    await assertFails(set(ref(env.authenticatedContext('stranger').database(), 'live/c1/matches/m1'), score('stranger')));
    await assertFails(set(ref(env.unauthenticatedContext().database(), 'live/c1/matches/m1'), score('anon')));
  });
  it('organizers cannot create live entries the server did not open, or spoof updatedBy', async () => {
    await assertFails(set(ref(env.authenticatedContext('owner').database(), 'live/c1/matches/m2'), score('owner')));
    await assertFails(set(ref(env.authenticatedContext('owner').database(), 'live/c1/matches/m1'), score('someone-else')));
  });
  it('only the server bumps the version and ticker', async () => {
    await assertFails(set(ref(env.authenticatedContext('owner').database(), 'live/c1/version'), 1));
  });
  it('presence: you can only write your own entry', async () => {
    await assertSucceeds(set(ref(env.authenticatedContext('u1').database(), 'presence/c1/u1'), Date.now()));
    await assertFails(set(ref(env.authenticatedContext('u1').database(), 'presence/c1/u2'), Date.now()));
  });
  it('the organizer list is private', async () => {
    await assertFails(get(ref(env.authenticatedContext('owner').database(), 'competitionAdmins/c1')));
  });
});
