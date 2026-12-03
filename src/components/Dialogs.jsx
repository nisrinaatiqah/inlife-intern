import React, { useState } from 'react';

function Modal({ children, onClose, className = '' }) {
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className={`modal ${className}`} role="dialog" aria-modal="true">{children}<button className="icon-button modal-x" onClick={onClose} aria-label="Tutup">×</button></section></div>;
}

function DemoNote({ children }) { return <div className="demo-note"><span>ⓘ</span><span>{children}</span></div>; }

export function AuthDialog({ mode, error, onClose, onModeChange, onSubmit, onForgotPassword }) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const submit = (event) => { event.preventDefault(); onSubmit({ fullName, email, password }); };
  return (
    <Modal onClose={onClose}>
      <div className="modal-kicker">AKUN SUARAKITA</div>
      <h2>{mode === 'register' ? 'Buat akun' : 'Masuk ke akun'}</h2>
      <p className="modal-lead">Masuk untuk membuat pesanan, menyimpan saldo, dan memberikan suara.</p>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'register' && <label>Nama lengkap<input autoComplete="name" required minLength="2" maxLength="80" value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>}
        <label>Email<input type="email" autoComplete="email" required maxLength="254" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>Password<input type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required minLength={mode === 'register' ? 8 : 1} maxLength="128" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {mode === 'login' && <button className="auth-forgot" type="button" onClick={onForgotPassword}>Lupa password?</button>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-dark full-button" type="submit">{mode === 'register' ? 'Daftar' : 'Masuk'} <span>→</span></button>
      </form>
      <p className="auth-switch">{mode === 'register' ? 'Sudah punya akun?' : 'Belum punya akun?'} <button onClick={() => onModeChange(mode === 'register' ? 'login' : 'register')}>{mode === 'register' ? 'Masuk' : 'Daftar'}</button></p>
    </Modal>
  );
}

export function ForgotPasswordDialog({ onClose, onBack, onSubmit }) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submit = async (event) => {
    event.preventDefault(); setError(''); setMessage(''); setSubmitting(true);
    try { const result = await onSubmit(email); setMessage(result.message); }
    catch (caught) { setError(caught.message); }
    finally { setSubmitting(false); }
  };
  return (
    <Modal onClose={onClose}>
      <div className="modal-kicker">PEMULIHAN AKUN</div>
      <h2>Lupa password?</h2>
      <p className="modal-lead">Masukkan email akunmu. Jika terdaftar, kami kirim tautan untuk membuat password baru.</p>
      <form className="auth-form" onSubmit={submit}>
        <label>Email<input type="email" autoComplete="email" required maxLength="254" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="payment-message" role="status">{message}</p>}
        <button className="button button-dark full-button" type="submit" disabled={submitting}>{submitting ? 'Mengirim…' : 'Kirim tautan reset'}</button>
      </form>
      <p className="auth-switch"><button onClick={onBack}>Kembali ke masuk</button></p>
    </Modal>
  );
}

