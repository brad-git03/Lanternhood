// IndexedDB persistence for player progression, with an in-memory fallback when the
// browser blocks storage (private windows, file URLs). Commits run one at a time and are
// validated against the saved state, so a retry or a double click can't double-credit.
import {
  createProgression, normalizeProgression, trackNewlyAcquiredItems, type Progression, type Rejection,
} from '../sim/progression';

const DB_NAME = 'last-lantern';
const STORE = 'saves';
const KEY = 'progression';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

interface Backend {
  read(): Promise<unknown>;
  change<T>(op: Operation<T>, fallback: Progression): Promise<Commit<T>>;
}

function idbBackend(db: IDBDatabase): Backend {
  const run = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) =>
    new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  return {
    read: () => run('readonly', (s) => s.get(KEY)),
    change: <T>(op: Operation<T>, fallback: Progression) => new Promise<Commit<T>>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const req = store.get(KEY);
      let commit: Commit<T>;
      req.onsuccess = () => {
        try {
          const saved = normalizeProgression(req.result ?? fallback);
          const result = op(saved);
          if (result.ok) store.put(result.state, KEY);
          commit = { result, saved: result.ok ? result.state : saved };
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
      tx.oncomplete = () => resolve(commit);
      tx.onabort = () => reject(tx.error);
    }),
  };
}

function memoryBackend(): Backend {
  let saved: Progression | undefined;
  return {
    read: async () => saved,
    change: async (op, fallback) => {
      const state = normalizeProgression(saved ?? fallback);
      const result = op(state);
      if (result.ok) saved = structuredClone(result.state);
      return { result, saved: result.ok ? result.state : state };
    },
  };
}

type Applied<T> = { ok: true; state: Progression } & T;
export type Operation<T> = (p: Progression) => Applied<T> | Rejection;
type Commit<T> = { result: Applied<T> | Rejection; saved: Progression };

export class ProgressionStore {
  /** Mirrors the last successfully saved state. */
  state: Progression = createProgression();
  persistent = false;
  /** Testing aid: make the next N writes fail, to exercise save-retry paths. */
  failNextWrites = 0;
  private backend: Backend = memoryBackend();
  private queue: Promise<unknown> = Promise.resolve();
  private listeners: ((p: Progression) => void)[] = [];
  private commitListeners = new Set<(saved: Progression, previous: Progression) => void>();

  async load(): Promise<void> {
    try {
      this.backend = idbBackend(await openDb());
      this.persistent = true;
    } catch {
      this.backend = memoryBackend();
    }
    this.state = normalizeProgression(await this.backend.read().catch(() => undefined));
    if (this.state.worldSeed === null) {
      const worldSeed = crypto.getRandomValues(new Uint32Array(1))[0];
      await this.commit((p) => p.worldSeed === null
        ? { ok: true, state: { ...p, worldSeed } }
        : { ok: false, reason: 'already-seeded' }).catch(() => {
        this.state = { ...this.state, worldSeed };
      });
    }
    this.emit();
  }

  onChange(fn: (p: Progression) => void): void {
    this.listeners.push(fn);
  }

  onCommit(fn: (saved: Progression, previous: Progression) => void): () => void {
    this.commitListeners.add(fn);
    return () => this.commitListeners.delete(fn);
  }

  /**
   * Apply one operation to the saved state and persist the whole result at once.
   * Operations queue, so each one sees the previous commit.
   */
  commit<T>(op: Operation<T>): Promise<({ ok: true; state: Progression } & T) | Rejection> {
    const next = this.queue.then(async () => {
      const previous = this.state;
      const { result, saved } = await this.backend.change((state) => {
        const base = state.worldSeed === null && this.state.worldSeed !== null
          ? { ...state, worldSeed: this.state.worldSeed }
          : state;
        const raw = op(base);
        const result = raw.ok
          ? { ...raw, state: trackNewlyAcquiredItems(base, raw.state) }
          : raw;
        if (result.ok && this.failNextWrites > 0) {
          this.failNextWrites--;
          throw new Error('Simulated save failure');
        }
        return result;
      }, this.state);
      this.state = saved.worldSeed === null ? { ...saved, worldSeed: this.state.worldSeed } : saved;
      if (result.ok) {
        for (const fn of this.commitListeners) fn(this.state, previous);
      }
      this.emit();
      return result;
    });
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Serialize current progression into a portable JSON backup string. */
  exportJson(): string {
    return JSON.stringify({
      format: 'last-lantern-save',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: this.state,
    }, null, 2);
  }

  /** Validate and import a previously exported JSON backup (or raw Progression object). */
  async importJson(raw: string): Promise<{ ok: true } | { ok: false; error: string }> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { ok: false, error: 'Invalid JSON file.' };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'File is not a valid save object.' };
    }
    const obj = parsed as Record<string, unknown>;
    const payload = obj.format === 'last-lantern-save' && obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
      ? obj.data as Record<string, unknown>
      : obj;

    const recognizedKeys = ['marks', 'activeParty', 'troopProgress', 'playerUid', 'worldSeed', 'cryptHighestCleared'];
    const hasRecognized = recognizedKeys.some((k) => k in payload);
    if (!hasRecognized) {
      return { ok: false, error: 'File does not look like a Last Lantern save.' };
    }

    const normalized = normalizeProgression(payload);
    if (normalized.worldSeed === null) {
      normalized.worldSeed = crypto.getRandomValues(new Uint32Array(1))[0];
    }
    try {
      await this.commit(() => ({ ok: true, state: normalized }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not write imported save to storage.' };
    }
  }

  /** Testing aid: wipe saved progression. */
  async reset(): Promise<void> {
    const worldSeed = crypto.getRandomValues(new Uint32Array(1))[0];
    await this.commit(() => ({ ok: true, state: { ...createProgression(), worldSeed } }));
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.state);
  }
}
