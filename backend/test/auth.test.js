import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {
  changePasswordHandler,
  hashPassword,
  loginHandler,
  meHandler,
  requireAuth,
  signAccessToken,
  verifyPassword,
} from '../src/auth.js';

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('hashPassword dan verifyPassword memvalidasi password benar, salah, dan hash rusak', () => {
  const hash = hashPassword('dummy-test-pass-123');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('dummy-test-pass-123', hash), true);
  assert.equal(verifyPassword('salahpassword', hash), false);
  assert.equal(verifyPassword('dummy-test-pass-123', 'invalid-hash'), false);
});

test('loginHandler mengembalikan access_token Bearer untuk kredensial valid', async () => {
  const passwordHash = hashPassword('dummy-test-pass-123');
  const mockDb = {
    async query() {
      return {
        rows: [
          {
            id: 1,
            username: 'admin_silungkang',
            nama: 'Staf Operasional Silungkang Musik',
            role: 'admin',
            password_hash: passwordHash,
            is_active: true,
          },
        ],
      };
    },
  };

  const res = createResponse();
  await loginHandler(mockDb)(
    { body: { username: 'admin_silungkang', password: 'dummy-test-pass-123' } },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'success');
  assert.equal(res.body.data.token_type, 'Bearer');
  assert.ok(res.body.data.access_token);
  assert.equal(res.body.data.user.username, 'admin_silungkang');
  assert.equal(res.body.data.user.role, 'admin');
});

test('loginHandler menolak password salah atau user nonaktif dengan 401', async () => {
  const passwordHash = hashPassword('dummy-test-pass-123');
  const mockDb = {
    async query() {
      return {
        rows: [
          {
            id: 1,
            username: 'admin_silungkang',
            nama: 'Staf',
            role: 'admin',
            password_hash: passwordHash,
            is_active: true,
          },
        ],
      };
    },
  };

  const resWrong = createResponse();
  await loginHandler(mockDb)(
    { body: { username: 'admin_silungkang', password: 'salah123' } },
    resWrong,
    (err) => {
      throw err;
    },
  );
  assert.equal(resWrong.statusCode, 401);
  assert.equal(resWrong.body.status, 'fail');

  const inactiveDb = {
    async query() {
      return {
        rows: [
          {
            id: 2,
            username: 'nonaktif',
            nama: 'Nonaktif',
            role: 'staff',
            password_hash: passwordHash,
            is_active: false,
          },
        ],
      };
    },
  };

  const resInactive = createResponse();
  await loginHandler(inactiveDb)(
    { body: { username: 'nonaktif', password: 'dummy-test-pass-123' } },
    resInactive,
    (err) => {
      throw err;
    },
  );
  assert.equal(resInactive.statusCode, 401);
});

