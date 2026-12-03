import React from 'react';
import { votingCards } from '../data/voting.jsx';

export function FeaturedVote({ voteCount, onVote, onBuy, onResults }) {
  return (
    <section className="section wrap" id="voting"><div className="section-heading"><div><div className="eyebrow">SEDANG BERLANGSUNG</div><h2>Voting pilihan komunitas</h2><p className="section-sub">Temukan yang kamu suka. Gunakan suara dari saldo untuk ikut menentukan.</p></div><a className="see-all" href="#voting-list">Lihat semua <span>→</span></a></div>
      <article className="featured-vote"><div className="featured-visual"><div className="featured-badge">PILIHAN MINGGU INI</div><div className="feature-shapes"><div className="f-shape f-one" /><div className="f-shape f-two" /><div className="f-shape f-three" /><div className="f-label">LOCAL<br />FAVES</div><span className="f-spark">✳</span></div><div className="featured-foot"><span>SUARAKITA COMMUNITY</span><span>NO. 001 — 2026</span></div></div><div className="featured-info"><div className="meta"><span className="status"><i /> Voting dibuka</span><span>•</span><span>Berakhir 20 Des 2026</span></div><h3>Surabaya Local Faves</h3><p>Siapa yang paling bikin harimu seru? Pilih tempat hangout, aktivitas, dan komunitas favoritmu di Surabaya.</p><div className="vote-progress"><div><span><b>{voteCount.toLocaleString('id-ID')}</b> suara masuk</span><span>3 kategori</span></div><div className="progress-track"><i /></div></div><div className="featured-actions"><button className="button button-lime" onClick={onVote}>Pilih favorit <span>→</span></button><button className="button button-outline" onClick={onResults}>Lihat hasil</button></div><div className="ballot-hint"><span>ⓘ</span> Belum punya suara? <button onClick={onBuy}>Lihat produk bonus suara</button></div></div></article>
    </section>
  );
}

export function OtherVotes({ onCardClick }) {
  return (
    <section className="section wrap" id="voting-list"><div className="section-heading compact-heading"><div><div className="eyebrow">PILIHAN LAIN</div><h2>Ikutan yang lagi ramai</h2></div><div className="carousel-controls"><button aria-label="Sebelumnya" onClick={() => document.getElementById('vote-grid').scrollBy({ left: -260, behavior: 'smooth' })}>←</button><button aria-label="Berikutnya" onClick={() => document.getElementById('vote-grid').scrollBy({ left: 260, behavior: 'smooth' })}>→</button></div></div><div className="vote-grid" id="vote-grid">{votingCards.map((card) => <article className="mini-card" key={card.title} onClick={onCardClick}><div className={`mini-art art-${card.art}`}><em>{card.mark}</em><span className="num-label">SUARAKITA PICK · 2026</span></div><div className="mini-body"><div className="mini-meta"><span>{card.label}</span><span className="mini-open"><i /> Dibuka</span></div><h3>{card.title}</h3><p>Berakhir {card.end}</p><div className="mini-bottom"><span><b>{card.count}</b> suara</span><span>Gunakan saldo →</span></div></div></article>)}</div></section>
  );
}
