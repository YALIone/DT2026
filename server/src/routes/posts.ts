import { Router } from 'express';
import { currentUserId } from '../auth';
import { HttpError } from '../errors';
import { prisma } from '../prisma';
import { emitToAll } from '../realtime';
import { commentInclude, postInclude, toComment, toPost } from '../serializers';
import { hasAnyTag, matchesQuery, serializeTags } from '../tags';
import { commentSchema, createPostSchema, postListQuery } from '../validation';

const router = Router();

async function loadPost(id: string) {
  const post = await prisma.post.findUnique({ where: { id }, include: postInclude });
  if (!post) throw new HttpError(404, 'Post not found');
  return toPost(post);
}

/** Community feed, newest first. Filter by `type`, `tag` (any of) and keyword `q`. */
router.get('/', async (req, res) => {
  const { type, q, tag } = postListQuery.parse(req.query);
  const rows = await prisma.post.findMany({
    where: type ? { type } : {},
    include: postInclude,
    orderBy: { createdAt: 'desc' },
    take: 300,
  });
  const posts = rows
    .map(toPost)
    .filter((p) => hasAnyTag(p.tags, tag))
    .filter((p) =>
      matchesQuery(q, [p.title, p.content, p.sessionTitle, p.location, p.author.name, ...p.tags]),
    );
  res.json({ posts });
});

router.post('/', async (req, res) => {
  const me = currentUserId(req);
  const input = createPostSchema.parse(req.body);
  const isMeetup = input.type === 'MEETUP';

  const created = await prisma.post.create({
    data: {
      authorId: me,
      type: input.type,
      title: input.title,
      content: input.content,
      eventTime: isMeetup ? input.eventTime : null,
      location: isMeetup ? input.location : null,
      maxSpots: isMeetup ? input.maxSpots : null,
      sessionTitle: isMeetup ? null : input.sessionTitle,
      tags: serializeTags(input.tags),
      // The organizer of a meetup is its first participant.
      participants: isMeetup ? { create: { userId: me } } : undefined,
    },
  });

  const post = await loadPost(created.id);
  await emitToAll('post:upsert', post);
  res.status(201).json({ post });
});

router.get('/:id', async (req, res) => {
  res.json({ post: await loadPost(req.params.id) });
});

router.delete('/:id', async (req, res) => {
  const me = currentUserId(req);
  const post = await prisma.post.findUnique({ where: { id: req.params.id }, select: { authorId: true } });
  if (!post) throw new HttpError(404, 'Post not found');
  if (post.authorId !== me) throw new HttpError(403, 'Only the author can delete this post');
  await prisma.post.delete({ where: { id: req.params.id } });
  await emitToAll('post:deleted', { id: req.params.id });
  res.json({ ok: true });
});

/** Toggles the current user's sign-up for a meetup. */
router.post('/:id/rsvp', async (req, res) => {
  const me = currentUserId(req);
  const postId = req.params.id;

  const joined = await prisma.$transaction(async (tx) => {
    const post = await tx.post.findUnique({
      where: { id: postId },
      select: { type: true, maxSpots: true, _count: { select: { participants: true } } },
    });
    if (!post) throw new HttpError(404, 'Post not found');
    if (post.type !== 'MEETUP') throw new HttpError(400, 'Only meetups accept sign-ups');

    const existing = await tx.postParticipant.findUnique({ where: { postId_userId: { postId, userId: me } } });
    if (existing) {
      await tx.postParticipant.delete({ where: { id: existing.id } });
      return false;
    }
    if (post.maxSpots !== null && post._count.participants >= post.maxSpots) {
      throw new HttpError(409, 'Sorry, this meetup is already full');
    }
    await tx.postParticipant.create({ data: { postId, userId: me } });
    return true;
  });

  const post = await loadPost(postId);
  await emitToAll('post:upsert', post);
  res.json({ post, joined });
});

router.get('/:id/comments', async (req, res) => {
  const exists = await prisma.post.findUnique({ where: { id: req.params.id }, select: { id: true } });
  if (!exists) throw new HttpError(404, 'Post not found');
  const comments = await prisma.comment.findMany({
    where: { postId: req.params.id },
    include: commentInclude,
    orderBy: { createdAt: 'asc' },
  });
  res.json({ comments: comments.map(toComment) });
});

router.post('/:id/comments', async (req, res) => {
  const me = currentUserId(req);
  const { content } = commentSchema.parse(req.body);
  const exists = await prisma.post.findUnique({ where: { id: req.params.id }, select: { id: true } });
  if (!exists) throw new HttpError(404, 'Post not found');

  const comment = toComment(
    await prisma.comment.create({
      data: { postId: req.params.id, authorId: me, content },
      include: commentInclude,
    }),
  );
  const commentCount = await prisma.comment.count({ where: { postId: req.params.id } });
  await emitToAll('post:comment', { postId: req.params.id, comment, commentCount });
  res.status(201).json({ comment, commentCount });
});

router.delete('/:id/comments/:commentId', async (req, res) => {
  const me = currentUserId(req);
  const comment = await prisma.comment.findUnique({ where: { id: req.params.commentId } });
  if (!comment || comment.postId !== req.params.id) throw new HttpError(404, 'Comment not found');
  if (comment.authorId !== me) throw new HttpError(403, 'Only the author can delete this comment');
  await prisma.comment.delete({ where: { id: comment.id } });
  const commentCount = await prisma.comment.count({ where: { postId: req.params.id } });
  await emitToAll('post:comment-deleted', { postId: req.params.id, commentId: comment.id, commentCount });
  res.json({ ok: true, commentCount });
});

export default router;
