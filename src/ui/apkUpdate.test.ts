import { describe, expect, it } from 'vitest';
import { isNewerVersion, isVersionSnoozed, parseSemver, snoozeVersion } from './apkUpdate';

function makeMemoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
  };
}

describe('apkUpdate version comparison', () => {
  it('parses standard, v-prefixed, and pre-release version strings', () => {
    expect(parseSemver('0.1.0')).toEqual([0, 1, 0]);
    expect(parseSemver('v1.2.10')).toEqual([1, 2, 10]);
    expect(parseSemver('v2.3.4-beta.1')).toEqual([2, 3, 4]);
    expect(parseSemver('1.5')).toEqual([1, 5, 0]);
    expect(parseSemver('invalid')).toBeNull();
    expect(parseSemver('')).toBeNull();
  });

  it('detects strictly newer semantic versions', () => {
    expect(isNewerVersion('0.2.0', '0.1.0')).toBe(true);
    expect(isNewerVersion('v0.1.1', '0.1.0')).toBe(true);
    expect(isNewerVersion('v1.0.10', 'v1.0.2')).toBe(true);
    expect(isNewerVersion('0.1.0', '0.1.0')).toBe(false);
    expect(isNewerVersion('0.1.0', '0.2.0')).toBe(false);
    expect(isNewerVersion('not-a-version', '0.1.0')).toBe(false);
  });
});

describe('apkUpdate snooze logic', () => {
  it('snoozes the dismissed version for 24 hours and expires afterwards', () => {
    const storage = makeMemoryStorage();
    const t0 = 1_700_000_000_000;

    expect(isVersionSnoozed('0.2.0', t0, storage)).toBe(false);

    snoozeVersion('0.2.0', t0, storage);
    expect(isVersionSnoozed('0.2.0', t0 + 60_000, storage)).toBe(true);
    expect(isVersionSnoozed('0.1.9', t0 + 60_000, storage)).toBe(true);

    // An even newer version overrides the snooze immediately.
    expect(isVersionSnoozed('0.2.1', t0 + 60_000, storage)).toBe(false);

    // After 24 hours, the same version prompts again.
    expect(isVersionSnoozed('0.2.0', t0 + 24 * 60 * 60 * 1000, storage)).toBe(false);
  });
});
