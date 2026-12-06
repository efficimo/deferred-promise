import { DeferredPromise } from "./DeferredPromise.ts";
import { TimeoutDeferredPromise, type TimeoutReason } from "./TimeoutDeferredPromise.ts";

export interface DeferredEntryOptions {
  /** Rejects the entry and removes it from the map after this delay. */
  timeoutMs?: number;
  /** What a timed-out entry rejects with (see `TimeoutDeferredPromise`). */
  timeout?: TimeoutReason;
}

/**
 * Deferreds by key, for request/response correlation. The map owns its entries: an entry it
 * rejects (timeout, `delete`, `clear`) never raises an unhandled rejection, even if nobody
 * awaits it; whoever awaits it still sees the rejection.
 */
export class DeferredMap<K, T> {
  private readonly _map = new Map<K, DeferredPromise<T>>();

  /** `options`: defaults for every entry, overridden by those given to `create`. */
  constructor(private readonly _options: DeferredEntryOptions = {}) {}

  get size(): number {
    return this._map.size;
  }

  has(key: K): boolean {
    return this._map.has(key);
  }

  /**
   * Creates the entry for `key`. Throws if one is already pending: a correlation key is used once.
   */
  create(key: K, options: DeferredEntryOptions = {}): DeferredPromise<T> {
    if (this._map.has(key)) {
      throw new Error(`DeferredMap: entry "${String(key)}" already exists`);
    }
    return this._create(key, { ...this._options, ...options });
  }

  /** Returns the entry for `key`, creating it if absent (with the map's default options). */
  get(key: K): DeferredPromise<T> {
    return this._map.get(key) ?? this._create(key, this._options);
  }

  /** Resolves the entry and removes it. False if there was none (e.g. a late or unknown reply). */
  resolve(key: K, value: T | PromiseLike<T>): boolean {
    const deferred = this._map.get(key);
    if (!deferred) return false;
    this._map.delete(key);
    deferred.resolve(value);
    return true;
  }

  /** Rejects the entry and removes it. False if there was none. */
  reject(key: K, reason?: unknown): boolean {
    const deferred = this._map.get(key);
    if (!deferred) return false;
    this._map.delete(key);
    deferred.reject(reason);
    return true;
  }

  delete(key: K): boolean {
    return this.reject(key, new Error(`DeferredMap: entry "${String(key)}" deleted`));
  }

  clear(reason: unknown = new Error("DeferredMap: cleared")): void {
    const entries = [...this._map.values()];
    this._map.clear();
    for (const deferred of entries) deferred.reject(reason);
  }

  private _create(key: K, { timeoutMs, timeout }: DeferredEntryOptions): DeferredPromise<T> {
    const deferred =
      timeoutMs === undefined
        ? new DeferredPromise<T>()
        : new TimeoutDeferredPromise<T>(timeoutMs, timeout);
    this._map.set(key, deferred);
    // Settled however (timeout included): the entry leaves the map. Handling both outcomes here
    // also keeps a rejection nobody awaits from being reported as unhandled.
    const forget = () => {
      if (this._map.get(key) === deferred) this._map.delete(key);
    };
    deferred.then(forget, forget);
    return deferred;
  }
}
