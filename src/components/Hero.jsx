import React from 'react';
import * as m from 'motion/react-m';
import { useReducedMotion } from 'motion/react';

export default function Hero() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section className="hero wrap" id="home">
      <m.div
        className="hero-copy"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
      >
        <div className="eyebrow"><span className="live-dot" /> SUARA KAMU, CERITA KITA</div>
        <h1>Pilihanmu punya <span>suara.</span></h1>
        <p>Ikut pilih favoritmu dan dukung komunitas yang kamu suka. Belanja produk pilihan untuk mendapatkan bonus suara.</p>
        <div className="hero-actions">
          <m.a className="button button-dark" href="#voting" whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.015 }} whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }} transition={{ duration: 0.18 }}>Jelajahi voting <span>↗</span></m.a>
          <a className="text-action" href="#cara-kerja">Gimana caranya? <span>↓</span></a>
        </div>
        <div className="hero-proof">
          <div className="avatar-stack"><i>R</i><i>A</i><i>D</i><i>+</i></div>
          <span><b>Komunitas ikut menentukan</b><br />pilihan jadi lebih seru bareng-bareng</span>
        </div>
      </m.div>
      <div className="hero-art" data-reveal aria-label="Ilustrasi voting SuaraKita">
        <div className="art-sun" /><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
        <div className="art-ticket">
          <div className="ticket-top"><span>SUARAKITA<br /><b>COMMUNITY PICK</b></span><span className="ticket-star">✳</span></div>
          <div className="ticket-number">01</div>
          <div className="ticket-bottom"><span>SUARAMU BERARTI</span><span>● ● ● ●</span></div>
        </div>
        <div className="art-caption"><span className="spark">✦</span> Semua suara punya cerita.</div>
        <div className="float-chip chip-vote">☑ &nbsp;Saldo suara dari belanja</div><div className="float-chip chip-heart">♥</div>
      </div>
    </section>
  );
}
