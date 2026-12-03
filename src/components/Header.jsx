import React, { useEffect, useState } from 'react';

export default function Header({ voteCount, user, onWallet, onAuth, onLogout }) {
  const [activeSection, setActiveSection] = useState(() => window.location.hash.slice(1) || 'home');

  useEffect(() => {
    const sectionIds = ['home', 'voting', 'cara-kerja'];
    const updateActiveSection = () => {
      const hashSection = window.location.hash.slice(1);
      if (hashSection && sectionIds.includes(hashSection)) setActiveSection(hashSection);

      const current = sectionIds
        .map((id) => document.getElementById(id))
        .filter((section) => section && section.getBoundingClientRect().top <= 180)
        .at(-1);
      if (current) setActiveSection(current.id);
      else if (window.scrollY < 100) setActiveSection('home');
    };

    window.addEventListener('scroll', updateActiveSection, { passive: true });
    window.addEventListener('hashchange', updateActiveSection);
    updateActiveSection();
    return () => {
      window.removeEventListener('scroll', updateActiveSection);
      window.removeEventListener('hashchange', updateActiveSection);
    };
  }, []);

  return (
    <header className="topbar">
      <a className="brand" href="#home" aria-label="SuaraKita beranda"><span className="brand-mark">s<span>✳</span></span><span>suara<span className="brand-light">kita</span></span></a>
      <nav className="desktop-nav" aria-label="Navigasi utama">
        <a className={`nav-link${activeSection === 'home' ? ' active' : ''}`} href="#home" aria-current={activeSection === 'home' ? 'page' : undefined}>Beranda</a><a className={`nav-link${activeSection === 'voting' ? ' active' : ''}`} href="#voting" aria-current={activeSection === 'voting' ? 'page' : undefined}>Voting</a><a className={`nav-link${activeSection === 'cara-kerja' ? ' active' : ''}`} href="#cara-kerja" aria-current={activeSection === 'cara-kerja' ? 'page' : undefined}>Cara kerja</a>
      </nav>
      <div className="top-actions"><button className="wallet-pill" onClick={onWallet}><span className="wallet-icon">▣</span><span>{voteCount} suara</span></button>{user ? <><span className="account-name">{user.fullName}</span><button className="login-pill" onClick={onLogout}>Keluar</button></> : <button className="login-pill" onClick={onAuth}>Masuk</button>}</div>
    </header>
  );
}
