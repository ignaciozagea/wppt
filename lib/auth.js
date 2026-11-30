import { adminCount } from './db.js';
import { cookie, isSecure, redirect } from './http.js';

const enc = new TextEncoder();
const ITERATIONS = 100000; // máximo admitido por Cloudflare Workers
const SESSION_DAYS = 30;

const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const toHex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${toB64(salt)}$${toB64(hash)}`;
}

export async function verifyPassword(password, stored) {
  const [alg, iterations, salt, hash] = String(stored).split('$');
  if (alg !== 'pbkdf2') return false;
  const got = await pbkdf2(password, fromB64(salt), Number(iterations));
  const expected = fromB64(hash);
  if (got.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ expected[i];
  return diff === 0;
}

async function sha256(text) {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

/** Crea una sesión y devuelve la cabecera Set-Cookie. */
export async function startSession(ctx, adminId) {
  const db = ctx.env.DB;
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const now = Date.now();
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    db.prepare('INSERT INTO sessions (token_hash, admin_id, expires_at) VALUES (?, ?, ?)')
      .bind(await sha256(token), adminId, now + SESSION_DAYS * 86400000),
  ]);
  return cookie('wppt_session', token, { maxAge: SESSION_DAYS * 86400, secure: isSecure(ctx) });
}

export async function loadSession(db, token) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return db.prepare(
    `SELECT a.id, a.username FROM sessions s JOIN admins a ON a.id = s.admin_id
     WHERE s.token_hash = ? AND s.expires_at > ?`
  ).bind(await sha256(token), Date.now()).first();
}

export async function endSession(ctx) {
  const token = ctx.data.cookies.wppt_session;
  if (token) {
    await ctx.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  }
  return cookie('wppt_session', '', { maxAge: 0, secure: isSecure(ctx) });
}

/** Devuelve una redirección si no hay administrador con sesión; null si todo está bien. */
export async function requireAdmin(ctx) {
  if (ctx.data.admin) return null;
  const n = await adminCount(ctx.env.DB);
  return redirect(ctx, n === 0 ? '/admin/setup' : '/admin/login');
}
