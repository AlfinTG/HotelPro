const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let server;
let baseUrl;

describe('Auth API', () => {
  before(async () => {
    await h.connectTestDb();
    ({ server, baseUrl } = await h.startHttp());
  });
  after(async () => {
    await h.stopHttp(server);
    await h.disconnectTestDb();
  });
  beforeEach(async () => {
    await h.clearTestDb();
  });

  const reg = (overrides = {}) => ({
    name: 'Asha Verma',
    email: 'asha@test.hotelpro.demo',
    phone: '9000001111',
    password: 'Password@123',
    ...overrides,
  });

  test('register creates a guest account with a hashed password and returns a token', async () => {
    const res = await h.api(baseUrl, 'POST', '/api/auth/register', { body: reg() });
    assert.equal(res.status, 201);
    assert.equal(res.data.user.role, 'guest');
    assert.equal(res.data.user.email, 'asha@test.hotelpro.demo');
    assert.equal(res.data.user.passwordHash, undefined);
    assert.ok(res.data.token);

    const stored = await h.models.User.findOne({ email: 'asha@test.hotelpro.demo' }).select('+passwordHash');
    assert.ok(stored.passwordHash.startsWith('$2'));
    assert.notEqual(stored.passwordHash, 'Password@123');

    const me = await h.api(baseUrl, 'GET', '/api/auth/me', { token: res.data.token });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, 'asha@test.hotelpro.demo');
  });

  test('public registration always creates a guest, even if role fields are sent', async () => {
    const res = await h.api(baseUrl, 'POST', '/api/auth/register', {
      body: { ...reg(), role: 'admin', userType: 'admin', isAdmin: true, hotel: 'aaaaaaaaaaaaaaaaaaaaaaaa' },
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.user.role, 'guest');
    assert.equal(res.data.user.hotel, null);
  });

  test('duplicate email is rejected regardless of letter case', async () => {
    await h.api(baseUrl, 'POST', '/api/auth/register', { body: reg() });
    const dup = await h.api(baseUrl, 'POST', '/api/auth/register', { body: reg({ email: 'ASHA@Test.HotelPro.Demo' }) });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.code, 'EMAIL_TAKEN');
  });

  test('invalid registration input returns clear 400 errors', async () => {
    const short = await h.api(baseUrl, 'POST', '/api/auth/register', { body: reg({ password: 'short' }) });
    assert.equal(short.status, 400);
    assert.match(short.data.message, /8 characters/i);

    const badEmail = await h.api(baseUrl, 'POST', '/api/auth/register', { body: reg({ email: 'not-an-email' }) });
    assert.equal(badEmail.status, 400);

    const badPhone = await h.api(baseUrl, 'POST', '/api/auth/register', { body: reg({ phone: 'abc' }) });
    assert.equal(badPhone.status, 400);

    const noName = await h.api(baseUrl, 'POST', '/api/auth/register', { body: reg({ name: 'A' }) });
    assert.equal(noName.status, 400);
  });

  test('login succeeds with right password and fails generically with wrong credentials', async () => {
    await h.api(baseUrl, 'POST', '/api/auth/register', { body: reg() });
    const ok = await h.api(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'ASHA@test.hotelpro.demo', password: 'Password@123' },
    });
    assert.equal(ok.status, 200);
    assert.ok(ok.data.token);
    assert.equal(ok.data.user.passwordHash, undefined);

    const wrong = await h.api(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'asha@test.hotelpro.demo', password: 'WrongPassword@1' },
    });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.data.message, 'Invalid email or password.');

    const unknown = await h.api(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'nobody@test.hotelpro.demo', password: 'Password@123' },
    });
    assert.equal(unknown.status, 401);
    assert.equal(unknown.data.message, 'Invalid email or password.');
  });

  test('protected routes reject missing, malformed and invalid tokens', async () => {
    const none = await h.api(baseUrl, 'GET', '/api/auth/me');
    assert.equal(none.status, 401);
    const bad = await h.api(baseUrl, 'GET', '/api/auth/me', { token: 'not.a.token' });
    assert.equal(bad.status, 401);
    const bookings = await h.api(baseUrl, 'GET', '/api/bookings/mine');
    assert.equal(bookings.status, 401);
  });

  test('profile update and password change work and require the current password', async () => {
    const regRes = await h.api(baseUrl, 'POST', '/api/auth/register', { body: reg() });
    const token = regRes.data.token;

    const upd = await h.api(baseUrl, 'PUT', '/api/auth/me', {
      token,
      body: { name: 'Asha V.', phone: '9000002222' },
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.data.user.name, 'Asha V.');
    assert.equal(upd.data.user.phone, '9000002222');

    const wrong = await h.api(baseUrl, 'PUT', '/api/auth/me/password', {
      token,
      body: { currentPassword: 'Wrong@123', newPassword: 'NewPassword@456' },
    });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.data.code, 'WRONG_PASSWORD');

    const changed = await h.api(baseUrl, 'PUT', '/api/auth/me/password', {
      token,
      body: { currentPassword: 'Password@123', newPassword: 'NewPassword@456' },
    });
    assert.equal(changed.status, 200);

    const oldLogin = await h.api(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'asha@test.hotelpro.demo', password: 'Password@123' },
    });
    assert.equal(oldLogin.status, 401);
    const newLogin = await h.api(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'asha@test.hotelpro.demo', password: 'NewPassword@456' },
    });
    assert.equal(newLogin.status, 200);
  });

  test('deactivated accounts cannot log in or use an existing token', async () => {
    const { user, token, password } = await h.createUser({ email: 'paused@test.hotelpro.demo' });
    user.active = false;
    await user.save();

    const login = await h.api(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'paused@test.hotelpro.demo', password },
    });
    assert.equal(login.status, 403);
    assert.equal(login.data.code, 'ACCOUNT_INACTIVE');

    const me = await h.api(baseUrl, 'GET', '/api/auth/me', { token });
    assert.equal(me.status, 403);
  });
});
