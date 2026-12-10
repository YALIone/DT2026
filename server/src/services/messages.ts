import { HttpError } from '../errors';
import { prisma } from '../prisma';
import { emitToAll, emitToUser } from '../realtime';
import { generalMessageInclude, toDirectMessage, toGeneralMessage } from '../serializers';

export async function createGeneralMessage(senderId: string, content: string) {
  const message = await prisma.generalMessage.create({
    data: { senderId, content },
    include: generalMessageInclude,
  });
  const dto = toGeneralMessage(message);
  await emitToAll('general:message', dto);
  return dto;
}

export async function getUnreadCount(userId: string): Promise<number> {
  return prisma.directMessage.count({ where: { receiverId: userId, isRead: false } });
}

export async function pushUnreadCount(userId: string): Promise<void> {
  await emitToUser(userId, 'dm:unread', { count: await getUnreadCount(userId) });
}

export async function createDirectMessage(senderId: string, receiverId: string, content: string) {
  if (senderId === receiverId) throw new HttpError(400, 'You cannot send a message to yourself');
  const receiver = await prisma.user.findUnique({ where: { id: receiverId }, select: { id: true } });
  if (!receiver) throw new HttpError(404, 'That attendee no longer exists');

  const message = await prisma.directMessage.create({ data: { senderId, receiverId, content } });
  const dto = toDirectMessage(message);
  await emitToUser(receiverId, 'dm:message', dto);
  await emitToUser(senderId, 'dm:message', dto);
  await pushUnreadCount(receiverId);
  return dto;
}

/** Marks everything `partnerId` sent to `userId` as read and notifies both sides. */
export async function markConversationRead(userId: string, partnerId: string): Promise<number> {
  const result = await prisma.directMessage.updateMany({
    where: { senderId: partnerId, receiverId: userId, isRead: false },
    data: { isRead: true },
  });
  if (result.count > 0) {
    await emitToUser(partnerId, 'dm:read', { readerId: userId });
    await pushUnreadCount(userId);
  }
  return result.count;
}
