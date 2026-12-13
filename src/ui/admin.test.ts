import { beforeEach, describe, expect, it } from 'vitest';
import {
  isAdminMode,
  isDevToolsEnabled,
  isVerifiedAdmin,
  setAdminMode,
  setVerifiedAdmin,
} from './admin';

describe('admin access gating', () => {
  beforeEach(() => {
    setVerifiedAdmin(false);
  });

  it('defaults to non-admin with dev tools and admin mode disabled', () => {
    expect(isVerifiedAdmin()).toBe(false);
    expect(isDevToolsEnabled()).toBe(false);
    expect(isAdminMode()).toBe(false);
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

    setVerifiedAdmin(false);
    expect(isVerifiedAdmin()).toBe(false);
    expect(isDevToolsEnabled()).toBe(false);
    expect(isAdminMode()).toBe(false);
  });
});
