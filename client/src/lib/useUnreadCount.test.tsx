import {act, renderHook} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {stubApi} from '../test/stubApi';
import {UNREAD_REFRESH_MS, useUnreadCount} from './useUnreadCount';

const COUNT = '/api/notifications/unread-count';

/** Lets time pass, and any answer that is waiting arrive. */
async function wait(ms = 0) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
}

/** Stubs the count with one the test can change. */
function stubCount() {
  const server = {unread: 0};
  const fetch = stubApi({[COUNT]: () => ({...server})});
  return {server, fetch};
}

async function renderCount() {
  const view = renderHook(() => useUnreadCount(), {wrapper: MemoryRouter});
  await wait();
  return view;
}

async function focusWindow() {
  window.dispatchEvent(new Event('focus'));
  await wait();
}

describe('useUnreadCount in a window left open (AC 27.4)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks again every 30 seconds', async () => {
    const {server, fetch} = stubCount();
    const {result} = await renderCount();
    expect(result.current).toBe(0);

    server.unread = 1;
    await wait(UNREAD_REFRESH_MS - 1);
    expect(fetch).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(result.current).toBe(1);

    server.unread = 2;
    await wait(UNREAD_REFRESH_MS);
    expect(result.current).toBe(2);
  });

  it('asks again when the window regains focus', async () => {
    const {server} = stubCount();
    const {result} = await renderCount();
    server.unread = 1;
    await focusWindow();
    expect(result.current).toBe(1);
  });

  it('counts a failed refresh as none', async () => {
    const {server} = stubCount();
    server.unread = 1;
    const {result} = await renderCount();
    expect(result.current).toBe(1);

    stubApi({});
    await wait(UNREAD_REFRESH_MS);
    expect(result.current).toBe(0);
  });

  it('stops asking once unmounted', async () => {
    const {fetch} = stubCount();
    const {unmount} = await renderCount();
    unmount();

    await focusWindow();
    await wait(UNREAD_REFRESH_MS * 3);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
