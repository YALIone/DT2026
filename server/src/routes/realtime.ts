import { Router } from 'express';
import { z } from 'zod';
import { currentUserId } from '../auth';
import { prisma } from '../prisma';
import { emitToAll, emitToUser, EVERYONE } from '../realtime';
import { getDatabaseId } from '../secrets';
import { getUnreadCount } from '../services/messages';

/**
 * HTTP polling transport for realtime updates. Clients call /poll every few seconds with the id of the
 * last event they saw and receive newer events addressed to everyone or to them, plus presence and
 * their unread count. Each poll also marks the caller as online.
 */
const router = Router();

const ONLINE_WINDOW_MS = 45_000;
const SEEN_WRITE_INTERVAL_MS = 15_000;
const EVENT_TTL_MS = 10 * 60_000;
const MAX_EVENTS = 200;

const pollQuery = z.object({ after: z.string().max(64).optional() });

/**
 * Cursors are "<database id>:<last event id>". Event ids only mean something in the database that
 * issued them: on Vercel without Turso, consecutive polls can reach instances with different /tmp
 * databases. A cursor from another database is treated as a fresh start (no backlog, no replays).
 */
function parseCursor(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const [db, id] = raw.split(':');
  const n = Number(id);
  return db === getDatabaseId() && Number.isInteger(n) && n >= 0 ? n : undefined;
}

router.get('/poll', async (req, res) => {
  const me = currentUserId(req);
  const after = parseCursor(pollQuery.parse(req.query).after);
  const now = Date.now();

  // Presence heartbeat, written at most every 15 s per user.
  await prisma.user.updateMany({
    where: { id: me, OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: new Date(now - SEEN_WRITE_INTERVAL_MS) } }] },
    data: { lastSeenAt: new Date(now) },
  });

  const [events, online, unreadCount, latest] = await Promise.all([
    after === undefined
      ? Promise.resolve([])
      : prisma.realtimeEvent.findMany({
          where: { id: { gt: after }, audience: { in: [EVERYONE, me] } },
          orderBy: { id: 'asc' },
          take: MAX_EVENTS,
        }),
    prisma.user.findMany({
      where: { lastSeenAt: { gte: new Date(now - ONLINE_WINDOW_MS) } },
      select: { id: true },
    }),
    getUnreadCount(me),
    prisma.realtimeEvent.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }),
  ]);

  // Occasionally prune old events so the table stays small.
  if (Math.random() < 0.02) {
    await prisma.realtimeEvent.deleteMany({ where: { createdAt: { lt: new Date(now - EVENT_TTL_MS) } } });
  }

  const last = events.length ? events[events.length - 1].id : Math.max(after ?? 0, latest?.id ?? 0);
  res.json({
    cursor: `${getDatabaseId()}:${last}`,
    events: events.map((e) => ({ type: e.type, payload: JSON.parse(e.payload) as unknown })),
    onlineUserIds: online.map((u) => u.id),
    unreadCount,
  });
});

const typingSchema = z.discriminatedUnion('scope', [
  z.object({ scope: z.literal('general'), isTyping: z.boolean() }),
  z.object({ scope: z.literal('dm'), to: z.string().min(1), isTyping: z.boolean() }),
]);

router.post('/typing', async (req, res) => {
  const me = currentUserId(req);
  const input = typingSchema.parse(req.body);
  if (input.scope === 'general') {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: me }, select: { name: true } });
    await emitToAll('general:typing', { userId: me, name: user.name, isTyping: input.isTyping });
  } else if (input.to !== me) {
    await emitToUser(input.to, 'dm:typing', { from: me, isTyping: input.isTyping });
  }
  res.json({ ok: true });
});

export default router;
