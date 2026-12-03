import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { getBalance, getVoteResults, readStore, seedData, updateStore } from './store.js';

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
let pool;
let ready;

function getPool() {
  const ssl = process.env.PGSSL === 'disable' ? false : process.env.PGSSL === 'require' ? { rejectUnauthorized: false } : true;
  if (!pool) pool = new Pool({ connectionString: databaseUrl, ssl, max: process.env.VERCEL ? 1 : 5 });
  return pool;
}

async function initializePostgres() {
  const db = getPool();
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id uuid PRIMARY KEY, full_name text NOT NULL, email text NOT NULL UNIQUE,
      password_hash text NOT NULL, password_salt text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash text NOT NULL UNIQUE, expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(), used_at timestamptz
    );
    CREATE INDEX IF NOT EXISTS password_reset_user_created_idx ON password_reset_tokens(user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS products (
      id text PRIMARY KEY, name text NOT NULL, price integer NOT NULL CHECK (price >= 0),
      bonus_votes integer NOT NULL CHECK (bonus_votes >= 0), active boolean NOT NULL DEFAULT true
    );
    CREATE TABLE IF NOT EXISTS voting_events (id text PRIMARY KEY, name text NOT NULL, status text NOT NULL, ends_at timestamptz);
    CREATE TABLE IF NOT EXISTS voting_categories (id text PRIMARY KEY, event_id text NOT NULL REFERENCES voting_events(id), name text NOT NULL);
    CREATE TABLE IF NOT EXISTS candidates (
      id text NOT NULL, category_id text NOT NULL REFERENCES voting_categories(id), name text NOT NULL,
      detail text NOT NULL DEFAULT '', emoji text NOT NULL DEFAULT '✳', base_votes integer NOT NULL DEFAULT 0,
      PRIMARY KEY (category_id, id)
    );
    CREATE TABLE IF NOT EXISTS orders (
      id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), product_id text NOT NULL REFERENCES products(id),
      gross_amount integer NOT NULL CHECK (gross_amount >= 0), bonus_votes integer NOT NULL CHECK (bonus_votes >= 0),
      payment_status text NOT NULL DEFAULT 'pending', snap_token text, snap_redirect_url text,
      midtrans_transaction_id text, created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz,
      received_at timestamptz, payment_payload jsonb
    );
    CREATE TABLE IF NOT EXISTS vote_ledger (
      id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), amount integer NOT NULL,
      entry_type text NOT NULL, reference_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (user_id, entry_type, reference_id)
    );
    CREATE TABLE IF NOT EXISTS votes (
      id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), category_id text NOT NULL,
      candidate_id text NOT NULL, amount integer NOT NULL CHECK (amount > 0), created_at timestamptz NOT NULL DEFAULT now(),
      FOREIGN KEY (category_id, candidate_id) REFERENCES candidates(category_id, id)
    );
    CREATE INDEX IF NOT EXISTS orders_user_created_idx ON orders(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS votes_candidate_idx ON votes(category_id, candidate_id);
  `);
  const seed = seedData;
  await db.query('INSERT INTO voting_events (id,name,status,ends_at) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING', [seed.event.id, seed.event.name, seed.event.status, seed.event.endsAt]);
  for (const product of seed.products) await db.query('INSERT INTO products (id,name,price,bonus_votes,active) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING', [product.id, product.name, product.price, product.bonusVotes, product.active]);
  for (const category of seed.categories) {
    await db.query('INSERT INTO voting_categories (id,event_id,name) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING', [category.id, seed.event.id, category.name]);
    for (const candidate of category.candidates) await db.query(
      'INSERT INTO candidates (id,category_id,name,detail,emoji,base_votes) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (category_id,id) DO NOTHING',
      [candidate.id, category.id, candidate.name, candidate.detail || '', candidate.emoji || '✳', candidate.votes],
    );
  }
}

export async function initializeRepository() {
  if (process.env.NODE_ENV === 'production' && !databaseUrl) throw new Error('DATABASE_URL wajib di production; backend menolak memakai penyimpanan JSON.');
  if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) throw new Error('SESSION_SECRET wajib di production.');
  if (process.env.NODE_ENV === 'production' && !process.env.APP_URL) throw new Error('APP_URL wajib di production untuk validasi Origin.');
  if (databaseUrl) {
    ready ||= initializePostgres();
    await ready;
  } else {
    readStore();
  }
}

function mapUser(row) {
  if (!row) return null;
  return { id: row.id, fullName: row.full_name, email: row.email, passwordHash: row.password_hash, passwordSalt: row.password_salt, createdAt: row.created_at };
}

function mapOrder(row) {
  if (!row) return null;
  return {
    id: row.id, userId: row.user_id, productId: row.product_id, productName: row.product_name,
    price: row.gross_amount, grossAmount: row.gross_amount, bonusVotes: row.bonus_votes, paymentStatus: row.payment_status,
    snapToken: row.snap_token, snapRedirectUrl: row.snap_redirect_url, midtransTransactionId: row.midtrans_transaction_id,
    createdAt: row.created_at, paidAt: row.paid_at, receivedAt: row.received_at,
  };
}

export async function findUserByEmail(email) {
  if (databaseUrl) return mapUser((await getPool().query('SELECT * FROM users WHERE email=$1', [email])).rows[0]);
  return readStore().users.find((user) => user.email === email) || null;
}

export async function findUserById(id) {
  if (databaseUrl) return mapUser((await getPool().query('SELECT * FROM users WHERE id=$1', [id])).rows[0]);
  return readStore().users.find((user) => user.id === id) || null;
}

export async function createUser({ fullName, email, passwordHash, passwordSalt }) {
  const user = { id: randomUUID(), fullName, email, passwordHash, passwordSalt, createdAt: new Date().toISOString() };
  if (databaseUrl) {
    const result = await getPool().query('INSERT INTO users (id,full_name,email,password_hash,password_salt) VALUES ($1,$2,$3,$4,$5) RETURNING *', [user.id, fullName, email, passwordHash, passwordSalt]);
    return mapUser(result.rows[0]);
  }
  updateStore((current) => ({ ...current, users: [...current.users, user] }));
  return user;
}

export async function createPasswordReset(email, tokenHash, expiresAt) {
  if (databaseUrl) {
    const db = getPool();
    const user = (await db.query('SELECT id FROM users WHERE email=$1', [email])).rows[0];
    if (!user) return false;
    const recent = (await db.query('SELECT created_at FROM password_reset_tokens WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [user.id])).rows[0];
    if (recent && Date.now() - new Date(recent.created_at).getTime() < 60_000) return false;
    await db.query('UPDATE password_reset_tokens SET used_at=COALESCE(used_at,now()) WHERE user_id=$1 AND used_at IS NULL', [user.id]);
    await db.query('INSERT INTO password_reset_tokens (id,user_id,token_hash,expires_at) VALUES ($1,$2,$3,$4)', [randomUUID(), user.id, tokenHash, expiresAt]);
    return true;
  }
  let created = false;
  updateStore((current) => {
    const user = current.users.find((item) => item.email === email);
    if (!user) return current;
    const resets = current.passwordResetTokens || [];
    const recent = resets.find((item) => item.userId === user.id && !item.usedAt);
    if (recent && Date.now() - new Date(recent.createdAt).getTime() < 60_000) return current;
    const now = new Date().toISOString();
    created = true;
    return {
      ...current,
      passwordResetTokens: [
        ...resets.filter((item) => item.userId !== user.id),
        { id: randomUUID(), userId: user.id, tokenHash, expiresAt, createdAt: now, usedAt: null },
      ],
    };
  });
  return created;
}

export async function consumePasswordReset(tokenHash, passwordHash, passwordSalt) {
  if (databaseUrl) {
    const db = getPool();
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const reset = (await client.query('SELECT id,user_id FROM password_reset_tokens WHERE token_hash=$1 AND used_at IS NULL AND expires_at>now() FOR UPDATE', [tokenHash])).rows[0];
      if (!reset) { await client.query('ROLLBACK'); return false; }
      await client.query('UPDATE users SET password_hash=$2,password_salt=$3 WHERE id=$1', [reset.user_id, passwordHash, passwordSalt]);
      await client.query('UPDATE password_reset_tokens SET used_at=now() WHERE user_id=$1 AND used_at IS NULL', [reset.user_id]);
      await client.query('COMMIT');
      return true;
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }
  let consumed = false;
  updateStore((current) => {
    const reset = (current.passwordResetTokens || []).find((item) => item.tokenHash === tokenHash && !item.usedAt && new Date(item.expiresAt).getTime() > Date.now());
    if (!reset) return current;
    const now = new Date().toISOString();
    consumed = true;
    return {
      ...current,
      users: current.users.map((user) => user.id === reset.userId ? { ...user, passwordHash, passwordSalt } : user),
      passwordResetTokens: current.passwordResetTokens.map((item) => item.userId === reset.userId ? { ...item, usedAt: now } : item),
    };
  });
  return consumed;
}

export async function listProducts() {
  if (databaseUrl) return (await getPool().query('SELECT id,name,price,bonus_votes AS "bonusVotes" FROM products WHERE active=true ORDER BY name')).rows;
  return readStore().products.filter((product) => product.active);
}

export async function getVoting() {
  if (!databaseUrl) {
    const store = readStore();
    return { event: store.event, categories: getVoteResults(store) };
  }
  const db = getPool();
  const [eventResult, categoryResult, candidateResult, voteResult] = await Promise.all([
    db.query('SELECT id,name,status,ends_at AS "endsAt" FROM voting_events ORDER BY ends_at DESC LIMIT 1'),
    db.query('SELECT id,name FROM voting_categories ORDER BY id'),
    db.query('SELECT id,category_id AS "categoryId",name,detail,emoji,base_votes AS "baseVotes" FROM candidates ORDER BY category_id,name'),
    db.query('SELECT category_id,candidate_id,SUM(amount)::int AS votes FROM votes GROUP BY category_id,candidate_id'),
  ]);
  const added = new Map(voteResult.rows.map((item) => [`${item.category_id}:${item.candidate_id}`, item.votes]));
  return {
    event: eventResult.rows[0] || null,
    categories: categoryResult.rows.map((category) => ({
      ...category,
      candidates: candidateResult.rows.filter((candidate) => candidate.categoryId === category.id).map((candidate) => ({
        id: candidate.id, name: candidate.name, detail: candidate.detail, emoji: candidate.emoji,
        votes: candidate.baseVotes + (added.get(`${category.id}:${candidate.id}`) || 0),
      })),
    })),
  };
}

export async function getMe(userId) {
  if (!databaseUrl) {
    const store = readStore();
    const user = store.users.find((item) => item.id === userId);
    const balance = store.ledger.filter((entry) => entry.userId === userId).reduce((sum, item) => sum + item.amount, 0);
    const orders = store.orders.filter((order) => order.userId === userId).map((order) => {
      const product = store.products.find((item) => item.id === order.productId);
      return { ...order, productName: product?.name || 'Produk SuaraKita', price: product?.price || 0 };
    }).reverse();
    return { user: user && { id: user.id, fullName: user.fullName, email: user.email }, availableVotes: balance, orders };
  }
  const db = getPool();
  const [userResult, balanceResult, ordersResult] = await Promise.all([
    db.query('SELECT id,full_name AS "fullName",email FROM users WHERE id=$1', [userId]),
    db.query('SELECT COALESCE(SUM(amount),0)::int AS balance FROM vote_ledger WHERE user_id=$1', [userId]),
    db.query('SELECT o.*,p.name AS product_name FROM orders o JOIN products p ON p.id=o.product_id WHERE o.user_id=$1 ORDER BY o.created_at DESC', [userId]),
  ]);
  return { user: userResult.rows[0] || null, availableVotes: balanceResult.rows[0]?.balance || 0, orders: ordersResult.rows.map(mapOrder) };
}

export async function createOrder(userId, productId) {
  const product = databaseUrl
    ? (await getPool().query('SELECT * FROM products WHERE id=$1 AND active=true', [productId])).rows[0]
    : readStore().products.find((item) => item.id === productId && item.active);
  if (!product) return null;
  const order = { id: randomUUID(), userId, productId, grossAmount: product.price, bonusVotes: databaseUrl ? product.bonus_votes : product.bonusVotes, paymentStatus: 'pending', snapToken: null, snapRedirectUrl: null, createdAt: new Date().toISOString(), paidAt: null, receivedAt: null };
  if (databaseUrl) {
    const row = (await getPool().query('INSERT INTO orders (id,user_id,product_id,gross_amount,bonus_votes,payment_status) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', [order.id, userId, productId, order.grossAmount, order.bonusVotes, order.paymentStatus])).rows[0];
    return { ...mapOrder({ ...row, product_name: product.name }), product: { id: product.id, name: product.name, price: product.price } };
  }
  updateStore((current) => ({ ...current, orders: [...current.orders, order] }));
  return { ...order, productName: product.name, price: product.price };
}

export async function saveSnap(orderId, token, redirectUrl) {
  if (databaseUrl) return (await getPool().query('UPDATE orders SET snap_token=$2,snap_redirect_url=$3 WHERE id=$1 RETURNING id', [orderId, token, redirectUrl])).rowCount > 0;
  let found = false;
  updateStore((current) => ({ ...current, orders: current.orders.map((order) => order.id === orderId ? (found = true, { ...order, snapToken: token, snapRedirectUrl: redirectUrl }) : order) }));
  return found;
}

export async function findOrder(orderId) {
  if (databaseUrl) {
    const row = (await getPool().query('SELECT o.*,p.name AS product_name FROM orders o JOIN products p ON p.id=o.product_id WHERE o.id=$1', [orderId])).rows[0];
    return mapOrder(row);
  }
  const store = readStore();
  const order = store.orders.find((item) => item.id === orderId);
  const product = store.products.find((item) => item.id === order?.productId);
  return order ? { ...order, productName: product?.name || 'Produk SuaraKita', price: product?.price || 0 } : null;
}

export async function updatePaymentStatus(orderId, status, transactionId, payload) {
  if (databaseUrl) {
    return (await getPool().query(`UPDATE orders SET
      payment_status=CASE WHEN payment_status='paid' AND $2 IN ('pending','expired','cancelled','denied') THEN payment_status ELSE $2 END,
      midtrans_transaction_id=COALESCE($3,midtrans_transaction_id), payment_payload=$4::jsonb,
      paid_at=CASE WHEN $2='paid' THEN COALESCE(paid_at,now()) ELSE paid_at END
      WHERE id=$1 RETURNING id,payment_status`, [orderId, status, transactionId || null, JSON.stringify(payload)])).rows[0] || null;
  }
  let updated = null;
  updateStore((current) => ({ ...current, orders: current.orders.map((order) => {
    if (order.id !== orderId) return order;
    const keepPaid = order.paymentStatus === 'paid' && ['pending', 'expired', 'cancelled', 'denied'].includes(status);
    updated = { ...order, paymentStatus: keepPaid ? order.paymentStatus : status, midtransTransactionId: transactionId || order.midtransTransactionId, paymentPayload: payload, paidAt: status === 'paid' ? order.paidAt || new Date().toISOString() : order.paidAt };
    return updated;
  }) }));
  return updated;
}

export async function markOrderReceived(userId, orderId) {
  if (databaseUrl) {
    const db = getPool();
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const order = (await client.query('SELECT * FROM orders WHERE id=$1 AND user_id=$2 FOR UPDATE', [orderId, userId])).rows[0];
      if (!order) { await client.query('ROLLBACK'); return { error: 'Pesanan tidak ditemukan.', status: 404 }; }
      if (order.received_at) { await client.query('COMMIT'); return { order: await findOrder(orderId), unchanged: true }; }
      if (order.payment_status !== 'paid') { await client.query('ROLLBACK'); return { error: 'Pesanan baru bisa diterima setelah pembayaran terkonfirmasi.', status: 409 }; }
      const receivedAt = new Date();
      await client.query('UPDATE orders SET received_at=$2 WHERE id=$1', [orderId, receivedAt]);
      await client.query('INSERT INTO vote_ledger (id,user_id,amount,entry_type,reference_id) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING', [randomUUID(), userId, order.bonus_votes, 'product_bonus', orderId]);
      await client.query('COMMIT');
      return { order: await findOrder(orderId), availableVotes: (await getMe(userId)).availableVotes };
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }
  let outcome;
  updateStore((current) => {
    const order = current.orders.find((item) => item.id === orderId && item.userId === userId);
    if (!order) { outcome = { error: 'Pesanan tidak ditemukan.', status: 404 }; return current; }
    if (order.receivedAt) { outcome = { order, unchanged: true }; return current; }
    if (order.paymentStatus !== 'paid') { outcome = { error: 'Pesanan baru bisa diterima setelah pembayaran terkonfirmasi.', status: 409 }; return current; }
    const receivedAt = new Date().toISOString();
    const updatedOrder = { ...order, receivedAt };
    const duplicate = current.ledger.some((entry) => entry.userId === userId && entry.type === 'product_bonus' && entry.referenceId === orderId);
    const ledger = duplicate ? current.ledger : [...current.ledger, { id: randomUUID(), userId, amount: order.bonusVotes, type: 'product_bonus', referenceId: orderId, createdAt: receivedAt }];
    outcome = { order: updatedOrder, availableVotes: ledger.filter((entry) => entry.userId === userId).reduce((sum, entry) => sum + entry.amount, 0) };
    return { ...current, orders: current.orders.map((item) => item.id === orderId ? updatedOrder : item), ledger };
  });
  return outcome;
}

export async function castVote(userId, categoryId, candidateId, amount) {
  if (databaseUrl) {
    const db = getPool();
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId]);
      const candidate = (await client.query(`SELECT c.id,ve.status,ve.ends_at FROM candidates c
        JOIN voting_categories vc ON vc.id=c.category_id
        JOIN voting_events ve ON ve.id=vc.event_id
        WHERE c.category_id=$1 AND c.id=$2`, [categoryId, candidateId])).rows[0];
      if (!candidate) { await client.query('ROLLBACK'); return { error: 'Kategori atau kandidat tidak ditemukan.', status: 404 }; }
      if (candidate.status !== 'open' || (candidate.ends_at && new Date(candidate.ends_at).getTime() <= Date.now())) {
        await client.query('ROLLBACK');
        return { error: 'Voting sudah ditutup.', status: 409 };
      }
      const balance = Number((await client.query('SELECT COALESCE(SUM(amount),0)::int AS balance FROM vote_ledger WHERE user_id=$1', [userId])).rows[0].balance);
      if (amount > balance) { await client.query('ROLLBACK'); return { error: 'Saldo suara tidak mencukupi.', status: 409, availableVotes: balance }; }
      const vote = { id: randomUUID(), categoryId, candidateId, amount };
      await client.query('INSERT INTO votes (id,user_id,category_id,candidate_id,amount) VALUES ($1,$2,$3,$4,$5)', [vote.id, userId, categoryId, candidateId, amount]);
      await client.query('INSERT INTO vote_ledger (id,user_id,amount,entry_type,reference_id) VALUES ($1,$2,$3,$4,$5)', [randomUUID(), userId, -amount, 'vote_cast', vote.id]);
      await client.query('COMMIT');
      return { vote, availableVotes: balance - amount };
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }
  let outcome;
  updateStore((current) => {
    if (current.event.status !== 'open' || (current.event.endsAt && new Date(current.event.endsAt).getTime() <= Date.now())) {
      outcome = { error: 'Voting sudah ditutup.', status: 409 };
      return current;
    }
    const valid = current.categories.some((category) => category.id === categoryId && category.candidates.some((candidate) => candidate.id === candidateId));
    if (!valid) { outcome = { error: 'Kategori atau kandidat tidak ditemukan.', status: 404 }; return current; }
    const balance = current.ledger.filter((entry) => entry.userId === userId).reduce((sum, item) => sum + item.amount, 0);
    if (amount > balance) { outcome = { error: 'Saldo suara tidak mencukupi.', status: 409, availableVotes: balance }; return current; }
    const vote = { id: randomUUID(), userId, categoryId, candidateId, amount, castAt: new Date().toISOString() };
    outcome = { vote, availableVotes: balance - amount };
    return { ...current, votes: [...current.votes, vote], ledger: [...current.ledger, { id: randomUUID(), userId, amount: -amount, type: 'vote_cast', referenceId: vote.id, createdAt: vote.castAt }] };
  });
  return outcome;
}