test('requireAuth mengembalikan 401/403 sesuai kondisi token & role', () => {
  const prevAuthEnabled = process.env.AUTH_ENABLED;
  process.env.AUTH_ENABLED = 'true';

  try {
    const mw = requireAuth(['admin', 'staff']);

    const resMissing = createResponse();
    let called = false;
    mw({ headers: {} }, resMissing, () => {
      called = true;
    });
    assert.equal(called, false);
    assert.equal(resMissing.statusCode, 401);

    const resMalformed = createResponse();
    mw({ headers: { authorization: 'Basic abc' } }, resMalformed, () => {
      called = true;
    });
    assert.equal(resMalformed.statusCode, 401);

    const resInvalid = createResponse();
    mw({ headers: { authorization: 'Bearer invalid.token.here' } }, resInvalid, () => {
      called = true;
    });
    assert.equal(resInvalid.statusCode, 401);

    const customerToken = jwt.sign(
      { sub: '99', username: 'tamu', nama: 'Tamu', role: 'customer' },
      process.env.JWT_SECRET?.trim() || 'dev-only-silungkang-jwt-secret',
      { expiresIn: '1h' },
    );
    const resForbidden = createResponse();
    mw({ headers: { authorization: `Bearer ${customerToken}` } }, resForbidden, () => {
      called = true;
    });
    assert.equal(called, false);
    assert.equal(resForbidden.statusCode, 403);

    const validToken = signAccessToken({
      id: 1,
      username: 'admin_silungkang',
      nama: 'Staf Operasional',
      role: 'admin',
    });
    const reqValid = { headers: { authorization: `Bearer ${validToken}` } };
    const resValid = createResponse();
    let nextCalled = false;
    mw(reqValid, resValid, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(reqValid.user.username, 'admin_silungkang');
    assert.equal(reqValid.user.role, 'admin');

    process.env.AUTH_ENABLED = 'false';
    const reqBypass = { headers: {} };
    let bypassNext = false;
    mw(reqBypass, createResponse(), () => {
      bypassNext = true;
    });
    assert.equal(bypassNext, true);
    assert.equal(reqBypass.user.username, 'dev_bypass');
  } finally {
    if (prevAuthEnabled === undefined) delete process.env.AUTH_ENABLED;
    else process.env.AUTH_ENABLED = prevAuthEnabled;
  }
});

test('meHandler mengembalikan profil aktif atau 401 jika tidak ditemukan', async () => {
  const activeDb = {
    async query() {
      return {
        rows: [
          {
            id: 1,
            username: 'admin_silungkang',
            nama: 'Staf Operasional Silungkang Musik',
            role: 'admin',
            is_active: true,
          },
        ],
      };
    },
  };

  const resOk = createResponse();
  await meHandler(activeDb)({ user: { id: 1 } }, resOk, (err) => {
    throw err;
  });
  assert.equal(resOk.statusCode, 200);
  assert.equal(resOk.body.data.username, 'admin_silungkang');

  const emptyDb = { async query() { return { rows: [] }; } };
  const resMissing = createResponse();
  await meHandler(emptyDb)({ user: { id: 999 } }, resMissing, (err) => {
    throw err;
  });
  assert.equal(resMissing.statusCode, 401);
});

test('changePasswordHandler menolak password lama salah/sama dan menyimpan hash baru jika valid', async () => {
  const initialHash = hashPassword('dummy-test-pass-123');
  let storedHash = initialHash;

  const mockDb = {
    async query(sql, params) {
      if (sql.includes('SELECT id, password_hash')) {
        return {
          rows: [{ id: 1, password_hash: storedHash, is_active: true }],
        };
      }
      if (sql.includes('UPDATE users')) {
        storedHash = params[0];
        return { rows: [] };
      }
      return { rows: [] };
    },
  };

  const resWrong = createResponse();
  await changePasswordHandler(mockDb)(
    {
      user: { id: 1 },
      body: { current_password: 'salahpassword', new_password: 'baruPassword1', confirm_password: 'baruPassword1' },
    },
    resWrong,
    (err) => {
      throw err;
    },
  );
  assert.equal(resWrong.statusCode, 400);
  assert.equal(storedHash, initialHash);

  const resSame = createResponse();
  await changePasswordHandler(mockDb)(
    {
      user: { id: 1 },
      body: { current_password: 'dummy-test-pass-123', new_password: 'dummy-test-pass-123', confirm_password: 'dummy-test-pass-123' },
    },
    resSame,
    (err) => {
      throw err;
    },
  );
  assert.equal(resSame.statusCode, 400);
  assert.equal(storedHash, initialHash);

  const resOk = createResponse();
  await changePasswordHandler(mockDb)(
    {
      user: { id: 1 },
      body: { current_password: 'dummy-test-pass-123', new_password: 'passwordBaru26', confirm_password: 'passwordBaru26' },
    },
    resOk,
    (err) => {
      throw err;
    },
  );
  assert.equal(resOk.statusCode, 200);
  assert.equal(resOk.body.status, 'success');
  assert.notEqual(storedHash, initialHash);
  assert.equal(verifyPassword('passwordBaru26', storedHash), true);
  assert.equal(verifyPassword('dummy-test-pass-123', storedHash), false);
});
