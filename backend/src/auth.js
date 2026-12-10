import crypto from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import pool from './db.js';
import { fail, ok, run, validate } from './middleware.js';
import { changePasswordSchema, loginSchema } from './schemas.js';

const DEV_FALLBACK_SECRET = 'dev-only-silungkang-jwt-secret';
const DEFAULT_ALLOWED_ROLES = ['admin', 'staff'];

export function isAuthEnabled() {
  return process.env.AUTH_ENABLED !== 'false';
}

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production' && isAuthEnabled()) {
    throw new Error('JWT_SECRET wajib disetel pada environment produksi');
  }
  return DEV_FALLBACK_SECRET;
}

export function getJwtExpiresIn() {
  return process.env.JWT_EXPIRES_IN?.trim() || '12h';
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;

  try {
    const expected = Buffer.from(hexHash, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user.id),
      username: user.username,
      nama: user.nama,
      role: user.role,
    },
    getJwtSecret(),
    { expiresIn: getJwtExpiresIn() },
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, getJwtSecret());
}

/**
 * Middleware otorisasi JWT untuk endpoint admin/staf.
 */
export function requireAuth(allowedRoles = DEFAULT_ALLOWED_ROLES) {
  return (req, res, next) => {
    if (!isAuthEnabled()) {
      req.user = {
        id: 0,
        username: 'dev_bypass',
        nama: 'Mode Pengembangan',
        role: 'admin',
      };
      return next();
    }

    const header = req.headers?.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) {
      return fail(res, 401, 'Autentikasi diperlukan. Silakan login terlebih dahulu.');
    }

    try {
      const payload = verifyAccessToken(match[1].trim());
      if (!allowedRoles.includes(payload.role)) {
        return fail(res, 403, 'Anda tidak memiliki izin untuk mengakses resource ini.');
      }
      req.user = {
        id: Number(payload.sub) || payload.sub,
        username: payload.username,
        nama: payload.nama,
        role: payload.role,
      };
      return next();
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        return fail(res, 401, 'Sesi login telah berakhir. Silakan login kembali.');
      }
      return fail(res, 401, 'Token autentikasi tidak valid.');
    }
  };
}

export function loginHandler(db = pool) {
  return run(async (req, res) => {
    const { username, password } = req.body;
    const { rows } = await db.query(
      `SELECT id, username, nama, role, password_hash, is_active
       FROM users
       WHERE LOWER(username) = LOWER($1)
       LIMIT 1`,
      [username],
    );

    const user = rows[0];
    if (!user || !user.is_active || !verifyPassword(password, user.password_hash)) {
      return fail(res, 401, 'Username atau password salah');
    }

    const accessToken = signAccessToken(user);
    return ok(res, 'Login berhasil', {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: getJwtExpiresIn(),
      user: {
        id: user.id,
        username: user.username,
        nama: user.nama,
        role: user.role,
      },
    });
  });
}

export function meHandler(db = pool) {
  return run(async (req, res) => {
    if (!req.user) {
      return fail(res, 401, 'Autentikasi diperlukan');
    }
    if (req.user.id === 0) {
      return ok(res, 'Profil pengguna berhasil diambil', req.user);
    }

    const { rows } = await db.query(
      `SELECT id, username, nama, role, is_active
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [req.user.id],
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return fail(res, 401, 'Akun pengguna tidak aktif atau tidak ditemukan');
    }

    return ok(res, 'Profil pengguna berhasil diambil', {
      id: user.id,
      username: user.username,
      nama: user.nama,
      role: user.role,
    });
  });
}

export function logoutHandler() {
  return run(async (req, res) => ok(res, 'Logout berhasil', null));
}

export function changePasswordHandler(db = pool) {
  return run(async (req, res) => {
    if (!req.user) {
      return fail(res, 401, 'Autentikasi diperlukan');
    }
    if (req.user.id === 0) {
      return fail(res, 400, 'Mode pengembangan tidak mendukung perubahan kata sandi');
    }

    const {
      current_password: currentPassword,
      new_password: newPassword,
    } = req.body;
    const { rows } = await db.query(
      `SELECT id, password_hash, is_active
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [req.user.id],
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return fail(res, 401, 'Akun pengguna tidak aktif atau tidak ditemukan');
    }

    if (!verifyPassword(currentPassword, user.password_hash)) {
      return fail(res, 400, 'Kata sandi saat ini salah');
    }

    if (newPassword === currentPassword) {
      return fail(res, 400, 'Kata sandi baru harus berbeda dari kata sandi saat ini');
    }

    const newHash = hashPassword(newPassword);
    await db.query(
      `UPDATE users
       SET password_hash = $1, updated_at = NOW()
       WHERE id = $2`,
      [newHash, user.id],
    );

    return ok(res, 'Kata sandi berhasil diperbarui', null);
  });
}

const router = express.Router();
router.post('/login', validate(loginSchema, 'body'), loginHandler());
router.get('/me', requireAuth(), meHandler());
router.patch('/change-password', requireAuth(), validate(changePasswordSchema, 'body'), changePasswordHandler());
router.post('/logout', requireAuth(), logoutHandler());

export default router;
