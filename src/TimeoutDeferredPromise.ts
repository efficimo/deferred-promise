import { DeferredPromise } from "./DeferredPromise.ts";

/**
 * What a timed-out deferred rejects with: a message, or a factory called when the timer fires
 * that returns a message or the error itself (e.g. an instance of an application error class).
 */
export type TimeoutReason = string | ((timeoutMs: number) => string | Error);

function timeoutError(reason: TimeoutReason | undefined, ms: number): Error {
  const value = typeof reason === "function" ? reason(ms) : reason;
  if (value instanceof Error) return value;
  return new Error(value ?? `Deferred timed out after ${ms}ms`);
}

export class TimeoutDeferredPromise<T> extends DeferredPromise<T> {
  private _timer: ReturnType<typeof setTimeout>;
  private _timeoutMs: number;
  private _reason: TimeoutReason | undefined;

  constructor(
    timeoutMs: number,
    reason?: TimeoutReason,
    executor?: (
      resolve: (value: T | PromiseLike<T>) => void,
      reject: (reason?: unknown) => void,
    ) => void,
  ) {
    super(executor);

    this._timeoutMs = timeoutMs;
    this._reason = reason;
    this._timer = setTimeout(() => this.reject(timeoutError(reason, timeoutMs)), timeoutMs);
  }

  extendTimeout(timeoutMs = this._timeoutMs): void {
    if (!this.isPending) return;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.reject(timeoutError(this._reason, timeoutMs)), timeoutMs);
  }

  override resolve(value: T | PromiseLike<T>): void {
    clearTimeout(this._timer);
    super.resolve(value);
  }

  override reject(reason?: unknown): void {
    clearTimeout(this._timer);
    super.reject(reason);
  }
}