export function ResetPasswordDialog({ token, onClose, onSubmit }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submit = async (event) => {
    event.preventDefault(); setError('');
    if (password !== confirmation) { setError('Konfirmasi password belum sama.'); return; }
    setSubmitting(true);
    try { await onSubmit(token, password); setDone(true); }
    catch (caught) { setError(caught.message); }
    finally { setSubmitting(false); }
  };
  return (
    <Modal onClose={onClose}>
      <div className="modal-kicker">PEMULIHAN AKUN</div>
      <h2>{done ? 'Password diperbarui' : 'Buat password baru'}</h2>
      {done ? <><p className="modal-lead">Password akunmu berhasil diubah. Silakan masuk dengan password baru.</p><button className="button button-dark full-button" onClick={onClose}>Kembali ke masuk</button></> : <form className="auth-form" onSubmit={submit}>
        <label>Password baru<input type="password" autoComplete="new-password" required minLength="8" maxLength="128" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <label>Ulangi password<input type="password" autoComplete="new-password" required minLength="8" maxLength="128" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-dark full-button" type="submit" disabled={submitting}>{submitting ? 'Menyimpan…' : 'Simpan password baru'}</button>
      </form>}
    </Modal>
  );
}
export function PaymentDialog({ order, onClose, onPaymentResult }) {
  const [message, setMessage] = useState('');
  const startPayment = () => {
    if (window.snap?.pay) {
      setMessage('Menunggu konfirmasi pembayaran dari Midtrans…');
      window.snap.pay(order.snapToken, {
        onSuccess: (result) => { setMessage('Pembayaran selesai. Memeriksa status dari backend…'); onPaymentResult(result); },
        onPending: (result) => { setMessage('Pembayaran menunggu. Memeriksa status dari backend…'); onPaymentResult(result); },
        onError: (result) => { setMessage('Ada kendala pembayaran. Memeriksa status transaksi…'); onPaymentResult(result); },
        onClose: () => { setMessage('Pembayaran ditutup. Status tetap mengikuti konfirmasi backend.'); onPaymentResult(null); },
      });
    } else if (order.snapRedirectUrl) {
      window.location.assign(order.snapRedirectUrl);
    } else {
      setMessage('Halaman pembayaran belum siap. Coba lagi atau hubungi admin.');
    }
  };
  return <Modal onClose={onClose}><div className="modal-kicker">PEMBAYARAN · MIDTRANS</div><h2>Lanjutkan pembayaran</h2><p className="modal-lead">Pembayaran ini tidak menggunakan uang sungguhan. Pesanan dan saldo hanya berubah setelah backend menerima dan memverifikasi konfirmasi pembayaran.</p><div className="order-summary"><span>{order.productName}<small> · bonus {order.bonusVotes} suara setelah pesanan diterima</small></span><b>Rp{order.price.toLocaleString('id-ID')}</b></div><button className="button button-lime full-button" onClick={startPayment}>Buka halaman pembayaran <span>↗</span></button>{message && <p className="payment-message" role="status">{message}</p>}</Modal>;
}

export function ProductDialog({ products, midtransEnabled, onClose, onOrder }) {
  const [submitting, setSubmitting] = useState(false);
  const chooseProduct = async (productId) => { setSubmitting(true); try { await onOrder(productId); } finally { setSubmitting(false); } };
  return <Modal onClose={onClose}><div className="modal-kicker">SUARAKITA · PRODUK</div><h2>Belanja, dapat suara</h2><p className="modal-lead">Bonus suara masuk ke saldo setelah pesanan diterima.</p><div className="purchase-options">{products.length === 0 ? <div className="wallet-empty">Produk bonus suara belum tersedia.</div> : products.map((product) => <button className="purchase-option" key={product.id} disabled={!midtransEnabled || submitting} onClick={() => chooseProduct(product.id)}><span className="option-icon product-icon">✳</span><span className="option-copy"><b>{product.name}</b><small>{submitting ? 'Membuat transaksi…' : `Bonus ${product.bonusVotes} suara setelah pesanan diterima`}</small></span><span className="option-price">Rp{product.price.toLocaleString('id-ID')}</span><span className="option-arrow">→</span></button>)}</div><DemoNote>{midtransEnabled ? 'Pembayaran Midtrans siap. Pembayaran ini tidak menggunakan uang sungguhan.' : 'Checkout belum aktif. Hubungi admin untuk informasi lebih lanjut.'}</DemoNote></Modal>;
}

export function SuccessDialog({ order, onClose, onWallet }) {
  if (!order) return null;
  return <Modal onClose={onClose}><div className="success-mark">✓</div><div className="modal-kicker">PESANAN DICATAT</div><h2>Bonus suara menunggu</h2><p className="modal-lead">{order.productName} memiliki bonus {order.bonusVotes} suara. Suara akan masuk ke saldo setelah pesanan diterima.</p><div className="order-summary"><span>{order.productName}</span><b>Menunggu diterima</b></div><button className="button button-lime full-button" onClick={onWallet}>Lihat dompet suara <span>→</span></button><DemoNote>Pesanan contoh tersimpan di backend lokal. Tidak ada transaksi sungguhan.</DemoNote></Modal>;
}

