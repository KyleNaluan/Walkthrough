import request from 'supertest';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {app} from '../src/app.js';
import * as storesDb from '../src/db/stores.js';
import {getUserById} from '../src/db/users.js';
import {signIn, signOut, verifyToken} from '../src/lib/auth.js';
import {asUser} from './helpers/auth.js';
import {users} from './helpers/users.js';

vi.mock('../src/db/stores.js');

describe('POST /api/auth/login', () => {
  it('returns a token and the user on success', async () => {
    vi.mocked(signIn).mockResolvedValueOnce({
      accessToken: 'access-token',
      expiresAt: 1_800_000_000,
      userId: users.inspector.id,
    });
    const res = await request(app)
      .post('/api/auth/login')
      .send({email: ' inspector1@walkthrough.test ', password: 'secret'});
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      token: 'access-token',
      expiresAt: 1_800_000_000,
      user: users.inspector,
    });
    expect(signIn).toHaveBeenLastCalledWith(
      'inspector1@walkthrough.test',
      'secret',
    );
  });

  it('refuses a wrong password or unknown email with one message', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({email: 'nobody@walkthrough.test', password: 'wrong'});
    expect(res.status).toBe(401);
    expect(res.body).toEqual({error: 'Email or password is incorrect'});
  });

  it('refuses an account with no app_user row with the same message', async () => {
    vi.mocked(signIn).mockResolvedValueOnce({
      accessToken: 'access-token',
      expiresAt: 1_800_000_000,
      userId: 'auth-user-without-app-user',
    });
    const res = await request(app)
      .post('/api/auth/login')
      .send({email: 'orphan@walkthrough.test', password: 'secret'});
    expect(res.status).toBe(401);
    expect(res.body).toEqual({error: 'Email or password is incorrect'});
  });

  it.each([
    [{email: '  ', password: 'secret'}, 'email', 'Email is required'],
    [{email: 'a@b.test', password: ''}, 'password', 'Password is required'],
    [{email: 'a@b.test'}, 'password', 'Password is required'],
  ])('refuses a blank field: %j', async (body, field, message) => {
    vi.mocked(signIn).mockClear();
    const res = await request(app).post('/api/auth/login').send(body);
    expect(res.status).toBe(400);
    expect(res.body.fields).toEqual({[field]: message});
    expect(signIn).not.toHaveBeenCalled();
  });
});

describe('login with malicious input (AC 1.7)', () => {
  it.each([
    "' OR 1=1 --",
    "inspector1@walkthrough.test' --",
    "'; DROP TABLE app_user; --",
  ])('refuses %j and returns no account data', async (email) => {
    vi.mocked(signIn).mockClear();
    const res = await request(app)
      .post('/api/auth/login')
      .send({email, password: 'anything'});
    expect(res.status).toBe(401);
    expect(res.body).toEqual({error: 'Email or password is incorrect'});
    // The text reaches Supabase Auth as a plain value, never as SQL.
    expect(signIn).toHaveBeenLastCalledWith(email, 'anything');
  });

  it('refuses an email that is not a string', async () => {
    vi.mocked(signIn).mockClear();
    const res = await request(app)
      .post('/api/auth/login')
      .send({email: {$ne: null}, password: 'anything'});
    expect(res.status).toBe(400);
    expect(res.body).not.toHaveProperty('user');
    expect(signIn).not.toHaveBeenCalled();
  });
});

describe('sign-up (AC 1.8)', () => {
  it.each(['/api/auth/signup', '/api/auth/register', '/api/users'])(
    'has no sign-up route at %s',
    async (path) => {
      const res = await request(app)
        .post(path)
        .send({email: 'new@walkthrough.test', password: 'secret'});
      expect(res.status).toBe(404);
      expect(res.body).toEqual({error: 'Not found'});
    },
  );
});

describe('POST /api/auth/logout', () => {
  it('revokes the token it was sent (AC 4.1)', async () => {
    const res = await request(app)
      .post('/api/auth/logout')
      .set(asUser('ownerA'));
    expect(res.status).toBe(204);
    expect(signOut).toHaveBeenCalledWith('test-ownerA');
  });

  it('refuses a request with no token and revokes nothing', async () => {
    vi.mocked(signOut).mockClear();
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(401);
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe('an expired token (story 31)', () => {
  // Supabase refuses an expired or revoked token, so verifyToken returns null.
  const expired = {Authorization: 'Bearer expired-token'};

  beforeEach(() => {
    vi.mocked(verifyToken).mockClear();
    vi.mocked(getUserById).mockClear();
  });

  it('refuses an expired token with "Not logged in" and returns nothing (AC 31.3)', async () => {
    const res = await request(app).get('/api/me').set(expired);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({error: 'Not logged in'});
    expect(verifyToken).toHaveBeenCalledWith('expired-token');
    expect(getUserById).not.toHaveBeenCalled();
  });

  it('refuses a change sent with an expired token and saves nothing (AC 31.3)', async () => {
    const res = await request(app).post('/api/stores').set(expired).send({
      name: 'Corner Deli',
      address: '1 Main St',
      ownerId: users.ownerB.id,
    });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({error: 'Not logged in'});
    expect(getUserById).not.toHaveBeenCalled();
    expect(storesDb.storeExists).not.toHaveBeenCalled();
    expect(storesDb.createStore).not.toHaveBeenCalled();
  });

  it('refuses a token after it was revoked (AC 31.3)', async () => {
    // What the idle timeout does: revoke, after which Supabase refuses it.
    await request(app).post('/api/auth/logout').set(asUser('ownerA'));
    expect(signOut).toHaveBeenCalledWith('test-ownerA');
    vi.mocked(verifyToken).mockResolvedValueOnce(null);
    const res = await request(app).get('/api/me').set(asUser('ownerA'));
    expect(res.status).toBe(401);
    expect(res.body).toEqual({error: 'Not logged in'});
  });
});

describe('GET /api/me', () => {
  it('returns the logged-in user', async () => {
    const res = await request(app).get('/api/me').set(asUser('ownerA'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual(users.ownerA);
  });

  it('refuses a request with no token', async () => {
    const res = await request(app).get('/api/me');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({error: 'Not logged in'});
  });
});
