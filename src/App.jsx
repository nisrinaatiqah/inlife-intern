import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { LazyMotion } from 'motion/react';
import Header from './components/Header.jsx';
import Hero from './components/Hero.jsx';
import HowItWorks from './components/HowItWorks.jsx';
import { FeaturedVote, OtherVotes } from './components/VotingSections.jsx';
import { AuthDialog, ForgotPasswordDialog, PaymentDialog, ProductDialog, ResetPasswordDialog, ResultsDialog, VoteDialog, WalletDialog } from './components/Dialogs.jsx';
import { useVotingWallet } from './hooks/useVotingWallet.js';
import { api } from './lib/api.js';

const ScrollExperience = lazy(() => import('./components/ScrollExperience.jsx'));
const loadMotionFeatures = () => import('./lib/motionFeatures.js').then((module) => module.default);

export default function App() {
  const { user, availableVotes, orders, products, voting, paymentConfig, loading, error, refresh, authenticate, logout, orderProduct, refreshOrder, markOrderReceived, castVote } = useVotingWallet();
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.search).get('reset') || '');
  const [activeDialog, setActiveDialog] = useState(() => (new URLSearchParams(window.location.search).has('reset') ? 'reset' : null));
  const [authMode, setAuthMode] = useState('login');
  const [authError, setAuthError] = useState('');
  const [latestOrder, setLatestOrder] = useState(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!paymentConfig.midtransEnabled || !paymentConfig.snapJsUrl || document.querySelector('script[data-suarakita-snap]')) return;
    const script = document.createElement('script');
    script.src = paymentConfig.snapJsUrl;
    script.async = true;
    script.dataset.clientKey = paymentConfig.midtransClientKey;
    script.dataset.suarakitaSnap = 'true';
    document.head.appendChild(script);
  }, [paymentConfig]);

  const showToast = (message) => {
    setToast(message);
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => setToast(''), 3200);
  };

  const resultVotes = useMemo(() => voting.categories.flatMap((category) => category.candidates.map((candidate) => ({
    id: `${category.id}-${candidate.id}`,
    name: candidate.name,
    emoji: candidate.emoji || '✳',
    count: candidate.votes,
  }))), [voting.categories]);
  const totalVotes = resultVotes.reduce((sum, item) => sum + item.count, 0);

  const requireLogin = () => {
    setAuthError('');
    setActiveDialog('auth');
  };
  const beginVoting = () => {
    if (loading) return;
    if (error) { showToast('Backend belum tersambung. Jalankan server API lokal.'); return; }
    if (!user) { requireLogin(); return; }
    if (availableVotes < 1) { setActiveDialog('product'); return; }
    setActiveDialog('vote');
  };
  const openProducts = () => user ? setActiveDialog('product') : requireLogin();
  const openWallet = () => user ? setActiveDialog('wallet') : requireLogin();

  const placeOrder = async (productId) => {
    try {
      const result = await orderProduct(productId);
      setLatestOrder({ ...result.order, snapToken: result.token, snapRedirectUrl: result.redirectUrl });
      setActiveDialog('payment');
    } catch (caught) { showToast(caught.message); }
  };
  const payAgain = (order) => {
    setLatestOrder(order);
    setActiveDialog('payment');
  };
  const receiveOrder = async (orderId) => {
    try {
      await markOrderReceived(orderId);
      showToast('Bonus suara sudah masuk ke saldo.');
    } catch (caught) { showToast(caught.message); }
  };
  const submitVote = async (category, candidate, amount) => {
    try {
      await castVote(category, candidate, amount);
      setActiveDialog(null);
      showToast(`${amount} suara berhasil dikirim.`);
    } catch (caught) { showToast(caught.message); }
  };
  const handleAuth = async (form) => {
    try {
      await authenticate(authMode, form);
      setActiveDialog(null);
      setAuthError('');
      showToast(authMode === 'register' ? 'Akun berhasil dibuat.' : 'Berhasil masuk.');
    } catch (caught) { setAuthError(caught.message); }
  };
  const clearResetRoute = () => {
    const currentUrl = new URL(window.location.href);
    currentUrl.searchParams.delete('reset');
    window.history.replaceState({}, '', `${currentUrl.pathname}${currentUrl.hash}`);
    setResetToken('');
    setActiveDialog(null);
  };
  const handlePasswordReset = async (token, password) => {
    await api.resetPassword(token, password);
    clearResetRoute();
    setAuthMode('login');
    showToast('Password berhasil diatur ulang. Silakan masuk.');
  };
  const handleLogout = async () => {
    try { await logout(); showToast('Kamu sudah keluar.'); }
    catch (caught) { showToast(caught.message); }
  };
  const checkPaymentWithBackend = async () => {
    if (!latestOrder) return;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      try {
        const order = await refreshOrder(latestOrder.id);
        if (order.paymentStatus !== 'pending') {
          await refresh();
          setLatestOrder((current) => ({ ...current, ...order }));
          showToast(order.paymentStatus === 'paid' ? 'Pembayaran terkonfirmasi. Konfirmasi pesanan diterima untuk mendapat suara.' : `Status pembayaran: ${order.paymentStatus}.`);
          return;
        }
      } catch { /* Webhook may still be processing; the wallet remains the source of truth. */ }
      await new Promise((resolve) => window.setTimeout(resolve, 1500));
    }
    await refresh().catch(() => {});
    showToast('Status masih diproses. Cek kembali di dompet suara.');
  };

  return (
    <LazyMotion features={loadMotionFeatures} strict>
    <>
      <Suspense fallback={null}><ScrollExperience /></Suspense>
      <Header voteCount={availableVotes} user={user} onWallet={openWallet} onAuth={requireLogin} onLogout={handleLogout} />
      {error && <div className="api-status" role="status">Backend belum tersambung. Jalankan <code>npm run api</code> di terminal kedua.</div>}
      <main><Hero /><FeaturedVote voteCount={totalVotes} onVote={beginVoting} onBuy={openProducts} onResults={() => setActiveDialog('results')} /><OtherVotes onCardClick={() => showToast('Voting ini akan segera dibuka.')} /><HowItWorks onBuy={openProducts} /></main>
      <footer><div className="wrap footer-inner"><a className="brand" href="#home" aria-label="SuaraKita beranda"><span className="brand-mark">s<span>✳</span></span><span>suara<span className="brand-light">kita</span></span></a><span>© 2026 SuaraKita · Surabaya</span><a href="https://wa.me/6281342009273" target="_blank" rel="noreferrer">Butuh bantuan?</a></div><div className="wrap footer-credit">Made with <span role="img" aria-label="love">❤️</span> by Nisrina Atiqah Dwiputri Ridzki</div></footer>
      {activeDialog === 'auth' && <AuthDialog mode={authMode} error={authError} onClose={() => setActiveDialog(null)} onForgotPassword={() => setActiveDialog('forgot')} onModeChange={(mode) => { setAuthMode(mode); setAuthError(''); }} onSubmit={handleAuth} />}
      {activeDialog === 'forgot' && <ForgotPasswordDialog onClose={() => setActiveDialog(null)} onBack={() => setActiveDialog('auth')} onSubmit={api.forgotPassword} />}
      {activeDialog === 'reset' && <ResetPasswordDialog token={resetToken} onClose={clearResetRoute} onSubmit={handlePasswordReset} />}
      {activeDialog === 'product' && <ProductDialog products={products} midtransEnabled={paymentConfig.midtransEnabled} onClose={() => setActiveDialog(null)} onOrder={placeOrder} />}
      {activeDialog === 'payment' && latestOrder && <PaymentDialog order={latestOrder} onClose={() => setActiveDialog(null)} onPaymentResult={checkPaymentWithBackend} />}
      {activeDialog === 'vote' && <VoteDialog availableVotes={availableVotes} categories={voting.categories} onClose={() => setActiveDialog(null)} onSubmit={submitVote} />}
      {activeDialog === 'wallet' && <WalletDialog availableVotes={availableVotes} orders={orders} onClose={() => setActiveDialog(null)} onReceive={receiveOrder} onPay={payAgain} />}
      {activeDialog === 'results' && <ResultsDialog categories={voting.categories} onClose={() => setActiveDialog(null)} />}
      <div className={`toast ${toast ? 'show' : ''}`} role="status" aria-live="polite">{toast}</div>
    </>
    </LazyMotion>
  );
}
