import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = path.dirname(fileURLToPath(import.meta.url));
const storePath = path.join(directory, 'data', 'store.json');
const seed = {
  event: { id: 'local-faves-2026', name: 'Surabaya Local Faves', status: 'open', endsAt: '2026-12-20T23:59:00+07:00' },
  products: [{ id: 'inlife-tote', name: 'InLife tote bag', price: 65000, bonusVotes: 2, active: true }],
  categories: [
    { id: 'hangout', name: 'Tempat hangout', candidates: [{ id: 'kopi', name: 'Kopi & Taman', detail: 'Ngopi santai, suasana hijau', emoji: '☕', votes: 482 }, { id: 'ruang', name: 'Ruang Tengah', detail: 'Tempat ketemu teman baru', emoji: '🪴', votes: 391 }, { id: 'senja', name: 'Senja di Kota', detail: 'Spot sore dengan view kota', emoji: '🌇', votes: 411 }] },
    { id: 'activity', name: 'Aktivitas', candidates: [{ id: 'pagi', name: 'Sunday Morning Ride', detail: 'Gowes bareng keliling kota', emoji: '🚲', votes: 314 }, { id: 'pottery', name: 'Pottery & Chill', detail: 'Bikin keramik sambil santai', emoji: '🏺', votes: 287 }, { id: 'run', name: 'Sunset Fun Run', detail: 'Lari sore bareng komunitas', emoji: '🏃', votes: 263 }] },
    { id: 'community', name: 'Komunitas', candidates: [{ id: 'baca', name: 'Baca Bareng Sby', detail: 'Bertukar cerita lewat buku', emoji: '📚', votes: 220 }, { id: 'musik', name: 'Ruang Musik Lokal', detail: 'Panggung untuk talenta lokal', emoji: '🎸', votes: 191 }, { id: 'hijau', name: 'Surabaya Lebih Hijau', detail: 'Aksi kecil untuk kota kita', emoji: '🌱', votes: 172 }] },
  ],
  users: [],
  passwordResetTokens: [],
  orders: [],
  ledger: [],
  votes: [],
};
export const seedData = seed;

function ensureStore() {
  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  if (!fs.existsSync(storePath)) fs.writeFileSync(storePath, `${JSON.stringify(seed, null, 2)}\n`, 'utf8');
}

export function readStore() {
  ensureStore();
  const saved = JSON.parse(fs.readFileSync(storePath, 'utf8'));
  return { ...seed, ...saved, users: saved.users || [], passwordResetTokens: saved.passwordResetTokens || [], orders: saved.orders || [], ledger: saved.ledger || [], votes: saved.votes || [] };
}

export function updateStore(update) {
  const current = readStore();
  const next = update(current);
  const tempPath = `${storePath}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  fs.renameSync(tempPath, storePath);
  return next;
}

export function getBalance(store) {
  return store.ledger.reduce((sum, entry) => sum + entry.amount, 0);
}

export function getVoteResults(store) {
  return store.categories.map((category) => ({
    ...category,
    candidates: category.candidates.map((candidate) => ({
      ...candidate,
      votes: candidate.votes + store.votes.filter((vote) => vote.categoryId === category.id && vote.candidateId === candidate.id).reduce((sum, vote) => sum + vote.amount, 0),
    })),
  }));
}
