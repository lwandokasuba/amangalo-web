import 'server-only';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from './firebaseAdmin';
import { unauthorized } from './http';

export interface Caller {
  uid: string;
  isAnonymous: boolean;
  name: string;
  email: string | null;
}

function toCaller(token: DecodedIdToken): Caller {
  const isAnonymous = token.firebase?.sign_in_provider === 'anonymous';
  return {
    uid: token.uid,
    isAnonymous,
    name: (token.name as string | undefined) ?? (token.email ? token.email.split('@')[0] : isAnonymous ? 'Guest' : 'Organizer'),
    email: token.email ?? null,
  };
}

export async function verifyToken(raw: string): Promise<Caller> {
  try {
    return toCaller(await adminAuth.verifyIdToken(raw));
  } catch {
    throw unauthorized('Your session has expired. Please try again.');
  }
}

export async function optionalCaller(req: Request): Promise<Caller | null> {
  const header = req.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return null;
  return verifyToken(header.slice(7));
}

export async function requireCaller(req: Request, opts: { allowAnonymous?: boolean } = {}): Promise<Caller> {
  const caller = await optionalCaller(req);
  if (!caller) throw unauthorized();
  if (caller.isAnonymous && opts.allowAnonymous === false) {
    throw unauthorized('Add an email or Google account first.');
  }
  return caller;
}
