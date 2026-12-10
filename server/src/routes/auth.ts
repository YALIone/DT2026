import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { clearAuthCookie, currentUserId, requireAuth, setAuthCookie, signToken } from '../auth';
import { HttpError } from '../errors';
import { prisma } from '../prisma';
import { selfUserSelect, toSelfUser } from '../serializers';
import { serializeTags } from '../tags';
import { loginSchema, registerSchema } from '../validation';

const router = Router();

const AVATAR_COLORS = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#dc2626', '#db2777', '#7c3aed', '#2563eb'];
const BCRYPT_ROUNDS = 12;
// Compared against when the email is unknown, so both failure paths take similar time.
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-password', BCRYPT_ROUNDS);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
});

router.post('/register', authLimiter, async (req, res) => {
  const input = registerSchema.parse(req.body);
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) {
    res.status(409).json({
      error: 'An account with this email already exists',
      fieldErrors: { email: ['An account with this email already exists'] },
    });
    return;
  }

  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
      affiliation: input.affiliation,
      bio: input.bio,
      tags: serializeTags(input.tags),
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    },
    select: selfUserSelect,
  });

  // The client keeps the token and sends it as a Bearer header; the cookie is a same-origin fallback.
  const token = signToken(user);
  setAuthCookie(res, token);
  res.status(201).json({ user: toSelfUser(user), token });
});

router.post('/login', authLimiter, async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const valid = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) throw new HttpError(401, 'Invalid email or password');

  const token = signToken(user);
  setAuthCookie(res, token);
  const profile = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: selfUserSelect });
  res.json({ user: toSelfUser(profile), token });
});

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: currentUserId(req) }, select: selfUserSelect });
  res.json({ user: toSelfUser(user) });
});

export default router;
