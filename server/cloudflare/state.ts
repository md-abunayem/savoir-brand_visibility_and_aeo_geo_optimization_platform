import { DurableObject } from "cloudflare:workers";

/** One object per hashed key. Transactions enforce single-use state and counters. */
export class SecurityState extends DurableObject {
  async consume(limit: number, seconds: number) {
    if (!Number.isInteger(limit) || limit < 1 || !Number.isInteger(seconds) || seconds < 1)
      throw new Error("Invalid rate limit");
    return this.ctx.storage.transaction(async (storage) => {
      const now = Date.now();
      let state = await storage.get<{ count: number; expires: number }>("counter");
      if (!state || state.expires <= now) state = { count: 0, expires: now + seconds * 1000 };
      state.count++;
      await storage.put("counter", state);
      await storage.setAlarm(state.expires);
      return [state.count, Math.max(1, Math.ceil((state.expires - now) / 1000))];
    });
  }
  async setValue(value: string, seconds: number) {
    await this.ctx.storage.put("value", { value, expires: Date.now() + seconds * 1000 });
    await this.ctx.storage.setAlarm(Date.now() + seconds * 1000);
    return "OK";
  }
  async takeValue() {
    return this.ctx.storage.transaction(async (storage) => {
      const state = await storage.get<{ value: string; expires: number }>("value");
      await storage.delete("value");
      return state && state.expires > Date.now() ? state.value : null;
    });
  }
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
