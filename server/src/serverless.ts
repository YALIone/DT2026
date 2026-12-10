// Serverless entry (Vercel): the same Express app, without listen() or Socket.IO.
// Database initialisation runs inside the app (dbReadyMiddleware) on the first request of an instance.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app';

const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // Resolve only once the response is done, so the platform doesn't freeze the instance mid-request.
  await new Promise<void>((resolve) => {
    res.once('finish', resolve);
    res.once('close', resolve);
    app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
  });
}
