import { z } from 'zod';
import { MAX_TAGS, MAX_TAG_LENGTH } from './tags';

const tags = (min: number) =>
  z
    .array(
      z
        .string()
        .trim()
        .min(1, 'Tags cannot be empty')
        .max(MAX_TAG_LENGTH, `Tags can be at most ${MAX_TAG_LENGTH} characters`),
      { error: 'Tags must be a list' },
    )
    .min(min, min > 0 ? 'Add at least one expertise or interest tag' : undefined)
    .max(MAX_TAGS, `You can add at most ${MAX_TAGS} tags`);

const name = z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name is too long');
const affiliation = z
  .string()
  .trim()
  .min(2, 'Affiliation / role is required')
  .max(120, 'Affiliation must be at most 120 characters');
const bio = z.string().trim().min(10, 'Bio must be at least 10 characters').max(500, 'Bio must be at most 500 characters');

export const registerSchema = z.object({
  name,
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters'),
  affiliation,
  bio,
  tags: tags(1),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const AVATAR_COLOR = /^#[0-9a-fA-F]{6}$/;

export const updateProfileSchema = z
  .object({
    name,
    affiliation,
    bio,
    tags: tags(1),
    avatarColor: z.string().regex(AVATAR_COLOR, 'Avatar color must be a hex color like #4f46e5'),
  })
  .partial();

const stringOrList = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]).map((s) => s.trim()).filter(Boolean));

export const userListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  tag: stringOrList,
});

export const messageContent = z
  .string({ error: 'Message must be text' })
  .trim()
  .min(1, 'Message cannot be empty')
  .max(2000, 'Messages can be at most 2000 characters');

export const sendMessageSchema = z.object({ content: messageContent });
export const sendDirectSocketSchema = z.object({ to: z.string().min(1), content: messageContent });

export const pageQuery = z.object({
  before: z.string().datetime({ offset: true, message: 'Invalid cursor' }).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters`)
    .nullish()
    .transform((v) => (v ? v : null));

export const createPostSchema = z.object({
  type: z.enum(['MEETUP', 'DISCUSSION'], { error: 'Choose a post category' }),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140, 'Title must be at most 140 characters'),
  content: z
    .string()
    .trim()
    .min(1, 'Write a short description')
    .max(5000, 'Description must be at most 5000 characters'),
  eventTime: z
    .string()
    .datetime({ offset: true, message: 'Enter a valid date and time' })
    .nullish()
    .transform((v) => (v ? new Date(v) : null)),
  location: optionalText(160, 'Location'),
  maxSpots: z
    .number({ error: 'Max participants must be a number' })
    .int('Max participants must be a whole number')
    .min(2, 'Max participants must be at least 2')
    .max(1000, 'Max participants must be at most 1000')
    .nullish()
    .transform((v) => v ?? null),
  sessionTitle: optionalText(160, 'Session title'),
  tags: tags(0).default([]),
});

export const postListQuery = z.object({
  type: z.enum(['MEETUP', 'DISCUSSION']).optional(),
  q: z.string().trim().max(100).optional(),
  tag: stringOrList,
});

export const commentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty')
    .max(2000, 'Comments can be at most 2000 characters'),
});
