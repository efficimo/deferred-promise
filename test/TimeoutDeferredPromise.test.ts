import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TimeoutDeferredPromise } from "../src/TimeoutDeferredPromise.ts";

describe("TimeoutDeferredPromise", () => {
  it("rejects after timeout", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const d = new TimeoutDeferredPromise<string>(1000);
    t.mock.timers.tick(1000);
    await assert.rejects(d, /timed out after 1000ms/);
  });

  it("does not reject if resolved before timeout", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const d = new TimeoutDeferredPromise<string>(1000);
    d.resolve("ok");
    t.mock.timers.tick(1000);
    assert.equal(await d, "ok");
  });

  it("does not double-reject if rejected before timeout", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const d = new TimeoutDeferredPromise<string>(1000);
    const err = new Error("manual");
    d.reject(err);
    t.mock.timers.tick(1000);
    await assert.rejects(d, err);
  });

  it("uses a custom string message", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const d = new TimeoutDeferredPromise<string>(1000, "custom timeout");
    t.mock.timers.tick(1000);
    await assert.rejects(d, /custom timeout/);
  });

  it("uses a custom function message", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const d = new TimeoutDeferredPromise<string>(1000, (ms) => `timeout after ${ms}`);
    t.mock.timers.tick(1000);
    await assert.rejects(d, /timeout after 1000/);
  });

  it("extendTimeout resets the timer", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const d = new TimeoutDeferredPromise<string>(1000);
    t.mock.timers.tick(999);
    d.extendTimeout();
    t.mock.timers.tick(999);
    assert.equal(d.isPending, true);
    t.mock.timers.tick(1);
    await assert.rejects(d, /timed out/);
  });

  it("extendTimeout with custom duration", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const d = new TimeoutDeferredPromise<string>(1000);
    d.extendTimeout(2000);
    t.mock.timers.tick(1999);
    assert.equal(d.isPending, true);
    t.mock.timers.tick(1);
    await assert.rejects(d, /timed out/);
  });

  it("extendTimeout after settlement is a no-op", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const d = new TimeoutDeferredPromise<string>(1000);
    d.resolve("ok");
    d.extendTimeout();
    assert.equal(d.status, "fulfilled");
  });

  it("rejects with the error returned by the reason factory", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    class AppTimeout extends Error {}
    const d = new TimeoutDeferredPromise<string>(1000, (ms) => new AppTimeout(`app ${ms}`));
    t.mock.timers.tick(1000);
    await assert.rejects(d, (error) => {
      assert.ok(error instanceof AppTimeout);
      assert.equal((error as Error).message, "app 1000");
      return true;
    });
  });

  it("calls the reason factory when the timer fires, with the extended delay", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let calls = 0;
    const d = new TimeoutDeferredPromise<string>(1000, (ms) => {
      calls++;
      return new Error(`after ${ms}`);
    });
    d.extendTimeout(3000);
    assert.equal(calls, 0);
    t.mock.timers.tick(3000);
    await assert.rejects(d, /after 3000/);
    assert.equal(calls, 1);
  });
});
