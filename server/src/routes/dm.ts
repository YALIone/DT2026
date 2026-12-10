import { Router } from 'express';
import { currentUserId } from '../auth';
import { HttpError } from '../errors';
import { prisma } from '../prisma';
import { publicUserSelect, toDirectMessage, toPublicUser, type DirectMessageDTO } from '../serializers';
import { createDirectMessage, getUnreadCount, markConversationRead } from '../services/messages';
import { pageQuery, sendMessageSchema } from '../validation';

const router = Router();

/** Conversations of the current user, most recent first, with last message preview and unread count. */
router.get('/conversations', async (req, res) => {
  const me = currentUserId(req);
  const messages = await prisma.directMessage.findMany({
    where: { OR: [{ senderId: me }, { receiverId: me }] },
    orderBy: { createdAt: 'desc' },
  });

  const latestByPartner = new Map<string, DirectMessageDTO>();
  for (const message of messages) {
    const partnerId = message.senderId === me ? message.receiverId : message.senderId;
    if (!latestByPartner.has(partnerId)) latestByPartner.set(partnerId, toDirectMessage(message));
  }

  const unread = await prisma.directMessage.groupBy({
    by: ['senderId'],
    where: { receiverId: me, isRead: false },
    _count: { _all: true },
  });
  const unreadByPartner = new Map(unread.map((row) => [row.senderId, row._count._all]));

  const partners = await prisma.user.findMany({
    where: { id: { in: [...latestByPartner.keys()] } },
    select: publicUserSelect,
  });
  const partnerById = new Map(partners.map((p) => [p.id, toPublicUser(p)]));

  const conversations = [...latestByPartner.entries()]
    .filter(([partnerId]) => partnerById.has(partnerId))
    .map(([partnerId, lastMessage]) => ({
      user: partnerById.get(partnerId)!,
      lastMessage,
      unreadCount: unreadByPartner.get(partnerId) ?? 0,
    }));

  res.json({ conversations });
});

router.get('/unread-count', async (req, res) => {
  res.json({ count: await getUnreadCount(currentUserId(req)) });
});

/** Message history with one attendee, oldest first. Use `before` (ISO date of the oldest loaded message) to page back. */
router.get('/with/:userId', async (req, res) => {
  const me = currentUserId(req);
  const partnerId = req.params.userId;
  if (partnerId === me) throw new HttpError(400, 'You cannot message yourself');
  const partner = await prisma.user.findUnique({ where: { id: partnerId }, select: publicUserSelect });
  if (!partner) throw new HttpError(404, 'Attendee not found');

  const { before, limit } = pageQuery.parse(req.query);
  const rows = await prisma.directMessage.findMany({
    where: {
      OR: [
        { senderId: me, receiverId: partnerId },
        { senderId: partnerId, receiverId: me },
      ],
      ...(before ? { createdAt: { lt: new Date(before) } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
  });
  const hasMore = rows.length > limit;
  const messages = rows.slice(0, limit).reverse().map(toDirectMessage);
  res.json({ user: toPublicUser(partner), messages, hasMore });
});

router.post('/with/:userId', async (req, res) => {
  const { content } = sendMessageSchema.parse(req.body);
  const message = await createDirectMessage(currentUserId(req), req.params.userId, content);
  res.status(201).json({ message });
});

router.post('/with/:userId/read', async (req, res) => {
  const updated = await markConversationRead(currentUserId(req), req.params.userId);
  res.json({ updated });
});

export default router;
