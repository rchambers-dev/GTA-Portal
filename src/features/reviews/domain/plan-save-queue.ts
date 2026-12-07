export type RouteSaveStop = { gtaId: string; arrive: number; leave: number };

export type RouteSaveResult = { ok: boolean; formError?: string | null; replaced?: boolean };

type SaveJob = { id: number; date: string; stops: RouteSaveStop[] };

/**
 * One save runs at a time. A newer full stop list replaces anything still waiting,
 * so a second drop is not rejected and the database receives the latest list.
 */
export function createRouteSaveQueue(
  save: (date: string, stops: RouteSaveStop[]) => Promise<{ ok: boolean; formError?: string | null }>,
) {
  let pending: SaveJob | null = null;
  let sending = false;
  let scheduled = false;
  let nextId = 0;
  const waiting = new Map<number, (result: RouteSaveResult) => void>();

  async function drain() {
    if (sending) return;
    sending = true;
    try {
      while (pending) {
        const job = pending;
        pending = null;
        let result: { ok: boolean; formError?: string | null };
        try {
          result = await save(job.date, job.stops);
        } catch {
          result = { ok: false, formError: "The route could not be saved." };
        }
        waiting.get(job.id)?.({ ...result, replaced: pending != null });
        waiting.delete(job.id);
      }
    } finally {
      sending = false;
    }
  }

  function schedule() {
    if (scheduled || sending) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      void drain();
    });
  }

  return {
    push(date: string, stops: RouteSaveStop[]) {
      nextId += 1;
      const id = nextId;
      if (pending) {
        waiting.get(pending.id)?.({ ok: true, replaced: true });
        waiting.delete(pending.id);
      }
      pending = { id, date, stops: stops.map((stop) => ({ ...stop })) };
      const promise = new Promise<RouteSaveResult>((resolve) => waiting.set(id, resolve));
      schedule();
      return promise;
    },
  };
}
