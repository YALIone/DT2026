import { Router } from 'express';
import { currentUserId } from '../auth';
import { HttpError } from '../errors';
import { prisma } from '../prisma';
import { emitToAll, updateUserSockets } from '../realtime';
import { publicUserSelect, selfUserSelect, toPublicUser, toSelfUser } from '../serializers';
import { hasAnyTag, matchesQuery, parseTags, serializeTags } from '../tags';
import { updateProfileSchema, userListQuery } from '../validation';

const router = Router();

/** Attendee directory: search by name/affiliation/bio/tags, filter by tags (matches any of the given tags). */
router.get('/', async (req, res) => {
  const me = currentUserId(req);
  const { q, tag } = userListQuery.parse(req.query);
  const rows = await prisma.user.findMany({
    where: { id: { not: me } },
    select: publicUserSelect,
    orderBy: { name: 'asc' },
  });
  const users = rows
    .map(toPublicUser)
    .filter((u) => hasAnyTag(u.tags, tag))
    .filter((u) => matchesQuery(q, [u.name, u.affiliation, u.bio, ...u.tags]));
  res.json({ users });
});

/** Every tag in use across attendee profiles, most common first. */
router.get('/tags', async (_req, res) => {
  const rows = await prisma.user.findMany({ select: { tags: true } });
  const counts = new Map<string, { tag: string; count: number }>();
  for (const row of rows) {
    for (const tag of parseTags(row.tags)) {
      const key = tag.toLowerCase();
      const entry = counts.get(key) ?? { tag, count: 0 };
      entry.count += 1;
      counts.set(key, entry);
    }
  }
  const tags = [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  res.json({ tags });
});

router.patch('/me', async (req, res) => {
  const me = currentUserId(req);
  const input = updateProfileSchema.parse(req.body);
  const user = await prisma.user.update({
    where: { id: me },
    data: {
      name: input.name,
      affiliation: input.affiliation,
      bio: input.bio,
      avatarColor: input.avatarColor,
      tags: input.tags ? serializeTags(input.tags) : undefined,
    },
    select: selfUserSelect,
  });
  await updateUserSockets(me, user.name);
  await emitToAll('user:updated', toPublicUser(user));
  res.json({ user: toSelfUser(user) });
});

router.get('/:id', async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id }, select: publicUserSelect });
  if (!user) throw new HttpError(404, 'Attendee not found');
  res.json({ user: toPublicUser(user) });
});

export default router;
