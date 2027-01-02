import { HttpError, created, ok, readJson } from '@/server/http';
import * as news from '@/server/services/news.service';

// Public: published posts. news.view with ?all=1: every post incl. drafts (filters: status, type, category, search).
export async function list({ query, session }) {
  if (query.get('all') && session?.can?.('news.view')) {
    return ok(await news.listPosts(Object.fromEntries(query)));
  }
  return ok(await news.getPublishedPosts());
}

// /api/news/<id or slug> — drafts only with the news.view permission
export async function show({ params, session }) {
  const isAdmin = Boolean(session?.can?.('news.view'));
  const post = /^[a-f0-9]{24}$/i.test(params.id) && isAdmin
    ? await news.getPostById(params.id)
    : await news.getPostBySlug(params.id, { includeDrafts: isAdmin });
  if (!post) throw new HttpError(404, 'Post not found.');
  return ok(post);
}

export async function create({ req, session }) {
  const body = await readJson(req);
  // Creating already-published needs news.publish; without it the post starts as a draft
  if (body.status === 'published' && !session.can('news.publish')) body.status = 'draft';
  return created(await news.createPost(body, { userId: session._id }), 'Post created.');
}

export async function update({ req, params, session }) {
  const body = await readJson(req);
  // Changing publish state needs news.publish; other edits keep the current status
  if (body.status !== undefined && !session.can('news.publish')) delete body.status;
  return ok(await news.updatePost(params.id, body), 'Post saved.');
}

export async function remove({ params }) {
  await news.deletePost(params.id);
  return ok(undefined, 'Post deleted.');
}
