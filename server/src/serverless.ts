// Serverless entry (Vercel): the same Express app, without listen() or Socket.IO.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app';
import { ensureReady } from './bootstrap';

const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    // Cold start: create the schema, resolve the JWT secret and seed demo data if the database is empty.
    await ensureReady();
  } catch (err) {
    console.error('[serverless] Database initialisation failed', err);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'The server is starting up or the database is unreachable. Please retry.' }));
    return;
  }
  // Resolve only once the response is done, so the platform doesn't freeze the instance mid-request.
  await new Promise<void>((resolve) => {
    res.once('finish', resolve);
    res.once('close', resolve);
    app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
  });
}
