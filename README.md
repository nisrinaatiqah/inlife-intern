# SuaraKita Voting Demo

Web voting mandiri berbasis React + Vite dengan API Node.js. Backend mendukung pendaftaran/masuk, pesanan, saldo suara, pencatatan voting, PostgreSQL untuk production, dan checkout Midtrans Sandbox.

## Menjalankan lokal

Jalankan di dua terminal dari folder project:

```sh
npm run api
```

```sh
npm run dev
```

Buka `http://127.0.0.1:5173`. Tanpa `DATABASE_URL`, server lokal memakai `server/data/store.json` agar demo tetap dapat dibuka. Buat akun lokal untuk mencoba tampilan login. Checkout tetap nonaktif sampai kunci Sandbox dikonfigurasi.

## Konfigurasi Sandbox dan database

Salin `.env.example` ke `.env`, lalu isi:

- `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, dan `MIDTRANS_SIGNATURE_KEY` dari mode Sandbox.
- `RESEND_API_KEY` dan `EMAIL_FROM` untuk email reset password. `EMAIL_FROM` harus memakai alamat/domain pengirim yang sudah diverifikasi di Resend.
- `DATABASE_URL` dengan connection string PostgreSQL. Untuk Vercel + Supabase, gunakan URI **Transaction pooler** dari menu Connect Supabase.
- `SESSION_SECRET` dengan nilai acak panjang.
- `APP_URL` dengan origin website.

Alur lupa password menggunakan Resend. Token reset disimpan sebagai hash, hanya dapat digunakan sekali, dan kedaluwarsa setelah 30 menit. Pengiriman email aktif setelah `RESEND_API_KEY` dan `EMAIL_FROM` yang sudah diverifikasi ditambahkan ke environment deployment.

Server hanya memanggil endpoint Midtrans Sandbox. Kunci Server tidak dikirim ke browser. Frontend membuka Snap memakai Client Key dan token transaksi dari API. Callback Snap di browser hanya memicu pengecekan; backend mengubah status berdasarkan webhook dengan signature SHA-512 tervalidasi, order ID, dan nominal yang cocok. Tidak ada uang sungguhan di transaksi Sandbox; jangan membayar referensi Sandbox dari bank/aplikasi sungguhan.

Webhook Midtrans membutuhkan URL publik, jadi pengujian lokal perlu tunnel HTTPS sementara yang diarahkan ke API port 3002. Set URL notifikasi di Dashboard Sandbox ke `/api/payments/midtrans/notification`.

## Alur bisnis demo

1. Pengguna membuat akun atau masuk.
2. Pengguna memilih produk bonus suara; backend menentukan harga dan jumlah bonus dari katalog, membuat order, lalu meminta token Snap.
3. Midtrans mengirim status ke webhook. Backend memverifikasi signature dan nominal, lalu menandai order dibayar.
4. Setelah status dibayar, pengguna mengonfirmasi pesanan diterima. Backend memberi bonus ke ledger satu kali.
5. Voting mengurangi saldo dan menambah hitungan kandidat di dalam transaksi database.

## Backend dan deployment

- `server/index.js`: HTTP API, autentikasi, Snap, dan webhook.
- `server/repository.js`: repository PostgreSQL dan JSON lokal.
- `server/store.js`: seed dan penyimpanan lokal saja.
- `api/[...path].js`: entrypoint serverless Vercel.
- `src/lib/api.js`: klien API frontend.
- `src/hooks/useVotingWallet.js`: memuat akun, produk, voting, dan saldo.

Vercel production menolak start tanpa `DATABASE_URL`; JSON tidak dipakai di production. Isi environment variables Vercel dari `.env.example`. Pool koneksi otomatis dibatasi satu koneksi per instance Vercel. Skema dan data awal dibuat saat API pertama kali mengakses database. Sebelum deployment publik, tambahkan kebijakan admin untuk konfirmasi pesanan diterima, reset password/email verification, rate limiting, audit/admin event, dan pengujian end-to-end. Jangan pernah mengubah endpoint pembayaran uji ke Production untuk demo lomba.
