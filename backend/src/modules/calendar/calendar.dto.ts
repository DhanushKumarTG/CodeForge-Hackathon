import { z } from 'zod';

const when = z.string().datetime({ offset: true });
export const eventKinds = ['meeting', 'focus', 'block'] as const;

export const createEventSchema = z.object({
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(2000).default(''),
  kind: z.enum(eventKinds).default('meeting'),
  startsAt: when,
  endsAt: when,
});

export const updateEventSchema = createEventSchema.partial();

export const rangeQuery = z.object({ from: when.optional(), to: when.optional() });
