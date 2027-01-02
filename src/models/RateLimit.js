import mongoose from 'mongoose';

// One fixed-window counter for rate limiting (login attempts, public forms), shared by every
// server instance through MongoDB — the in-memory limiter in src/lib/rate-limit.js only sees
// one instance, which serverless/cPanel clusters can be bypassed around. Documents delete
// themselves via the TTL index on expiresAt once their window ends.
const RateLimitSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  windowStart: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true, expires: 0 },
});

export default mongoose.models.RateLimit || mongoose.model('RateLimit', RateLimitSchema);
