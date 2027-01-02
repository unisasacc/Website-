// MongoDB-backed fixed-window rate limiting, shared across server instances.
// Falls back to the per-instance in-memory limiter if MongoDB is unreachable, so a database
// hiccup never turns into "no limit at all" (the request itself will fail later anyway).
import connectDB from '@/lib/db';
import RateLimit from '@/models/RateLimit';
import { isRateLimited } from '@/lib/rate-limit';

const retryAfterSec = (expiresAt) => Math.max(1, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000));

// Count one hit against `key`. Returns { limited, count, retryAfterSec }.
export async function hitRateLimit(key, { limit = 10, windowMs = 15 * 60 * 1000 } = {}) {
  try {
    await connectDB();
    const now = new Date();
    const freshExpiry = new Date(now.getTime() + windowMs);
    // Atomic: inside a live window increment; an expired/missing window restarts at 1.
    const update = [
      {
        $set: {
          count: { $cond: [{ $gt: ['$expiresAt', now] }, { $add: [{ $ifNull: ['$count', 0] }, 1] }, 1] },
          windowStart: { $cond: [{ $gt: ['$expiresAt', now] }, { $ifNull: ['$windowStart', now] }, now] },
          expiresAt: { $cond: [{ $gt: ['$expiresAt', now] }, '$expiresAt', freshExpiry] },
        },
      },
    ];
    let doc;
    try {
      doc = await RateLimit.findOneAndUpdate({ key }, update, { upsert: true, returnDocument: 'after' }).lean();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      // Two instances created the same counter at once — the loser just increments it.
      doc = await RateLimit.findOneAndUpdate({ key }, update, { returnDocument: 'after' }).lean();
    }
    return { limited: doc.count > limit, count: doc.count, retryAfterSec: retryAfterSec(doc.expiresAt) };
  } catch {
    const limited = isRateLimited(key, { limit, windowMs });
    return { limited, count: limited ? limit + 1 : 1, retryAfterSec: Math.ceil(windowMs / 1000) };
  }
}

// Look at a counter without counting a hit (login account lockout check).
export async function peekRateLimit(key, { limit = 10 } = {}) {
  try {
    await connectDB();
    const doc = await RateLimit.findOne({ key }).lean();
    if (!doc || new Date(doc.expiresAt).getTime() <= Date.now()) return { limited: false, count: 0, retryAfterSec: 0 };
    return { limited: doc.count >= limit, count: doc.count, retryAfterSec: retryAfterSec(doc.expiresAt) };
  } catch {
    return { limited: false, count: 0, retryAfterSec: 0 };
  }
}

// Forget a counter (successful sign-in clears the account's failed-attempt count).
export async function clearRateLimit(key) {
  try {
    await connectDB();
    await RateLimit.deleteOne({ key });
  } catch {
    /* the window expires on its own */
  }
}
