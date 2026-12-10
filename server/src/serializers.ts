import type { Prisma } from '@prisma/client';
import { parseTags } from './tags';

/** Fields of a user that are safe to show to other attendees (never the password hash or email). */
export const publicUserSelect = {
  id: true,
  name: true,
  affiliation: true,
  bio: true,
  tags: true,
  avatarColor: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export const selfUserSelect = { ...publicUserSelect, email: true } satisfies Prisma.UserSelect;

type PublicUserRow = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;
type SelfUserRow = Prisma.UserGetPayload<{ select: typeof selfUserSelect }>;

export function toPublicUser(user: PublicUserRow) {
  return {
    id: user.id,
    name: user.name,
    affiliation: user.affiliation,
    bio: user.bio,
    tags: parseTags(user.tags),
    avatarColor: user.avatarColor,
    createdAt: user.createdAt.toISOString(),
  };
}
export type PublicUserDTO = ReturnType<typeof toPublicUser>;

export function toSelfUser(user: SelfUserRow) {
  return { ...toPublicUser(user), email: user.email };
}

export function toDirectMessage(message: {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  isRead: boolean;
  createdAt: Date;
}) {
  return {
    id: message.id,
    senderId: message.senderId,
    receiverId: message.receiverId,
    content: message.content,
    isRead: message.isRead,
    createdAt: message.createdAt.toISOString(),
  };
}
export type DirectMessageDTO = ReturnType<typeof toDirectMessage>;

export const generalMessageInclude = { sender: { select: publicUserSelect } } satisfies Prisma.GeneralMessageInclude;

export function toGeneralMessage(message: Prisma.GeneralMessageGetPayload<{ include: typeof generalMessageInclude }>) {
  return {
    id: message.id,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
    sender: toPublicUser(message.sender),
  };
}

export const postInclude = {
  author: { select: publicUserSelect },
  participants: {
    orderBy: { createdAt: 'asc' },
    include: { user: { select: publicUserSelect } },
  },
  _count: { select: { comments: true } },
} satisfies Prisma.PostInclude;

export function toPost(post: Prisma.PostGetPayload<{ include: typeof postInclude }>) {
  return {
    id: post.id,
    type: post.type as 'MEETUP' | 'DISCUSSION',
    title: post.title,
    content: post.content,
    eventTime: post.eventTime ? post.eventTime.toISOString() : null,
    location: post.location,
    maxSpots: post.maxSpots,
    sessionTitle: post.sessionTitle,
    tags: parseTags(post.tags),
    createdAt: post.createdAt.toISOString(),
    author: toPublicUser(post.author),
    participants: post.participants.map((p) => ({ ...toPublicUser(p.user), joinedAt: p.createdAt.toISOString() })),
    commentCount: post._count.comments,
  };
}
export type PostDTO = ReturnType<typeof toPost>;

export const commentInclude = { author: { select: publicUserSelect } } satisfies Prisma.CommentInclude;

export function toComment(comment: Prisma.CommentGetPayload<{ include: typeof commentInclude }>) {
  return {
    id: comment.id,
    postId: comment.postId,
    content: comment.content,
    createdAt: comment.createdAt.toISOString(),
    author: toPublicUser(comment.author),
  };
}
