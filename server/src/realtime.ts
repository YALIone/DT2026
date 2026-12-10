import type { Server } from 'socket.io';
import { config } from './config';
import { prisma } from './prisma';

/**
 * Realtime fan-out with two backends:
 *  - socket:  emit straight to Socket.IO rooms (long-running server)
 *  - polling: append to the RealtimeEvent table; clients fetch new rows from GET /api/realtime/poll
 *             (serverless hosting, where WebSocket connections can't be kept open)
 * Callers await these so the write completes before a serverless function returns.
 */
let io: Server | null = null;

export function setIO(server: Server): void {
  io = server;
}

export const userRoom = (userId: string) => `user:${userId}`;
export const EVERYONE = '*';

async function record(audience: string, type: string, payload: unknown): Promise<void> {
  await prisma.realtimeEvent.create({ data: { audience, type, payload: JSON.stringify(payload) } });
}

export async function emitToUser(userId: string, event: string, payload: unknown): Promise<void> {
  if (config.realtimeMode === 'polling') await record(userId, event, payload);
  else io?.to(userRoom(userId)).emit(event, payload);
}

export async function emitToAll(event: string, payload: unknown): Promise<void> {
  if (config.realtimeMode === 'polling') await record(EVERYONE, event, payload);
  else io?.emit(event, payload);
}

/** Keeps the cached display name on a user's open sockets in sync after a profile edit. */
export async function updateUserSockets(userId: string, name: string): Promise<void> {
  if (!io) return;
  const sockets = await io.in(userRoom(userId)).fetchSockets();
  for (const socket of sockets) socket.data.name = name;
}
