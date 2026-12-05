import {AuthApiError} from '@supabase/supabase-js';
import {describe, expect, it, vi} from 'vitest';
import {getSupabaseAdmin} from '../src/lib/supabase.js';

// test/setup.ts mocks this module for the route tests; these test the real one.
const {verifyToken} =
  await vi.importActual<typeof import('../src/lib/auth.js')>(
    '../src/lib/auth.js',
  );

/** A fake Supabase client whose auth.getUser answers with `answer`. */
function fakeGetUser(answer: {data: {user: unknown}; error: unknown}) {
  const getUser = vi.fn(async () => answer);
  vi.mocked(getSupabaseAdmin).mockReturnValue({
    auth: {getUser},
  } as unknown as ReturnType<typeof getSupabaseAdmin>);
  return getUser;
}

describe('verifyToken (story 31)', () => {
  it('returns the user ID for a token Supabase accepts', async () => {
    const getUser = fakeGetUser({data: {user: {id: 'user-1'}}, error: null});
    expect(await verifyToken('good-token')).toBe('user-1');
    expect(getUser).toHaveBeenCalledWith('good-token');
  });

  it('treats a token Supabase reports as expired as not logged in (AC 31.3)', async () => {
    fakeGetUser({
      data: {user: null},
      error: new AuthApiError(
        'invalid JWT: unable to parse or verify signature, token has invalid claims: token is expired',
        403,
        'bad_jwt',
      ),
    });
    expect(await verifyToken('expired-token')).toBeNull();
  });

  it('treats a revoked token as not logged in (AC 31.3)', async () => {
    fakeGetUser({
      data: {user: null},
      error: new AuthApiError(
        'Session from session_id claim in JWT does not exist',
        403,
        'session_not_found',
      ),
    });
    expect(await verifyToken('revoked-token')).toBeNull();
  });
});
