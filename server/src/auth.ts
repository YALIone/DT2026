import type { Request, RequestHandler, Response } from 'express';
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

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, getJwtSecret(), { expiresIn: config.jwtExpiresInSeconds });
}

/** Returns the user id the token was issued for, or null when the token is missing, invalid or expired. */
export function verifyToken(token: string | undefined | null): string | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, getJwtSecret());
    return typeof payload === 'object' && typeof payload.sub === 'string' ? payload.sub : null;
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
 * A frontend on another site (e.g. Vercel + a separately hosted API) can't rely on cookies:
 * browsers withhold SameSite=Lax cookies cross-site and Safari blocks third-party cookies.
 * Such clients send `X-Auth-Mode: bearer` and receive the token in the response body instead.
 */
export function wantsBearerToken(req: Request): boolean {
  return req.get('x-auth-mode') === 'bearer';
}

/** Reads the session token from the HTTP-only cookie, falling back to an `Authorization: Bearer` header. */
export function extractToken(req: Request): string | null {
  const fromCookie = (req.cookies as Record<string, string> | undefined)?.[config.cookieName];
  if (fromCookie) return fromCookie;
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const userId = verifyToken(extractToken(req));
  if (!userId) {
    next(new HttpError(401, 'Please sign in to continue'));
    return;
  }
  const exists = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!exists) {
    next(new HttpError(401, 'Your session is no longer valid. Please sign in again.'));
    return;
  }
  req.userId = userId;
  next();
};

/** The authenticated user's id; only valid behind `requireAuth`. */
export function currentUserId(req: Request): string {
  if (!req.userId) throw new HttpError(401, 'Please sign in to continue');
  return req.userId;
}