export function VoteDialog({ availableVotes, categories, onClose, onSubmit }) {
  const [category, setCategory] = useState(categories[0]?.id || 'hangout');
  const [selected, setSelected] = useState('');
  const [amount, setAmount] = useState(1);
  const submit = () => selected && onSubmit(category, selected, Number(amount));
  const activeCategory = categories.find((item) => item.id === category) || categories[0];
  return <Modal onClose={onClose} className="vote-modal"><div className="modal-kicker">SURABAYA LOCAL FAVES</div><h2>Pilih favoritmu</h2><p className="modal-lead">Saldo kamu: <b>{availableVotes} suara</b>. Kamu bisa membagi suara ke pilihan yang berbeda.</p><div className="category-tabs">{categories.map((item) => <button key={item.id} className={category === item.id ? 'selected' : ''} onClick={() => { setCategory(item.id); setSelected(''); }}>{item.name}</button>)}</div><div className="candidate-list">{(activeCategory?.candidates || []).map((candidate) => <label className={`candidate ${selected === candidate.id ? 'selected' : ''}`} key={candidate.id}><input type="radio" name="candidate" checked={selected === candidate.id} onChange={() => setSelected(candidate.id)} /><span className="candidate-emoji">{candidate.emoji || '✳'}</span><span className="candidate-text"><b>{candidate.name}</b><small>{candidate.detail || 'Pilihan komunitas'}</small></span></label>)}</div><label className="vote-amount">Jumlah suara<input type="number" min="1" max={availableVotes} value={amount} onChange={(event) => setAmount(event.target.value)} /></label><button className="button button-dark full-button" disabled={!selected || !Number.isInteger(Number(amount)) || Number(amount) < 1 || Number(amount) > availableVotes} onClick={submit}>Kirim suara <span>→</span></button><p className="fine-print">Suara yang sudah dikirim tidak bisa ditarik kembali.</p></Modal>;
}

export function WalletDialog({ availableVotes, orders, onClose, onReceive, onPay }) {
  return <Modal onClose={onClose}><div className="modal-kicker">DOMPET SUARA</div><h2>{availableVotes} suara tersedia</h2><p className="modal-lead">Bonus suara masuk setelah pembayaran terkonfirmasi dan pesanan diterima.</p><div className="wallet-list">{orders.length === 0 ? <div className="wallet-empty">Belum ada pesanan yang menghasilkan bonus suara. Jelajahi produk untuk mulai.</div> : orders.map((order) => <div className={`wallet-item ${order.receivedAt ? 'used' : ''}`} key={order.id}><i className="wallet-status" /><div><b>{order.productName}</b><small>{order.receivedAt ? `Diterima · ${order.bonusVotes} suara masuk` : order.paymentStatus === 'paid' ? `Dibayar · bonus ${order.bonusVotes} suara tersedia setelah diterima` : `Status ${order.paymentStatus} · bonus ${order.bonusVotes} suara`}</small></div>{order.paymentStatus === 'pending' && <button onClick={() => onPay(order)}>Bayar</button>}{order.paymentStatus === 'paid' && !order.receivedAt && <button onClick={() => onReceive(order.id)}>Konfirmasi diterima</button>}</div>)}</div><DemoNote>Bonus hanya ditambahkan sekali setelah pembayaran sah. Konfirmasi diterima di demo ini adalah aksi peserta; untuk produk fisik produksi, gunakan konfirmasi pemenuhan pesanan yang terverifikasi.</DemoNote></Modal>;
}

export function ResultsDialog({ categories, onClose }) {
  const [activeCategory, setActiveCategory] = useState(categories[0]?.id || '');
  const category = categories.find((item) => item.id === activeCategory) || categories[0];
  const candidates = category?.candidates || [];
  const total = candidates.reduce((sum, vote) => sum + vote.votes, 0);
  return <Modal onClose={onClose}><div className="modal-kicker">HASIL SEMENTARA</div><h2>Suara komunitas</h2><p className="modal-lead">Hasil sementara Surabaya Local Faves.</p><div className="category-tabs">{categories.map((item) => <button key={item.id} className={activeCategory === item.id ? 'selected' : ''} onClick={() => setActiveCategory(item.id)}>{item.name}</button>)}</div><div className="results-content">{candidates.map((vote) => { const percent = total ? Math.round(vote.votes / total * 100) : 0; return <div className="result-row" key={vote.id}><div className="result-label"><span>{vote.emoji || '✳'} &nbsp;{vote.name}</span><span>{percent}% · {vote.votes.toLocaleString('id-ID')} suara</span></div><div className="result-track"><i style={{ width: `${percent}%` }} /></div></div>; })}</div><p className="fine-print">Demo hasil pemungutan suara.</p></Modal>;
}
