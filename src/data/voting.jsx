import React from 'react';

export const categories = {
  hangout: [
    { id: 'kopi', name: 'Kopi & Taman', detail: 'Ngopi santai, suasana hijau', emoji: '☕', votes: 482 },
    { id: 'ruang', name: 'Ruang Tengah', detail: 'Tempat ketemu teman baru', emoji: '🪴', votes: 391 },
    { id: 'senja', name: 'Senja di Kota', detail: 'Spot sore dengan view kota', emoji: '🌇', votes: 411 },
  ],
  activity: [
    { id: 'pagi', name: 'Sunday Morning Ride', detail: 'Gowes bareng keliling kota', emoji: '🚲', votes: 314 },
    { id: 'pottery', name: 'Pottery & Chill', detail: 'Bikin keramik sambil santai', emoji: '🏺', votes: 287 },
    { id: 'run', name: 'Sunset Fun Run', detail: 'Lari sore bareng komunitas', emoji: '🏃', votes: 263 },
  ],
  community: [
    { id: 'baca', name: 'Baca Bareng Sby', detail: 'Bertukar cerita lewat buku', emoji: '📚', votes: 220 },
    { id: 'musik', name: 'Ruang Musik Lokal', detail: 'Panggung untuk talenta lokal', emoji: '🎸', votes: 191 },
    { id: 'hijau', name: 'Surabaya Lebih Hijau', detail: 'Aksi kecil untuk kota kita', emoji: '🌱', votes: 172 },
  ],
};

export const categoryLabels = {
  hangout: 'Tempat hangout',
  activity: 'Aktivitas',
  community: 'Komunitas',
};

export const votingCards = [
  { title: 'Weekend Mood Surabaya', label: 'AKTIVITAS', end: '18 Des 2026', count: '632', art: 'weekend', mark: <>WEEKEND<br />MOOD</> },
  { title: 'Jajanan Favorit Lokal', label: 'KULINER', end: '22 Des 2026', count: '418', art: 'eats', mark: <>LOCAL<br />BITES</> },
  { title: 'Komunitas Paling Asik', label: 'KOMUNITAS', end: '28 Des 2026', count: '297', art: 'people', mark: <>KITA<br />BERSAMA</> },
];
