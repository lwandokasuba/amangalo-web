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
