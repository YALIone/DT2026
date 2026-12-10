import type {
  Comment,
  Conversation,
  DirectMessage,
  GeneralMessage,
  Post,
  PostType,
  PublicUser,
  SelfUser,
  TagCount,
} from './types';
import { API_URL, USE_BEARER_TOKEN, tokenStore } from './config';

export type FieldErrors = Partial<Record<string, string[]>>;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fieldErrors: FieldErrors = {},
  ) {
    super(message);
  }
}

let unauthorizedHandler: (() => void) | null = null;

/** Called when an authenticated request comes back 401 (expired or revoked session). */
export function onUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (USE_BEARER_TOKEN) {
      headers['X-Auth-Mode'] = 'bearer';
      const token = tokenStore.get();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    response = await fetch(`${API_URL}/api${path}`, {
      method,
      credentials: 'include',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and that the backend is running.');
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const payload = (data ?? {}) as { error?: string; fieldErrors?: FieldErrors };
    if (response.status === 401 && path !== '/auth/login' && path !== '/auth/register') {
      tokenStore.clear();
      if (!path.startsWith('/auth/')) unauthorizedHandler?.();
    }
    throw new ApiError(response.status, payload.error ?? `Request failed (${response.status})`, payload.fieldErrors);
  }
  return data as T;
}

function query(params: Record<string, string | string[] | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue;
    for (const item of Array.isArray(value) ? value : [value]) search.append(key, item);
  }
  const s = search.toString();
  return s ? `?${s}` : '';
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  affiliation: string;
  bio: string;
  tags: string[];
}

export interface ProfileInput {
  name?: string;
  affiliation?: string;
  bio?: string;
  tags?: string[];
  avatarColor?: string;
}

export interface CreatePostInput {
  type: PostType;
  title: string;
  content: string;
  eventTime?: string | null;
  location?: string | null;
  maxSpots?: number | null;
  sessionTitle?: string | null;
  tags: string[];
}

export const api = {
  health: () => request<{ ok: true; realtime: 'socket' | 'polling' }>('GET', '/health'),

  // Realtime over HTTP (serverless hosting)
  realtimePoll: (after?: number) =>
    request<{
      cursor: number;
      events: Array<{ type: string; payload: unknown }>;
      onlineUserIds: string[];
      unreadCount: number;
    }>('GET', `/realtime/poll${query({ after: after === undefined ? undefined : String(after) })}`),
  sendTyping: (input: { scope: 'general'; isTyping: boolean } | { scope: 'dm'; to: string; isTyping: boolean }) =>
    request<{ ok: true }>('POST', '/realtime/typing', input),
  sendGeneral: (content: string) => request<{ message: GeneralMessage }>('POST', '/general', { content }),
  sendDirect: (userId: string, content: string) =>
    request<{ message: DirectMessage }>('POST', `/dm/with/${encodeURIComponent(userId)}`, { content }),

  // Auth
  me: () => request<{ user: SelfUser }>('GET', '/auth/me'),
  login: async (email: string, password: string) => {
    const result = await request<{ user: SelfUser; token?: string }>('POST', '/auth/login', { email, password });
    tokenStore.set(result.token);
    return result;
  },
  register: async (input: RegisterInput) => {
    const result = await request<{ user: SelfUser; token?: string }>('POST', '/auth/register', input);
    tokenStore.set(result.token);
    return result;
  },
  logout: async () => {
    try {
      return await request<{ ok: true }>('POST', '/auth/logout');
    } finally {
      tokenStore.clear();
    }
  },

  // Attendees
  listUsers: (params: { q?: string; tag?: string[] } = {}) =>
    request<{ users: PublicUser[] }>('GET', `/users${query(params)}`),
  getUser: (id: string) => request<{ user: PublicUser }>('GET', `/users/${encodeURIComponent(id)}`),
  popularTags: () => request<{ tags: TagCount[] }>('GET', '/users/tags'),
  updateProfile: (input: ProfileInput) => request<{ user: SelfUser }>('PATCH', '/users/me', input),

  // Direct messages
  conversations: () => request<{ conversations: Conversation[] }>('GET', '/dm/conversations'),
  directMessages: (userId: string, before?: string) =>
    request<{ user: PublicUser; messages: DirectMessage[]; hasMore: boolean }>(
      'GET',
      `/dm/with/${encodeURIComponent(userId)}${query({ before })}`,
    ),
  markRead: (userId: string) => request<{ updated: number }>('POST', `/dm/with/${encodeURIComponent(userId)}/read`),

  // General chat
  generalMessages: (before?: string) =>
    request<{ messages: GeneralMessage[]; hasMore: boolean }>('GET', `/general${query({ before })}`),

  // Community posts
  listPosts: (params: { type?: PostType; q?: string; tag?: string[] } = {}) =>
    request<{ posts: Post[] }>('GET', `/posts${query(params)}`),
  createPost: (input: CreatePostInput) => request<{ post: Post }>('POST', '/posts', input),
  deletePost: (id: string) => request<{ ok: true }>('DELETE', `/posts/${encodeURIComponent(id)}`),
  toggleRsvp: (id: string) => request<{ post: Post; joined: boolean }>('POST', `/posts/${encodeURIComponent(id)}/rsvp`),
  comments: (postId: string) => request<{ comments: Comment[] }>('GET', `/posts/${encodeURIComponent(postId)}/comments`),
  addComment: (postId: string, content: string) =>
    request<{ comment: Comment; commentCount: number }>('POST', `/posts/${encodeURIComponent(postId)}/comments`, {
      content,
    }),
  deleteComment: (postId: string, commentId: string) =>
    request<{ ok: true; commentCount: number }>(
      'DELETE',
      `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    ),
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong';
}
