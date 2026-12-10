import { z } from 'zod';
import { isValidTimeZone } from '../../common/time';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM, for example 09:00');
const timezone = z.string().refine(isValidTimeZone, 'Unknown time zone');

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._@+-]{3,60}$/, '3 to 60 letters, numbers, dots, dashes, underscores or @'),
  email: z.string().trim().toLowerCase().email().max(120),
  mobile: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/, 'Start with the country code, for example +919800011111')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  department: z.string().trim().max(60).optional(),
  roleKeys: z.array(z.string().min(2).max(31)).min(1, 'Choose at least one role').max(6),
  timezone: timezone.optional(),
  workStart: hhmm.optional(),
  workEnd: hhmm.optional(),
  languages: z.array(z.string().trim().min(2).max(30)).min(1).max(8).optional(),
});
export type CreateUserDto = z.infer<typeof createUserSchema>;

export const updateUserSchema = createUserSchema
  .omit({ username: true })
  .partial()
  .extend({
    status: z.enum(['active', 'inactive']).optional(),
    availability: z.enum(['free', 'busy', 'away']).optional(),
    availabilityNote: z.string().trim().max(120).nullable().optional(),
  });
export type UpdateUserDto = z.infer<typeof updateUserSchema>;

export const availabilitySchema = z.object({
  availability: z.enum(['free', 'busy', 'away']),
  availabilityNote: z.string().trim().max(120).nullable().optional(),
});

export const listUsersQuery = z.object({
  q: z.string().trim().max(80).optional(),
  role: z.string().max(31).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});
