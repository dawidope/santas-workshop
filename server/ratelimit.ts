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
