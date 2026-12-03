import http from 'node:http';
import path from 'node:path';
import { createHash, createHmac, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  castVote, consumePasswordReset, createOrder, createPasswordReset, createUser, findOrder, findUserByEmail, findUserById,
  getMe, getVoting, initializeRepository, listProducts, markOrderReceived, saveSnap,
  updatePaymentStatus,
} from './repository.js';

const scrypt = promisify(scryptCallback);
const host = '127.0.0.1';
const port = Number(process.env.API_PORT || 3002);
const sessionCookie = 'suarakita_session';
const sandboxSnapUrl = 'https://app.sandbox.midtrans.com/snap/snap.js';
const sandboxApiUrl = 'https://app.sandbox.midtrans.com/snap/v1/transactions';
let repositoryReady;

function json(response, status, data, headers = {}) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  response.end(JSON.stringify(data));
}

async function readBody(request) {
  if (request.body && typeof request.body === 'object') return request.body;
  if (typeof request.body === 'string') {
    try { return JSON.parse(request.body); } catch { throw Object.assign(new Error('Format JSON tidak valid.'), { status: 400 }); }
  }
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 32_768) throw Object.assign(new Error('Ukuran request terlalu besar.'), { status: 413 });
  }
  if (!body) return {};
  try { return JSON.parse(body); } catch { throw Object.assign(new Error('Format JSON tidak valid.'), { status: 400 }); }
}

function cookies(request) {
  return Object.fromEntries((request.headers.cookie || '').split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
    const index = part.indexOf('=');
    return [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
  }));
}

function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET wajib di production.');
  return 'local-only-change-this-session-secret';
}

function signSession(userId) {
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })).toString('base64url');
  const signature = createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

async function currentUser(request) {
  const token = cookies(request)[sessionCookie];
  if (!token) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;
  const expected = createHmac('sha256', sessionSecret()).update(payload).digest();
  let received;
  try { received = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (received.length !== expected.length || !timingSafeEqual(expected, received)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!session.sub || session.exp < Date.now()) return null;
    const user = await findUserById(session.sub);
    return user ? { id: user.id, fullName: user.fullName, email: user.email } : null;
  } catch { return null; }
}

function sessionCookieHeader(userId) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${sessionCookie}=${encodeURIComponent(signSession(userId))}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800${secure}`;
}

function expiredCookieHeader() {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${sessionCookie}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`;
}

function safeUser(user) { return { id: user.id, fullName: user.fullName, email: user.email }; }

async function passwordDigest(password, salt) {
  return (await scrypt(password, salt, 64)).toString('hex');
}

async function sendPasswordResetEmail(to, resetUrl) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject: 'Reset password SuaraKita',
      html: `<p>Kami menerima permintaan untuk mengatur ulang password akun SuaraKita.</p><p><a href="${resetUrl}">Atur ulang password</a></p><p>Tautan ini berlaku 30 menit dan hanya dapat digunakan sekali. Jika kamu tidak meminta reset password, abaikan email ini.</p>`,
      text: `Atur ulang password SuaraKita melalui tautan berikut (berlaku 30 menit): ${resetUrl}. Jika kamu tidak meminta reset password, abaikan email ini.`,
    }),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    console.error('Password reset email delivery failed:', response.status, result.message || result.name || 'provider error');
    throw Object.assign(new Error('Email reset password gagal dikirim.'), { status: 502 });
  }
}

function validEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }

