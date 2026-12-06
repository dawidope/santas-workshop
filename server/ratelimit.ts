export class RateLimiter {
  private limit: number
  private windowMs: number
  private now: () => number
  private hits = new Map<string, number[]>()
  constructor(limit: number, windowMs: number, now: () => number) {
    this.limit = limit
    this.windowMs = windowMs
    this.now = now
  }
  // Records a hit; false once more than `limit` hits fall inside the sliding window.
  hit(key: string): boolean {
    const t = this.now()
    const list = (this.hits.get(key) ?? []).filter((x) => t - x < this.windowMs)
    list.push(t)
    this.hits.set(key, list)
    if (this.hits.size > 5000) this.sweep(t)
    return list.length <= this.limit
  }
  private sweep(t: number): void {
    for (const [k, list] of this.hits) if (list.every((x) => t - x >= this.windowMs)) this.hits.delete(k)
  }
}

/**
 * A small token bucket: up to `burst` at once, refilled at `perSec` a second. One per socket, for commands.
 */
export class TokenBucket {
  private burst: number
  private perSec: number
  private tokens: number
  private at: number
  constructor(burst: number, perSec: number, now: number) {
    this.burst = burst
    this.perSec = perSec
    this.tokens = burst
    this.at = now
  }
  // Takes one token; false when there is none left right now.
  take(now: number): boolean {
    this.tokens = Math.min(this.burst, this.tokens + (Math.max(0, now - this.at) * this.perSec) / 1000)
    this.at = now
    if (this.tokens < 1) return false
    this.tokens -= 1
    return true
  }
}
