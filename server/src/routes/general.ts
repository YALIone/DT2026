import { Router } from 'express';
import { currentUserId } from '../auth';
import { prisma } from '../prisma';
import { generalMessageInclude, toGeneralMessage } from '../serializers';
import { createGeneralMessage } from '../services/messages';
import { pageQuery, sendMessageSchema } from '../validation';

const router = Router();

/** Recent general chat history, oldest first. Use `before` to load earlier messages. */
router.get('/', async (req, res) => {
  const { before, limit } = pageQuery.parse(req.query);
  const rows = await prisma.generalMessage.findMany({
    where: before ? { createdAt: { lt: new Date(before) } } : {},
    include: generalMessageInclude,
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
  });
  const hasMore = rows.length > limit;
  res.json({ messages: rows.slice(0, limit).reverse().map(toGeneralMessage), hasMore });
});

router.post('/', async (req, res) => {
  const { content } = sendMessageSchema.parse(req.body);
  const message = await createGeneralMessage(currentUserId(req), content);
  res.status(201).json({ message });
});

export default router;
