// Arif Mert Şengel — 2024501012
export class LoginLimit {
  #failures = new Map<string, { count: number; reset: number }>();
  constructor(private now: () => number = Date.now) {}
  retryAfter(email: string) {
    const now = this.now();
    for (const [key, value] of this.#failures) {
      if (value.reset <= now) this.#failures.delete(key);
    }
    const entry = this.#failures.get(email);
    return entry && entry.count >= 5
      ? Math.max(1, Math.ceil((entry.reset - now) / 1000))
      : 0;
  }
  failed(email: string) {
    const now = this.now(), entry = this.#failures.get(email);
    if (!entry || entry.reset <= now) {
      this.#failures.set(email, { count: 1, reset: now + 60_000 });
    } else entry.count++;
  }
  clear(email: string) {
    this.#failures.delete(email);
  }
}
