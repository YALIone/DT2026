import type { Request, RequestHandler, Response } from 'express';
import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from './config';
import { HttpError } from './errors';
import { prisma } from './prisma';
import { getJwtSecret } from './secrets';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

/** Claims in a session token. Name/email/affiliation let an ephemeral database re-create the user. */
export interface TokenClaims {
  sub: string;
  email?: string;
  name?: string;
  affiliation?: string;
}

export function signToken(user: { id: string; email: string; name: string; affiliation: string }): string {
  return jwt.sign({ email: user.email, name: user.name, affiliation: user.affiliation }, getJwtSecret(), {
    subject: user.id,
    expiresIn: config.jwtExpiresInSeconds,
  });
}

/** Returns the token's claims, or null when the token is missing, invalid or expired. */
export function verifyToken(token: string | undefined | null): TokenClaims | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, getJwtSecret());
    if (typeof payload !== 'object' || typeof payload.sub !== 'string') return null;
    const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
    return { sub: payload.sub, email: str(payload.email), name: str(payload.name), affiliation: str(payload.affiliation) };
  } catch {
    return null;
  }
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: config.jwtExpiresInSeconds * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(config.cookieName, { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, path: '/' });
}

/**
 * Finds the first valid session token. The `Authorization: Bearer` header (what the client sends)
 * wins over the cookie, so a stale cookie left by an older deployment or secret can't shadow it.
 */
export function authenticate(req: Request): TokenClaims | null {
  const header = req.headers.authorization;
  const bearer = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  const cookie = (req.cookies as Record<string, string> | undefined)?.[config.cookieName];
  return verifyToken(bearer) ?? verifyToken(cookie);
}

/**
 * Maps verified claims to a user row: by id, then by email (same account seeded or re-registered
 * under another id). On Vercel's per-instance /tmp database, a user registered on another instance
 * is re-created here from the signed claims instead of being rejected. On a persistent database a
 * missing user really is gone (deleted), so it stays a 401.
 */
export async function resolveUser(claims: TokenClaims): Promise<{ id: string; name: string } | null> {
  const select = { id: true, name: true } as const;
  const byId = await prisma.user.findUnique({ where: { id: claims.sub }, select });
  if (byId) return byId;
  if (claims.email) {
    const byEmail = await prisma.user.findUnique({ where: { email: claims.email }, select });
    if (byEmail) return byEmail;
  }
  if (!config.ephemeralDatabase || !claims.email || !claims.name) return null;
  try {
    return await prisma.user.create({
      data: {
        id: claims.sub,
        email: claims.email,
        name: claims.name,
        affiliation: claims.affiliation ?? '',
        // Not a usable password: this copy exists only to serve the signed-in session.
        passwordHash: await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 4),
      },
      select,
    });
  } catch (err) {
    // A parallel request on this instance re-created the user first.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return prisma.user.findFirst({ where: { OR: [{ id: claims.sub }, { email: claims.email }] }, select });
    }
    throw err;
  }
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const claims = authenticate(req);
  if (!claims) {
    next(new HttpError(401, 'Your session is missing or has expired. Please sign in again.'));
    return;
  }
  const user = await resolveUser(claims);
  if (!user) {
    next(new HttpError(401, 'Your account no longer exists. Please sign in again.'));
    return;
  }
  req.userId = user.id;
  next();
};

/** The authenticated user's id; only valid behind `requireAuth`. */
export function currentUserId(req: Request): string {
  if (!req.userId) throw new HttpError(401, 'Please sign in to continue');
  return req.userId;
}
