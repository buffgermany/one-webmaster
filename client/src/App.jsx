import React, { useState, useEffect } from 'react';
import { Terminal, SignOut, ShieldCheck, Cpu, Desktop } from '@phosphor-icons/react';
import Dashboard from './components/Dashboard';
import CodeEditor from './components/CodeEditor';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  // Active view: 'dashboard' or { name: 'editor', site: siteObject }
  const [currentView, setCurrentView] = useState('dashboard');

  // Verify auth on mount
  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const response = await fetch('/api/auth/me');
      if (response.ok) {
        const data = await response.json();
        setUser(data.username);
      }
    } catch (err) {
      console.error('Failed to verify session:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!usernameInput || !passwordInput) {
      setLoginError('Please enter both username and password.');
      return;
    }

    setLoginError('');
    setLoginSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput, password: passwordInput }),
      });

      if (response.ok) {
        const data = await response.json();
        setUser(data.username);
        setUsernameInput('');
        setPasswordInput('');
      } else {
        const errorData = await response.json();
        setLoginError(errorData.error || 'Invalid credentials.');
      }
    } catch (err) {
      setLoginError('Server connection failed. Please try again.');
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleMouseMove = (e) => {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    card.style.setProperty('--mouse-x', `${x}px`);
    card.style.setProperty('--mouse-y', `${y}px`);
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setUser(null);
      setCurrentView('dashboard');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  // SVG Parallel Wavy Lines Background (Image 2 style)
  const WavyBackgroundLines = () => (
    <div className="absolute inset-0 pointer-events-none overflow-hidden wavy-lines-container z-0 opacity-40">
      <svg className="w-full h-full min-w-[1440px]" viewBox="0 0 1440 600" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M-100 250 C300 50, 700 550, 1100 250 C1250 150, 1400 220, 1600 300" stroke="#d4ff00" strokeWidth="1.5" strokeOpacity="0.75" />
        <path d="M-100 270 C300 70, 700 570, 1100 270 C1250 170, 1400 240, 1600 320" stroke="#d4ff00" strokeWidth="1.5" strokeOpacity="0.5" />
        <path d="M-100 290 C300 90, 700 590, 1100 290 C1250 190, 1400 260, 1600 340" stroke="#d4ff00" strokeWidth="1.5" strokeOpacity="0.3" />
        <path d="M-100 310 C300 110, 700 610, 1100 310 C1250 210, 1400 280, 1600 360" stroke="#d4ff00" strokeWidth="1.5" strokeOpacity="0.15" />
      </svg>
    </div>
  );

  // Particle cloud backdrops (Image 1 style)
  const ParticleClouds = () => (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
      <div className="absolute top-[10%] left-[15%] w-[45vw] h-[45vw] rounded-full bg-[radial-gradient(circle,rgba(212,255,0,0.07)_0%,transparent_70%)] blur-[40px] particle-cloud-1"></div>
      <div className="absolute bottom-[10%] right-[15%] w-[40vw] h-[40vw] rounded-full bg-[radial-gradient(circle,rgba(212,255,0,0.05)_0%,transparent_70%)] blur-[50px] particle-cloud-2"></div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-dvh bg-[#050508] font-sans relative">
        <div className="noise-overlay" />
        <div className="flex items-center gap-4 animate-pulse-slow">
          <div className="h-2 w-2 rounded-full bg-brand-neon pulse-neon-indicator"></div>
          <span className="text-xs font-mono tracking-widest text-zinc-400 uppercase">Verifying Authorization...</span>
        </div>
      </div>
    );
  }

  // REDESIGNED LOGIN SCREEN
  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-dvh bg-[#050508] px-4 relative overflow-hidden">
        {/* Fine-grain tactical noise texture */}
        <div className="noise-overlay" />

        {/* Ambient backdrops */}
        <ParticleClouds />
        <WavyBackgroundLines />

        {/* Brand identity presentation on the left (on md screens) */}
        <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-12 gap-8 items-center relative z-10 py-12">
          
          {/* Editorial info side */}
          <div className="md:col-span-7 text-left space-y-6 pr-0 md:pr-12">
            <div className="inline-flex items-center gap-2 bg-zinc-900/80 border border-white/5 rounded-full px-3 py-1 text-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-neon"></span>
              <span className="font-mono text-zinc-400 tracking-wide text-[10px] uppercase">Buff Ecosystem v1.0.0</span>
            </div>
            
            <h1 className="heading-hero text-white">
              Macht eure <br />
              <span className="text-brand-neon">Konkurrenz</span> <br />
              nervös.
            </h1>
            
            <p className="text-sm text-zinc-400 leading-relaxed max-w-md">
              Wer auf Nummer sicher geht, gewinnt keine Märkte. Wir bauen die Tech, die euer Business antreibt, und das Marketing, das es skaliert. Für euren unfairen, unübersehbaren Vorteil.
            </p>
          </div>

          {/* Login form spotlight card */}
          <div className="md:col-span-5">
            <div 
              onMouseMove={handleMouseMove}
              className="spotlight-card p-8 md:p-10 relative bg-[#0b0b0e]/90 border border-white/5"
            >
              <div className="flex flex-col mb-8 relative z-10">
                <div className="flex items-baseline gap-1 mb-2">
                  <span className="text-3xl font-extrabold tracking-tighter text-white">Buff<span className="text-brand-neon">.</span></span>
                  <span className="text-[10px] font-mono tracking-widest text-zinc-500 uppercase">One Webmaster</span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Provide credentials to access your hosting control panel.
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-5 relative z-10">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                    Username
                  </label>
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    className="w-full bg-[#111115]/80 border border-white/5 focus:border-brand-neon/30 focus:ring-1 focus:ring-brand-neon/10 text-sm text-white rounded-xl px-4 py-3 outline-none transition-all placeholder:text-zinc-600 font-mono"
                    placeholder="e.g. admin"
                    disabled={loginSubmitting}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                    Password
                  </label>
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    className="w-full bg-[#111115]/80 border border-white/5 focus:border-brand-neon/30 focus:ring-1 focus:ring-brand-neon/10 text-sm text-white rounded-xl px-4 py-3 outline-none transition-all placeholder:text-zinc-600 font-mono"
                    placeholder="••••••••"
                    disabled={loginSubmitting}
                    required
                  />
                </div>

                {loginError && (
                  <div className="p-3.5 rounded-xl bg-red-950/20 border border-red-900/30 text-[11px] text-red-400 font-mono leading-relaxed">
                    {loginError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loginSubmitting}
                  className="w-full btn-pill-primary py-3.5 flex items-center justify-center cursor-pointer font-bold text-xs uppercase tracking-widest disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loginSubmitting ? (
                    <span className="flex items-center gap-2">
                      <div className="h-3 w-3 border-2 border-[#050508] border-t-transparent rounded-full animate-spin"></div>
                      Authorizing...
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck size={16} weight="bold" />
                      Request Access
                    </span>
                  )}
                </button>
              </form>

              <div className="mt-8 text-center border-t border-white/5 pt-6 relative z-10">
                <span className="text-[9px] text-zinc-600 font-mono uppercase tracking-widest block">
                  Secured Environment · Buff Webmaster Engine
                </span>
              </div>
            </div>
          </div>

        </div>
      </div>
    );
  }

  // MAIN APPLICATION SCREEN (DASHBOARD & VIEW CONTROLLER WITH FLOATING NAVBAR)
  return (
    <div className="min-h-dvh bg-[#050508] flex flex-col relative pb-12">
      {/* Fine-grain tactical noise texture */}
      <div className="noise-overlay" />

      {/* Ambient backdrops */}
      <ParticleClouds />
      <WavyBackgroundLines />

      {/* Centered Floating Capsule Navbar (Image 2 style) */}
      <div className="w-full sticky top-4 z-40 px-4">
        <header className="max-w-5xl mx-auto w-full capsule-nav h-16 flex items-center justify-between px-6">
          
          {/* Logo brand styling */}
          <div 
            onClick={() => setCurrentView('dashboard')} 
            className="flex items-center gap-2 cursor-pointer select-none group"
          >
            <div className="flex items-baseline gap-0.5">
              <span className="text-xl font-black tracking-tighter text-white">Buff<span className="text-brand-neon">.</span></span>
            </div>
            <div className="h-4 w-[1px] bg-zinc-800 hidden md:block"></div>
            <span className="text-[9px] font-mono tracking-widest text-zinc-500 uppercase hidden md:block mt-0.5">One Webmaster</span>
          </div>

          {/* Centered dynamic navigation links */}
          <nav className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentView('dashboard')}
              className={`flex items-center gap-2 text-[11px] uppercase tracking-wider font-semibold px-4 py-2 rounded-full transition-all cursor-pointer ${
                currentView === 'dashboard' 
                  ? 'bg-brand-neon text-[#050508] font-bold shadow-[0_4px_20px_rgba(212,255,0,0.15)]' 
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
              }`}
            >
              <Desktop size={14} weight={currentView === 'dashboard' ? 'bold' : 'regular'} />
              Dashboard
            </button>
            {typeof currentView === 'object' && (
              <button
                className="flex items-center gap-2 text-[11px] uppercase tracking-wider font-bold px-4 py-2 rounded-full bg-brand-neon/10 text-brand-neon border border-brand-neon/20 shadow-[0_0_15px_rgba(212,255,0,0.05)]"
              >
                <Terminal size={14} weight="bold" />
                IDE: {currentView.site.name}
              </button>
            )}
          </nav>

          {/* Right actions (user status & logout button) */}
          <div className="flex items-center gap-4">
            <div className="hidden lg:flex items-center gap-2 bg-[#111115]/90 border border-white/5 rounded-full px-3 py-1.5 text-[10px]">
              <div className="h-1.5 w-1.5 rounded-full bg-brand-neon pulse-neon-indicator"></div>
              <span className="font-mono text-zinc-400">node@{user}</span>
            </div>

            <button
              onClick={handleLogout}
              title="Log Out"
              className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-3.5 py-2 rounded-full border border-white/10 text-zinc-400 hover:text-red-400 hover:border-red-500/20 hover:bg-red-950/10 transition-all cursor-pointer active:scale-95"
            >
              <SignOut size={14} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>
      </div>

      {/* Primary content area */}
      <main className="flex-1 flex flex-col p-4 md:p-6 max-w-5xl w-full mx-auto relative z-10 mt-6">
        {currentView === 'dashboard' ? (
          <Dashboard onOpenEditor={(site) => setCurrentView({ name: 'editor', site })} />
        ) : (
          <CodeEditor 
            site={currentView.site} 
            onBack={() => {
              setCurrentView('dashboard');
            }} 
            onMouseMove={handleMouseMove}
          />
        )}
      </main>
    </div>
  );
}
