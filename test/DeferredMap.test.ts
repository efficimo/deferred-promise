import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DeferredMap } from "../src/DeferredMap.ts";

describe("DeferredMap", () => {
  it("get creates an entry if absent", () => {
    const map = new DeferredMap<string, number>();
    map.get("key");
    assert.equal(map.size, 1);
    assert.equal(map.has("key"), true);
  });

  it("get returns the same instance on repeated calls", () => {
    const map = new DeferredMap<string, number>();
    assert.equal(map.get("key"), map.get("key"));
  });

  it("resolve settles the deferred and removes the entry", async () => {
    const map = new DeferredMap<string, number>();
    const d = map.get("key");
    map.resolve("key", 42);
    assert.equal(map.has("key"), false);
    assert.equal(map.size, 0);
    assert.equal(await d, 42);
  });

  it("reject rejects the deferred and removes the entry", async () => {
    const map = new DeferredMap<string, number>();
    const d = map.get("key");
    const err = new Error("fail");
    map.reject("key", err);
    assert.equal(map.has("key"), false);
    await assert.rejects(d, err);
  });

  it("delete rejects with a dedicated error and removes the entry", async () => {
    const map = new DeferredMap<string, number>();
    const d = map.get("key");
    map.delete("key");
    assert.equal(map.has("key"), false);
    await assert.rejects(d, /deleted/);
  });

  it("clear rejects all pending entries", async () => {
    const map = new DeferredMap<string, number>();
    const d1 = map.get("a");
    const d2 = map.get("b");
    map.clear();
    assert.equal(map.size, 0);
    await assert.rejects(d1, /cleared/);
    await assert.rejects(d2, /cleared/);
  });

  it("resolve on unknown key is a no-op", () => {
    const map = new DeferredMap<string, number>();
    assert.doesNotThrow(() => map.resolve("unknown", 42));
  });

  it("resolve and reject tell whether an entry was pending", () => {
    const map = new DeferredMap<string, number>();
    map.create("a");
    assert.equal(map.resolve("a", 1), true);
    assert.equal(map.resolve("a", 1), false, "already settled and removed");
    assert.equal(map.reject("unknown", new Error("x")), false);
    assert.equal(map.size, 0, "resolve and reject never create an entry");
  });

  it("create refuses a key that is already pending", () => {
    const map = new DeferredMap<string, number>();
    map.create("a");
    assert.throws(() => map.create("a"), /already exists/);
  });

  it("an entry with a timeout rejects with its reason and leaves the map", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    class RequestTimeout extends Error {}
    const map = new DeferredMap<string, number>();
    const d = map.create("req-1", {
      timeoutMs: 500,
      timeout: () => new RequestTimeout("req-1 timed out"),
    });
    t.mock.timers.tick(500);
    await assert.rejects(d, RequestTimeout);
    assert.equal(map.has("req-1"), false);
    assert.equal(map.resolve("req-1", 1), false, "a late reply finds nothing");
  });

  it("default options apply to every entry; create overrides them", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const map = new DeferredMap<string, number>({ timeoutMs: 100, timeout: "too slow" });
    const short = map.get("a");
    const long = map.create("b", { timeoutMs: 1000 });
    t.mock.timers.tick(100);
    await assert.rejects(short, /too slow/);
    assert.equal(long.isPending, true);
    t.mock.timers.tick(900);
    await assert.rejects(long, /too slow/);
  });

  it("clear rejects with the given reason", async () => {
    const map = new DeferredMap<string, number>();
    const d = map.create("a");
    const reason = new Error("left");
    map.clear(reason);
    await assert.rejects(d, reason);
  });

  it("entries nobody awaits are not reported as unhandled when rejected", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const unhandled: unknown[] = [];
    const listener = (reason: unknown) => unhandled.push(reason);
    process.on("unhandledRejection", listener);
    try {
      const map = new DeferredMap<string, number>();
      map.create("a");
      map.create("b", { timeoutMs: 10 });
      map.create("c");
      map.delete("a");
      t.mock.timers.tick(10);
      map.clear();
      await new Promise((resolve) => setImmediate(resolve));
      assert.deepEqual(unhandled, []);
    } finally {
      process.off("unhandledRejection", listener);
    }
  });
});
