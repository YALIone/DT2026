// Vercel Serverless Function. vercel.json rewrites every /api/* request here; Express does the routing
// (req.url keeps the original /api/... path).
import handler from '../server/src/serverless';

export default handler;
