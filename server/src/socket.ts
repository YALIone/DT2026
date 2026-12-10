import { parse as parseCookie } from 'cookie';
import type { Server, Socket } from 'socket.io';
import { ZodError } from 'zod';
import { verifyToken } from './auth';
import { config } from './config';
import { describeZodError, HttpError } from './errors';
import { prisma } from './prisma';
import { userRoom } from './realtime';
import { createDirectMessage, createGeneralMessage, getUnreadCount, markConversationRead } from './services/messages';
import { sendDirectSocketSchema, sendMessageSchema } from './validation';

type Ack = (response: { ok: true; message: unknown } | { ok: false; error: string }) => void;

/** Number of open sockets per user, so a user with two tabs stays online until both close. */
const connections = new Map<string, number>();

function onlineUserIds(): string[] {
  return [...connections.keys()];
}

function errorMessage(err: unknown): string {
  if (err instanceof ZodError) return describeZodError(err);
  if (err instanceof HttpError) return err.message;
  console.error('[socket]', err);
  return 'Something went wrong. Please try again.';
}

/** Allows at most `limit` events per `windowMs` for one socket. */
function createLimiter(limit: number, windowMs: number) {
  const timestamps: number[] = [];
  return () => {
    const now = Date.now();
    while (timestamps.length && now - timestamps[0] > windowMs) timestamps.shift();
    if (timestamps.length >= limit) return false;
    timestamps.push(now);
    return true;
  };
}

export function setupSocket(io: Server): void {
  // Every socket must carry a valid session: the HTTP-only cookie, or a token in the handshake auth.
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookie(socket.handshake.headers.cookie ?? '');
      const authToken = (socket.handshake.auth as { token?: unknown } | undefined)?.token;
      const token = cookies[config.cookieName] ?? (typeof authToken === 'string' ? authToken : undefined);
      const userId = verifyToken(token);
      if (!userId) return next(new Error('unauthorized'));
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
      if (!user) return next(new Error('unauthorized'));
      socket.data.userId = user.id;
      socket.data.name = user.name;
      next();
    } catch (err) {
      console.error('[socket] auth failed', err);
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId: string = socket.data.userId;
    const canSend = createLimiter(12, 10_000);
    socket.join(userRoom(userId));

    connections.set(userId, (connections.get(userId) ?? 0) + 1);
    io.emit('presence:update', { onlineUserIds: onlineUserIds() });
    void getUnreadCount(userId).then((count) => socket.emit('dm:unread', { count }));

    socket.on('presence:get', (ack?: (ids: string[]) => void) => {
      if (typeof ack === 'function') ack(onlineUserIds());
    });

    socket.on('general:send', async (payload: unknown, ack?: Ack) => {
      const reply: Ack = typeof ack === 'function' ? ack : () => undefined;
      if (!canSend()) return reply({ ok: false, error: 'You are sending messages too quickly. Slow down a little.' });
      try {
        const { content } = sendMessageSchema.parse(payload);
        reply({ ok: true, message: await createGeneralMessage(userId, content) });
      } catch (err) {
        reply({ ok: false, error: errorMessage(err) });
      }
    });

    socket.on('general:typing', (isTyping: unknown) => {
      socket.broadcast.emit('general:typing', { userId, name: socket.data.name, isTyping: isTyping === true });
    });

    socket.on('dm:send', async (payload: unknown, ack?: Ack) => {
      const reply: Ack = typeof ack === 'function' ? ack : () => undefined;
      if (!canSend()) return reply({ ok: false, error: 'You are sending messages too quickly. Slow down a little.' });
      try {
        const { to, content } = sendDirectSocketSchema.parse(payload);
        reply({ ok: true, message: await createDirectMessage(userId, to, content) });
      } catch (err) {
        reply({ ok: false, error: errorMessage(err) });
      }
    });

    socket.on('dm:typing', (payload: unknown) => {
      const { to, isTyping } = (payload ?? {}) as { to?: unknown; isTyping?: unknown };
      if (typeof to !== 'string' || to === userId) return;
      io.to(userRoom(to)).emit('dm:typing', { from: userId, isTyping: isTyping === true });
    });

    socket.on('dm:read', async (payload: unknown) => {
      const { partnerId } = (payload ?? {}) as { partnerId?: unknown };
      if (typeof partnerId !== 'string') return;
      try {
        await markConversationRead(userId, partnerId);
      } catch (err) {
        errorMessage(err);
      }
    });

    socket.on('disconnect', () => {
      const remaining = (connections.get(userId) ?? 1) - 1;
      if (remaining <= 0) connections.delete(userId);
      else connections.set(userId, remaining);
      socket.broadcast.emit('general:typing', { userId, name: socket.data.name, isTyping: false });
      io.emit('presence:update', { onlineUserIds: onlineUserIds() });
    });
  });
}