async function createSnap(order, user, request) {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey || !process.env.MIDTRANS_CLIENT_KEY || !process.env.MIDTRANS_SIGNATURE_KEY) {
    throw Object.assign(new Error('Konfigurasi pembayaran belum lengkap. Hubungi admin.'), { status: 503 });
  }
  const requestOrigin = request.headers.origin;
  const localOrigin = process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(requestOrigin || '') ? requestOrigin : '';
  const finishOrigin = localOrigin || process.env.APP_URL || 'http://localhost:5173';
  const response = await fetch(sandboxApiUrl, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`,
    },
    body: JSON.stringify({
      transaction_details: { order_id: order.id, gross_amount: order.grossAmount },
      item_details: [{ id: order.productId, price: order.grossAmount, quantity: 1, name: order.productName.slice(0, 50) }],
      customer_details: { first_name: user.fullName.slice(0, 50), email: user.email },
      callbacks: { finish: `${finishOrigin}/?payment=finish` },
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.token || !result.redirect_url) {
    throw Object.assign(new Error(result.error_messages?.join(' ') || 'Midtrans gagal membuat transaksi.'), { status: 502 });
  }
  await saveSnap(order.id, result.token, result.redirect_url);
  return { token: result.token, redirectUrl: result.redirect_url };
}

function verifyMidtransSignature(notification) {
  const secret = process.env.MIDTRANS_SIGNATURE_KEY;
  if (!secret || !notification.order_id || !notification.status_code || !notification.gross_amount || !notification.signature_key) return false;
  const calculated = createHash('sha512').update(`${notification.order_id}${notification.status_code}${notification.gross_amount}${secret}`).digest();
  let received;
  try { received = Buffer.from(notification.signature_key, 'hex'); } catch { return false; }
  return received.length === calculated.length && timingSafeEqual(received, calculated);
}

function paymentStatus(notification) {
  if (notification.status_code === '200' && notification.transaction_status === 'settlement') return 'paid';
  if (notification.status_code === '200' && notification.transaction_status === 'capture' && (!notification.fraud_status || notification.fraud_status === 'accept')) return 'paid';
  if (notification.transaction_status === 'expire') return 'expired';
  if (notification.transaction_status === 'cancel') return 'cancelled';
  if (notification.transaction_status === 'deny') return 'denied';
  if (notification.transaction_status === 'refund' || notification.transaction_status === 'partial_refund') return 'refunded';
  return 'pending';
}

export async function handleRequest(request, response) {
  try {
    repositoryReady ||= initializeRepository();
    await repositoryReady;
    const url = new URL(request.url, `http://${host}:${port}`);
    const method = request.method;
    const webhookRequest = method === 'POST' && url.pathname === '/api/payments/midtrans/notification';
    if (process.env.NODE_ENV === 'production' && ['POST', 'PATCH', 'DELETE'].includes(method) && !webhookRequest) {
      const expectedOrigin = process.env.APP_URL ? new URL(process.env.APP_URL).origin : '';
      if (!request.headers.origin || !expectedOrigin || request.headers.origin !== expectedOrigin) return json(response, 403, { error: 'Origin tidak diizinkan.' });
    }

    if (method === 'GET' && url.pathname === '/api/health') return json(response, 200, { ok: true, service: 'suarakita-voting', database: process.env.DATABASE_URL ? 'postgresql' : 'local-json', paymentMode: 'midtrans-sandbox' });
    if (method === 'GET' && url.pathname === '/api/config') return json(response, 200, { midtransEnabled: Boolean(process.env.MIDTRANS_CLIENT_KEY && process.env.MIDTRANS_SERVER_KEY && process.env.MIDTRANS_SIGNATURE_KEY), midtransClientKey: process.env.MIDTRANS_CLIENT_KEY || '', snapJsUrl: sandboxSnapUrl, sandbox: true });

    if (method === 'POST' && url.pathname === '/api/auth/register') {
      const body = await readBody(request);
      const fullName = String(body.fullName || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (fullName.length < 2 || fullName.length > 80) return json(response, 400, { error: 'Nama harus terdiri dari 2–80 karakter.' });
      if (!validEmail(email) || email.length > 254) return json(response, 400, { error: 'Format email tidak valid.' });
      if (password.length < 8 || password.length > 128) return json(response, 400, { error: 'Password harus terdiri dari 8–128 karakter.' });
      if (await findUserByEmail(email)) return json(response, 409, { error: 'Email sudah terdaftar. Silakan masuk.' });
      const salt = randomBytes(16).toString('hex');
      const passwordHash = await passwordDigest(password, salt);
      try {
        const user = await createUser({ fullName, email, passwordHash, passwordSalt: salt });
        return json(response, 201, { user: safeUser(user) }, { 'Set-Cookie': sessionCookieHeader(user.id) });
      } catch (error) {
        if (error.code === '23505') return json(response, 409, { error: 'Email sudah terdaftar. Silakan masuk.' });
        throw error;
      }
    }

    if (method === 'POST' && url.pathname === '/api/auth/forgot-password') {
      if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
        return json(response, 503, { error: 'Layanan reset password belum dikonfigurasi. Hubungi admin.' });
      }
      const body = await readBody(request);
      const email = String(body.email || '').trim().toLowerCase();
      const genericMessage = 'Jika email terdaftar, tautan reset password akan dikirim.';
      if (!validEmail(email) || email.length > 254) return json(response, 200, { message: genericMessage });

      const token = randomBytes(32).toString('base64url');
      const tokenHash = createHash('sha256').update(token).digest('hex');
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      const resetCreated = await createPasswordReset(email, tokenHash, expiresAt);
      if (resetCreated) {
        const appOrigin = process.env.APP_URL || request.headers.origin;
        const resetUrl = new URL('/', appOrigin);
        resetUrl.searchParams.set('reset', token);
        try { await sendPasswordResetEmail(email, resetUrl.toString()); }
        catch { /* Return the same response for all addresses to avoid account discovery. */ }
      }
      return json(response, 200, { message: genericMessage });
    }

    if (method === 'POST' && url.pathname === '/api/auth/reset-password') {
      const body = await readBody(request);
      const token = String(body.token || '');
      const password = String(body.password || '');
      if (password.length < 8 || password.length > 128) return json(response, 400, { error: 'Password harus terdiri dari 8–128 karakter.' });
      if (token.length < 32 || token.length > 128) return json(response, 400, { error: 'Tautan reset tidak valid atau kedaluwarsa. Minta tautan baru.' });
      const tokenHash = createHash('sha256').update(token).digest('hex');
      const salt = randomBytes(16).toString('hex');
      const passwordHash = await passwordDigest(password, salt);
      const reset = await consumePasswordReset(tokenHash, passwordHash, salt);
      if (!reset) return json(response, 400, { error: 'Tautan reset tidak valid atau kedaluwarsa. Minta tautan baru.' });
      return json(response, 200, { message: 'Password berhasil diatur ulang. Silakan masuk kembali.' }, { 'Set-Cookie': expiredCookieHeader() });
    }

    if (method === 'POST' && url.pathname === '/api/auth/login') {
      const body = await readBody(request);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const user = await findUserByEmail(email);
      const candidateHash = user ? await passwordDigest(password, user.passwordSalt) : await passwordDigest(password || 'invalid', 'suarakita-invalid-user-salt');
      const storedHash = user?.passwordHash || '0'.repeat(candidateHash.length);
      const candidateBuffer = Buffer.from(candidateHash, 'hex');
      const storedBuffer = Buffer.from(storedHash, 'hex');
      if (!user || storedBuffer.length !== candidateBuffer.length || !timingSafeEqual(storedBuffer, candidateBuffer)) return json(response, 401, { error: 'Email atau password salah.' });
      return json(response, 200, { user: safeUser(user) }, { 'Set-Cookie': sessionCookieHeader(user.id) });
    }

    if (method === 'POST' && url.pathname === '/api/auth/logout') return json(response, 200, { ok: true }, { 'Set-Cookie': expiredCookieHeader() });
    if (method === 'GET' && url.pathname === '/api/auth/me') return json(response, 200, { user: await currentUser(request) });
    if (method === 'GET' && url.pathname === '/api/products') return json(response, 200, await listProducts());
    if (method === 'GET' && url.pathname === '/api/voting') return json(response, 200, await getVoting());

    const user = await currentUser(request);
    if (method === 'GET' && url.pathname === '/api/me') {
      if (!user) return json(response, 401, { error: 'Silakan masuk untuk membuka dompet suara.' });
      return json(response, 200, await getMe(user.id));
    }

    if (method === 'POST' && url.pathname === '/api/orders') {
      if (!user) return json(response, 401, { error: 'Silakan masuk sebelum membuat pesanan.' });
      if (!process.env.MIDTRANS_SERVER_KEY || !process.env.MIDTRANS_CLIENT_KEY || !process.env.MIDTRANS_SIGNATURE_KEY) return json(response, 503, { error: 'Konfigurasi pembayaran belum lengkap. Hubungi admin.' });
      const body = await readBody(request);
      const order = await createOrder(user.id, String(body.productId || ''));
      if (!order) return json(response, 404, { error: 'Produk tidak ditemukan.' });
      try {
        const snap = await createSnap(order, user, request);
        return json(response, 201, { order: { id: order.id, productName: order.productName, price: order.grossAmount, bonusVotes: order.bonusVotes, paymentStatus: order.paymentStatus }, ...snap });
      } catch (error) {
        await updatePaymentStatus(order.id, 'cancelled', null, { integrationError: error.message });
        throw error;
      }
    }

    const orderMatch = url.pathname.match(/^\/api\/orders\/([^/]+)$/);
    if (method === 'GET' && orderMatch) {
      if (!user) return json(response, 401, { error: 'Silakan masuk.' });
      const order = await findOrder(decodeURIComponent(orderMatch[1]));
      if (!order || order.userId !== user.id) return json(response, 404, { error: 'Pesanan tidak ditemukan.' });
      return json(response, 200, order);
    }

    const receiveMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/receive$/);
    if (method === 'PATCH' && receiveMatch) {
      if (!user) return json(response, 401, { error: 'Silakan masuk.' });
      const outcome = await markOrderReceived(user.id, decodeURIComponent(receiveMatch[1]));
      if (outcome.error) return json(response, outcome.status, { error: outcome.error });
      return json(response, 200, outcome);
    }

    if (method === 'POST' && url.pathname === '/api/votes') {
      if (!user) return json(response, 401, { error: 'Silakan masuk sebelum memilih.' });
      const body = await readBody(request);
      const amount = Number(body.amount);
      if (!Number.isSafeInteger(amount) || amount < 1) return json(response, 400, { error: 'Jumlah suara harus bilangan bulat positif.' });
      const outcome = await castVote(user.id, String(body.categoryId || ''), String(body.candidateId || ''), amount);
      if (outcome.error) return json(response, outcome.status, outcome);
      return json(response, 201, outcome);
    }

    if (method === 'POST' && url.pathname === '/api/payments/midtrans/notification') {
      const notification = await readBody(request);
      if (!verifyMidtransSignature(notification)) return json(response, 401, { error: 'Signature not valid.' });
      const order = await findOrder(notification.order_id);
      if (!order) return json(response, 404, { error: 'Pesanan tidak ditemukan.' });
      if (Number(notification.gross_amount) !== Number(order.grossAmount)) return json(response, 400, { error: 'Nilai pembayaran tidak sesuai pesanan.' });
      const status = paymentStatus(notification);
      await updatePaymentStatus(order.id, status, notification.transaction_id, notification);
      return json(response, 200, { ok: true });
    }

    return json(response, 404, { error: 'Endpoint tidak ditemukan.' });
  } catch (error) {
    return json(response, error.status || 500, { error: error.message || 'Terjadi kesalahan server.' });
  }
}

const runningFile = process.argv[1] ? path.resolve(fileURLToPath(import.meta.url)).toLowerCase() === path.resolve(process.argv[1]).toLowerCase() : false;
if (runningFile) {
  const server = http.createServer(handleRequest);
  server.listen(port, host, () => console.log(`SuaraKita API berjalan di http://${host}:${port}`));
}
