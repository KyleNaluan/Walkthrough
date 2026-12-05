import {describe, expect, it, vi} from 'vitest';
import {owner} from '../test/users';
import {
  clearSession,
  markActive,
  readLastActive,
  readSession,
  writeSession,
} from './session';

const inAnHour = () => Math.floor(Date.now() / 1000) + 3600;

describe('session', () => {
  it('reads back what was written', () => {
    const session = {token: 't', expiresAt: inAnHour(), user: owner};
    writeSession(session);
    expect(readSession()).toEqual(session);
    clearSession();
    expect(readSession()).toBeNull();
  });

  it('ignores an expired token', () => {
    writeSession({token: 't', expiresAt: 1, user: owner});
    expect(readSession()).toBeNull();
  });

  it('ignores a malformed value', () => {
    sessionStorage.setItem('walkthrough.session', '{not json');
    expect(readSession()).toBeNull();
  });

  it('keeps the last activity time until the session is cleared (story 31)', () => {
    expect(readLastActive()).toBeNull();
    markActive(1_800_000_000_000);
    expect(readLastActive()).toBe(1_800_000_000_000);
    clearSession();
    expect(readLastActive()).toBeNull();
  });

  it('ignores a malformed last activity time (story 31)', () => {
    sessionStorage.setItem('walkthrough.lastActive', 'soon');
    expect(readLastActive()).toBeNull();
  });

  it('does not crash when sessionStorage throws', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    expect(() =>
      writeSession({token: 't', expiresAt: inAnHour(), user: owner}),
    ).not.toThrow();
    expect(readSession()).toBeNull();
    expect(() => markActive()).not.toThrow();
    expect(readLastActive()).toBeNull();
    expect(() => clearSession()).not.toThrow();
  });
});
