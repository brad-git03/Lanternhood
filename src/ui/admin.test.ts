import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isAdminMode,
  isDevToolsEnabled,
  isLocalDevAdmin,
  isLocalDevAdminMode,
  isVerifiedAdmin,
  resolveLocalDevAdmin,
  setAdminMode,
  setVerifiedAdmin,
} from './admin';

describe('admin access gating', () => {
  beforeEach(() => {
    setVerifiedAdmin(false);
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    setVerifiedAdmin(false);
    vi.unstubAllGlobals();
  });

  it('defaults to non-admin with dev tools and admin mode disabled', () => {
    expect(isVerifiedAdmin()).toBe(false);
    expect(isDevToolsEnabled()).toBe(false);
    expect(isAdminMode()).toBe(false);
    expect(isLocalDevAdmin()).toBe(false);
    expect(isLocalDevAdminMode()).toBe(false);
  });

  it('ignores setAdminMode when the user is not a verified admin', () => {
    setAdminMode(true);
    expect(isVerifiedAdmin()).toBe(false);
    expect(isAdminMode()).toBe(false);
  });

  it('enables dev tools only when verified admin is set to true', () => {
    setVerifiedAdmin(true);
    expect(isVerifiedAdmin()).toBe(true);
    expect(isDevToolsEnabled()).toBe(true);
    expect(isLocalDevAdmin()).toBe(false);
    expect(isLocalDevAdminMode()).toBe(false);

    setVerifiedAdmin(false);
    expect(isVerifiedAdmin()).toBe(false);
    expect(isDevToolsEnabled()).toBe(false);
    expect(isAdminMode()).toBe(false);
  });

  it('resolves local dev admin strictly when both DEV and a localhost hostname are true', () => {
    expect(resolveLocalDevAdmin(true, 'localhost')).toBe(true);
    expect(resolveLocalDevAdmin(true, '127.0.0.1')).toBe(true);
    expect(resolveLocalDevAdmin(false, 'localhost')).toBe(false);
    expect(resolveLocalDevAdmin(true, 'lanternhood.workers.dev')).toBe(false);
    expect(resolveLocalDevAdmin(true, '')).toBe(false);
    expect(resolveLocalDevAdmin(true, undefined)).toBe(false);
  });

  it('auto-enables dev tools on localhost dev server while keeping Admin Mode off until toggled', () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('window', {
      location: { hostname: 'localhost' },
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => { storage.set(k, v); },
      },
      dispatchEvent: () => true,
      addEventListener: () => {},
      removeEventListener: () => {},
    });

    expect(isLocalDevAdmin()).toBe(true);
    expect(isVerifiedAdmin()).toBe(true);
    expect(isDevToolsEnabled()).toBe(true);
    expect(isAdminMode()).toBe(false);
    expect(isLocalDevAdminMode()).toBe(false);

    setAdminMode(true);
    expect(isAdminMode()).toBe(true);
    expect(isLocalDevAdminMode()).toBe(true);

    setAdminMode(false);
    expect(isAdminMode()).toBe(false);
    expect(isLocalDevAdminMode()).toBe(false);
  });
});
