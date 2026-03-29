export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

export interface RateLimitEntry {
  count: number;
  resetAt: number;
  blocked?: boolean;
  blockedUntil?: number;
}

export class RateLimiter {
  private store: Map<string, RateLimitEntry> = new Map();
  private config: RateLimitConfig;
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor(config: RateLimitConfig) {
    this.config = config;
    this.cleanupInterval = setInterval(() => this.cleanup(), 60_000);
  }

  private cleanup() {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (now > entry.resetAt && (!entry.blockedUntil || now > entry.blockedUntil)) {
        this.store.delete(key);
      }
    }
  }

  isRateLimited(identifier: string): boolean {
    const now = Date.now();
    const entry = this.store.get(identifier);

    if (entry?.blocked && entry.blockedUntil && now < entry.blockedUntil) {
      return true;
    }

    if (!entry || now > entry.resetAt) {
      this.store.set(identifier, { count: 1, resetAt: now + this.config.windowMs });
      return false;
    }

    entry.count++;
    return entry.count > this.config.maxRequests;
  }

  getRemainingRequests(identifier: string): number {
    const now = Date.now();
    const entry = this.store.get(identifier);

    if (!entry || now > entry.resetAt) {
      return this.config.maxRequests;
    }

    return Math.max(0, this.config.maxRequests - entry.count);
  }

  getRetryAfter(identifier: string): number {
    const entry = this.store.get(identifier);
    if (!entry) return 0;
    return Math.max(0, Math.ceil((entry.resetAt - Date.now()) / 1000));
  }

  block(identifier: string, durationMs: number) {
    const entry = this.store.get(identifier) || { count: 0, resetAt: Date.now() };
    entry.blocked = true;
    entry.blockedUntil = Date.now() + durationMs;
    this.store.set(identifier, entry);
  }

  destroy() {
    clearInterval(this.cleanupInterval);
  }
}

export function getClientIP(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

export function getRateLimitHeaders(limiter: RateLimiter, identifier: string): Record<string, string> {
  return {
    "X-RateLimit-Limit": limiter.getRemainingRequests(identifier).toString(),
    "X-RateLimit-Remaining": limiter.getRemainingRequests(identifier).toString(),
    "X-RateLimit-Reset": Math.ceil((Date.now() + limiter.getRetryAfter(identifier) * 1000) / 1000).toString(),
  };
}

export const LOGIN_RATE_LIMITER = new RateLimitLimiter({
  maxRequests: 5,
  windowMs: 60_000,
  blockDurationMs: 5 * 60_000,
});

export const ADMIN_CREATE_RATE_LIMITER = new RateLimitLimiter({
  maxRequests: 3,
  windowMs: 3_600_000,
  blockDurationMs: 60 * 60_000,
});

export const API_RATE_LIMITER = new RateLimitLimiter({
  maxRequests: 100,
  windowMs: 60_000,
});

export const OTP_RATE_LIMITER = new RateLimitLimiter({
  maxRequests: 5,
  windowMs: 60_000,
});

export const ORDER_RATE_LIMITER = new RateLimitLimiter({
  maxRequests: 5,
  windowMs: 60_000,
});

class RateLimitLimiter {
  private store: Map<string, RateLimitEntry> = new Map();
  private config: {
    maxRequests: number;
    windowMs: number;
    blockDurationMs?: number;
  };

  constructor(config: { maxRequests: number; windowMs: number; blockDurationMs?: number }) {
    this.config = config;
  }

  isRateLimited(identifier: string): { limited: boolean; retryAfter?: number } {
    const now = Date.now();
    let entry = this.store.get(identifier);

    if (entry?.blocked && entry.blockedUntil && now < entry.blockedUntil) {
      return { limited: true, retryAfter: Math.ceil((entry.blockedUntil - now) / 1000) };
    }

    if (!entry || now > entry.resetAt) {
      entry = { count: 1, resetAt: now + this.config.windowMs };
      this.store.set(identifier, entry);
      return { limited: false };
    }

    entry.count++;

    if (entry.count > this.config.maxRequests) {
      if (this.config.blockDurationMs) {
        entry.blocked = true;
        entry.blockedUntil = now + this.config.blockDurationMs;
      }
      return { limited: true, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
    }

    return { limited: false };
  }

  getRemaining(identifier: string): number {
    const entry = this.store.get(identifier);
    if (!entry || Date.now() > entry.resetAt) return this.config.maxRequests;
    return Math.max(0, this.config.maxRequests - entry.count);
  }
}
