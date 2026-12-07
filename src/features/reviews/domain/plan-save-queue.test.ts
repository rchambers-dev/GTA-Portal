import { describe, expect, it } from "vitest";
import { createRouteSaveQueue, type RouteSaveStop } from "./plan-save-queue";

function stops(ids: string[]): RouteSaveStop[] {
  return ids.map((gtaId, index) => ({ gtaId, arrive: 600 + index, leave: 630 + index }));
}

describe("route save queue", () => {
  it("replaces a save that has not started, so only the latest list is sent", async () => {
    const sent: string[][] = [];
    const queue = createRouteSaveQueue(async (_date, list) => {
      sent.push(list.map((stop) => stop.gtaId));
      return { ok: true };
    });
    const first = queue.push("2026-12-04", stops(["a"]));
    const second = queue.push("2026-12-04", stops(["a", "b"]));
    expect(await first).toMatchObject({ replaced: true });
    expect(await second).toMatchObject({ ok: true, replaced: false });
    expect(sent).toEqual([["a", "b"]]);
  });

  it("sends the latest full list after the save already in flight", async () => {
    const sent: string[][] = [];
    let release: (() => void) | null = null;
    const queue = createRouteSaveQueue(async (_date, list) => {
      sent.push(list.map((stop) => stop.gtaId));
      if (sent.length === 1) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      }
      return { ok: true };
    });
    const first = queue.push("2026-12-04", stops(["a"]));
    await new Promise((resolve) => setTimeout(resolve, 0));
    const second = queue.push("2026-12-04", stops(["a", "b"]));
    release?.();
    expect(await first).toMatchObject({ replaced: true });
    expect(await second).toMatchObject({ ok: true, replaced: false });
    expect(sent).toEqual([["a"], ["a", "b"]]);
  });

  it("reports a failed save of the latest list so the caller can roll it back", async () => {
    const queue = createRouteSaveQueue(async () => ({ ok: false, formError: "The day is locked." }));
    const result = await queue.push("2026-12-04", stops(["a"]));
    expect(result).toEqual({ ok: false, formError: "The day is locked.", replaced: false });
  });
});