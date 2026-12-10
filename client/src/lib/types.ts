export interface PublicUser {
  id: string;
  name: string;
  affiliation: string;
  bio: string;
  tags: string[];
  avatarColor: string;
  createdAt: string;
}

export interface SelfUser extends PublicUser {
  email: string;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  isRead: boolean;
  createdAt: string;
}

export interface Conversation {
  user: PublicUser;
  lastMessage: DirectMessage;
  unreadCount: number;
}

export interface GeneralMessage {
  id: string;
  content: string;
  createdAt: string;
  sender: PublicUser;
}

export type PostType = 'MEETUP' | 'DISCUSSION';

export interface Participant extends PublicUser {
  joinedAt: string;
}

export interface Post {
  id: string;
  type: PostType;
  title: string;
  content: string;
  eventTime: string | null;
  location: string | null;
  maxSpots: number | null;
  sessionTitle: string | null;
  tags: string[];
  createdAt: string;
  author: PublicUser;
  participants: Participant[];
  commentCount: number;
}

export interface Comment {
  id: string;
  postId: string;
  content: string;
  createdAt: string;
  author: PublicUser;
}

export interface TagCount {
  tag: string;
  count: number;
}

export type SocketAck<T> = { ok: true; message: T } | { ok: false; error: string };
