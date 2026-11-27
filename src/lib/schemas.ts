import { z } from 'zod';
import { FORMATS, LIMITS } from './models';

const name = z.string().trim().min(1, 'is required').max(LIMITS.nameMax);
const participantName = z.string().trim().min(1).max(LIMITS.participantNameMax);
const score = z.number().finite().min(0).max(1_000_000);

export const settingsSchema = z.object({
  points: z.object({ win: z.number().min(0).max(100), draw: z.number().min(0).max(100), loss: z.number().min(-100).max(100) }),
  tiebreakers: z.array(z.enum(['points', 'gd', 'gf', 'wins', 'h2h'])).max(5),
  legs: z.union([z.literal(1), z.literal(2)]),
  thirdPlace: z.boolean(),
  grandFinalReset: z.boolean(),
  sort: z.enum(['highest', 'lowest']),
  aggregate: z.enum(['best', 'total']),
  reporting: z.enum(['organizer', 'players']),
  entryFee: z.object({ amount: z.number().min(0).max(1_000_000), currency: z.literal('ZMW'), payTo: z.string().trim().max(80) }).nullable(),
  scoreLabel: z.string().trim().min(1).max(20),
}).partial();

export const createCompetitionSchema = z.object({
  name,
  description: z.string().trim().max(500).optional().default(''),
  format: z.enum(FORMATS),
  templateId: z.string().max(40).nullable().optional(),
  visibility: z.enum(['public', 'unlisted']).default('public'),
  registration: z.enum(['closed', 'open', 'approval']).default('closed'),
  participants: z.array(participantName).max(LIMITS.maxParticipants).default([]),
  settings: settingsSchema.optional(),
});
export type CreateCompetitionInput = z.input<typeof createCompetitionSchema>;

export const updateCompetitionSchema = z.object({
  name: name.optional(),
  description: z.string().trim().max(500).optional(),
  visibility: z.enum(['public', 'unlisted']).optional(),
  registration: z.enum(['closed', 'open', 'approval']).optional(),
  settings: settingsSchema.optional(),
});

export const addParticipantsSchema = z.object({ names: z.array(participantName).min(1).max(LIMITS.maxParticipants) });
export const updateParticipantSchema = z.object({ name: participantName.optional(), paid: z.boolean().optional() });
export const seedOrderSchema = z.object({ order: z.array(z.string().min(1)).max(LIMITS.maxParticipants) });

export const resultSchema = z.object({
  homeScore: score,
  awayScore: score,
  winnerId: z.string().nullable().optional(),
});
export const disputeSchema = z.object({ note: z.string().trim().max(280).default('') });
export const scheduleSchema = z.object({
  scheduledAt: z.number().int().positive().nullable(),
  venue: z.string().trim().max(80).nullable(),
});
export const scoreEntrySchema = z.object({
  participantId: z.string().min(1),
  value: z.number().finite().min(-1_000_000).max(1_000_000),
  note: z.string().trim().max(120).default(''),
});
export const joinSchema = z.object({ name: participantName });
export const claimSchema = z.object({ token: z.string().min(10).max(200) });
export const followSchema = z.object({ competitionId: z.string().min(1), follow: z.boolean() });
export const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(40).optional(),
  firstName: z.string().trim().max(40).optional(),
  lastName: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(20).optional(),
  city: z.string().trim().max(40).optional(),
  country: z.string().trim().max(40).optional(),
});
export const syncSchema = z.object({ anonToken: z.string().max(4096).optional() });
export const eventSchema = z.object({
  name: z.string().regex(/^[a-z_]{2,40}$/),
  props: z.record(z.union([z.string().max(100), z.number(), z.boolean()])).optional(),
});
