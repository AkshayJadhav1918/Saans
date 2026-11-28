import type { Clock } from '../domain/ports';
import type { CacheEntry } from './types';

export const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

interface RawCacheRecord {
  readonly expiresAt: number;
  readonly data: unknown;
}

function isCacheRecord(raw: unknown): raw is RawCacheRecord {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return false;
  }
  return (
    'expiresAt' in raw &&
    typeof raw.expiresAt === 'number' &&
    Number.isFinite(raw.expiresAt) &&
    'data' in raw
  );
}

function getSessionStorage(): Storage | null {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    return window.sessionStorage;
  }
  return null;
}

/** Provides in-memory and session storage caching with deterministic expiration. */
export class SessionCache<T> {
  private readonly memory = new Map<string, CacheEntry<T>>();
  private readonly clock: Clock;
  private readonly isValidValue?: ((raw: unknown) => raw is T) | undefined;

  constructor(clock: Clock, isValidValue?: (raw: unknown) => raw is T) {
    this.clock = clock;
    this.isValidValue = isValidValue;
  }

  private readFromStorage(key: string, now: number): T | null {
    try {
      const storage = getSessionStorage();
      if (!storage) return null;

      const storageKey = `saans.cache.${key}`;
      const serialized = storage.getItem(storageKey);
      if (!serialized) return null;

      const parsed: unknown = JSON.parse(serialized);
      const guard = this.isValidValue;
      if (guard && isCacheRecord(parsed) && guard(parsed.data) && parsed.expiresAt > now) {
        const entry: CacheEntry<T> = { expiresAt: parsed.expiresAt, data: parsed.data };
        this.memory.set(key, entry);
        return entry.data;
      }
      storage.removeItem(storageKey);
    } catch {
      // Storage access blocked or unavailable
    }
    return null;
  }

  /** Retrieves an unexpired item from cache if present. */
  get(key: string): T | null {
    const now = this.clock.now();
    const memEntry = this.memory.get(key);
    if (memEntry) {
      if (memEntry.expiresAt > now) {
        return memEntry.data;
      }
      this.memory.delete(key);
    }
    return this.readFromStorage(key, now);
  }

  /** Stores an item in cache with standard TTL. */
  set(key: string, data: T, ttlMs = CACHE_TTL_MS): void {
    const entry: CacheEntry<T> = {
      data,
      expiresAt: this.clock.now() + ttlMs,
    };
    this.memory.set(key, entry);

    try {
      const storage = getSessionStorage();
      if (storage) {
        storage.setItem(`saans.cache.${key}`, JSON.stringify(entry));
      }
    } catch {
      // Storage quota exceeded or disabled
    }
  }

  /** Clears all cached items from memory and session storage. */
  clear(): void {
    this.memory.clear();
    try {
      const storage = getSessionStorage();
      if (!storage) return;

      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (k?.startsWith('saans.cache.')) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        storage.removeItem(k);
      }
    } catch {
      // Ignored
    }
  }
}
