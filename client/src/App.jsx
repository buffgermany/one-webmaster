import React, { useState, useEffect } from 'react';
import { Terminal, SignOut, ShieldCheck, Cpu, Desktop, Globe, CloudArrowUp } from '@phosphor-icons/react';
import Dashboard from './components/Dashboard';
import CodeEditor from './components/CodeEditor';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  // Active view: 'websites', 'deploy', or { name: 'editor', site: siteObject }
  const [currentView, setCurrentView] = useState('websites');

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

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setUser(null);
      setCurrentView('dashboard');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-dvh bg-[#09090b] font-sans relative">
        <div className="flex items-center gap-3">
          <div className="h-2 w-2 rounded-full bg-brand-neon"></div>
          <span className="text-xs tracking-wider text-zinc-400">Verifying session...</span>
        </div>
      </div>
    );
  }

  // REDESIGNED LOGIN SCREEN
  if (!user) {
    return (
      <div className="state-growth min-h-dvh bg-[#070709] text-zinc-300 font-sans p-4 md:p-8 flex flex-col justify-between relative overflow-hidden select-none">
        
        {/* Style block for continuous animations */}
        <style dangerouslySetInnerHTML={{__html: `
          @keyframes float-wave-1 {
            0%, 100% { transform: translateY(0px) scaleY(1) rotate(0deg); }
            50% { transform: translateY(-20px) scaleY(1.1) rotate(1deg); }
          }
          @keyframes float-wave-2 {
            0%, 100% { transform: translateY(0px) rotate(0deg) scale(1); }
            50% { transform: translateY(15px) rotate(-1.5deg) scale(0.98); }
          }
          @keyframes float-wave-3 {
            0%, 100% { transform: translateY(0px) scaleX(1); }
            50% { transform: translateY(-10px) scaleX(1.05) rotate(0.5deg); }
          }
          @keyframes pulse-glow {
            0%, 100% { opacity: 0.35; transform: scale(1) translate(0px, 0px); }
            50% { opacity: 0.6; transform: scale(1.15) translate(15px, -15px); }
          }
          .grain-overlay {
            background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E");
          }
        `}} />

        {/* Decorative Grid overlay */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.008)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.008)_1px,transparent_1px)] bg-[size:45px_40px] pointer-events-none z-1" />

        {/* 1. Global Navigation Layer */}
        <header className="w-full max-w-7xl mx-auto h-12 flex items-center justify-between z-20 relative">
          <div className="flex items-center gap-2 text-white text-xs select-none font-bold tracking-tight">
            <div className="h-4 w-4 rounded-full bg-[#0066FF] flex items-center justify-center text-[10px] text-white">o1</div>
            <span>Buff. Self-hosted hosting</span>
          </div>
          <div className="hidden lg:flex items-center gap-8 text-[11px] text-zinc-500 font-medium">
            <span className="hover:text-zinc-300 transition-colors cursor-pointer">Buff.cloud</span>
            <span className="hover:text-zinc-300 transition-colors cursor-pointer">Vite Alternative</span>
            <span className="hover:text-zinc-300 transition-colors cursor-pointer">Netlify Alternative</span>
            <span className="hover:text-zinc-300 transition-colors cursor-pointer">Self-hosted Webmaster</span>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="w-full max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch my-auto py-6 z-10 relative">
          
          {/* LEFT COLUMN: Feature Card (col-span-7) */}
          <div className="lg:col-span-7 relative overflow-hidden rounded-[1.75rem] p-8 md:p-12 lg:p-16 flex flex-col justify-between min-h-[480px] lg:min-h-[580px] bg-gradient-to-br from-[#0c051e] via-[#050414] to-[#04092b] border border-white/[0.04] shadow-[0_24px_50px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.02)]">
            
            {/* Grain filter texture overlay */}
            <div className="absolute inset-0 grain-overlay opacity-[0.035] pointer-events-none mix-blend-overlay z-1" />

            {/* Glowing Ambient Radial light */}
            <div className="absolute -top-1/4 -left-1/4 w-[150%] h-[150%] bg-[radial-gradient(circle_at_center,rgba(0,102,255,0.12)_0%,rgba(147,51,234,0.03)_40%,transparent_70%)] pointer-events-none z-1 animate-[pulse-glow_15s_infinite_ease-in-out]" />

            {/* 2. Electric neon waves (sinusoidal curves) */}
            <div className="absolute inset-0 pointer-events-none z-2 overflow-hidden">
              <svg className="w-full h-full" viewBox="0 0 600 600" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="wave-neon-blue" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="rgba(0, 102, 255, 0)" />
                    <stop offset="25%" stopColor="rgba(0, 180, 255, 0.85)" />
                    <stop offset="75%" stopColor="rgba(0, 102, 255, 0.85)" />
                    <stop offset="100%" stopColor="rgba(0, 80, 255, 0)" />
                  </linearGradient>
                  <linearGradient id="wave-neon-purple" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="rgba(147, 51, 234, 0)" />
                    <stop offset="50%" stopColor="rgba(168, 85, 247, 0.45)" />
                    <stop offset="100%" stopColor="rgba(147, 51, 234, 0)" />
                  </linearGradient>
                  <filter id="neon-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="8" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <path d="M-50 300 C150 120, 200 480, 350 300 C450 180, 500 420, 650 300" stroke="url(#wave-neon-blue)" strokeWidth="2.5" fill="none" filter="url(#neon-glow)" className="animate-[float-wave-1_12s_infinite_ease-in-out] origin-center" />
                <path d="M-50 330 C120 450, 280 210, 380 350 C480 470, 520 210, 650 330" stroke="url(#wave-neon-purple)" strokeWidth="1.5" fill="none" className="animate-[float-wave-2_16s_infinite_ease-in-out] origin-center" opacity="0.6" />
                <path d="M-50 270 C180 380, 220 180, 320 320 C420 440, 480 150, 650 270" stroke="url(#wave-neon-blue)" strokeWidth="1" strokeDasharray="6 6" fill="none" className="animate-[float-wave-3_10s_infinite_ease-in-out] origin-center" opacity="0.45" />
              </svg>
            </div>

            {/* Left Top: Mini Brand Badge */}
            <div className="z-10 relative">
              <span className="inline-flex items-center gap-1.5 bg-white/[0.02] border border-white/[0.04] rounded-full px-3 py-1.5 text-[8.5px] font-bold text-zinc-400 tracking-[0.18em] uppercase">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0066FF] animate-pulse"></span>
                Webmaster Platform
              </span>
            </div>

            {/* Left Center: Slogan and Content */}
            <div className="z-10 text-center py-8 my-auto relative">
              <h1 className="text-3xl md:text-4.5xl font-extrabold font-['Syne'] text-white tracking-tight leading-none mb-4 max-w-xl mx-auto select-none">
                Best self-hosted alternative
              </h1>
              
              <p className="text-xs md:text-[13px] text-zinc-400 max-w-md mx-auto leading-relaxed mb-10 select-none">
                Vercel too restricted, Netlify too slow, Cpanel too old and boring. Compile, deploy, and configure Web projects locally.
              </p>

              {/* Bullet Ad Points (Promoting us) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center max-w-xl mx-auto border-t border-white/5 pt-8">
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-[#0066FF]">Compile</div>
                  <p className="text-[11px] text-zinc-400">Zero-Config Vite & static compilers</p>
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-[#0066FF]">Secure</div>
                  <p className="text-[11px] text-zinc-400">Passphrase-protected preview gates</p>
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-[#0066FF]">Edit</div>
                  <p className="text-[11px] text-zinc-400">Universal browser live source IDE</p>
                </div>
              </div>
            </div>

            {/* Bottom Controls: Low-opacity directional arrow buttons (Carousel mockup) */}
            <div className="z-10 flex justify-between items-center w-full mt-auto relative">
              <button type="button" className="w-8 h-8 rounded-full bg-white/[0.03] border border-white/[0.05] flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.07] transition-all cursor-pointer">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M15 19l-7-7 7-7"/></svg>
              </button>
              <span className="text-[10px] tracking-widest text-zinc-600 font-semibold uppercase">01 / 03</span>
              <button type="button" className="w-8 h-8 rounded-full bg-white/[0.03] border border-white/[0.05] flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.07] transition-all cursor-pointer">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 5l7 7-7 7"/></svg>
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN: Authentication Form (col-span-5) */}
          <div className="lg:col-span-5 flex flex-col justify-center items-stretch px-2 md:px-8 xl:px-12 py-4">
            
            {/* Form Header */}
            <div className="mb-8">
              <h2 className="text-3xl font-extrabold text-white tracking-tight leading-none mb-2 font-['Syne']">
                Sign in
              </h2>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Don't have an account? <span className="text-zinc-300 underline cursor-pointer hover:text-white transition-all">Create one today</span>
              </p>
            </div>

            {/* Social Logins */}
            <div className="space-y-3 mb-6">
              <button type="button" onClick={() => alert("Social integration is restricted in self-hosted mode. Please log in with admin credentials below.")} className="w-full h-12 bg-white/[0.02] border border-white/[0.06] hover:bg-white/[0.04] transition-all duration-300 font-bold text-xs tracking-wide text-zinc-300 rounded-lg flex items-center justify-center gap-3 cursor-pointer">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12.24 10.285V13.4h6.887c-.275 1.565-1.88 4.604-6.887 4.604-4.33 0-7.859-3.578-7.859-8s3.53-8 7.859-8c2.46 0 3.927 1.019 4.87 1.91l2.42-2.324C17.96 1.196 15.358 0 12.24 0 5.58 0 0 5.37 0 12s5.58 12 12.24 12c6.96 0 11.57-4.83 11.57-11.77 0-.79-.085-1.39-.187-1.945H12.24z"/></svg>
                Sign in with Google
              </button>
              <button type="button" onClick={() => alert("Social integration is restricted in self-hosted mode. Please log in with admin credentials below.")} className="w-full h-12 bg-white hover:bg-[#e2e2e7] text-zinc-950 transition-all duration-300 font-bold text-xs tracking-wide rounded-lg flex items-center justify-center gap-3 cursor-pointer">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.518-1.295.962-1.594-2.665-.303-5.467-1.332-5.467-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>
                Sign in with Github
              </button>
            </div>

            {/* Divider */}
            <div className="flex items-center my-5 w-full">
              <div className="flex-grow h-[1px] bg-white/[0.05]"></div>
              <span className="text-[9px] font-bold text-zinc-600 uppercase tracking-widest px-4">OR</span>
              <div className="flex-grow h-[1px] bg-white/[0.05]"></div>
            </div>

            {/* Login Credentials Form */}
            <form onSubmit={handleLogin} className="space-y-4 text-left">
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                  Username
                </label>
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="w-full bg-[#0c0c0f]/80 border border-white/[0.04] focus:border-[#0066FF]/35 focus:bg-[#08080b] focus:shadow-[0_0_15px_rgba(0,102,255,0.04)] text-sm text-white rounded-lg px-4 py-3 outline-none transition-all placeholder:text-zinc-700 font-sans"
                  placeholder="e.g. admin"
                  disabled={loginSubmitting}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                  Password
                </label>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full bg-[#0c0c0f]/80 border border-white/[0.04] focus:border-[#0066FF]/35 focus:bg-[#08080b] focus:shadow-[0_0_15px_rgba(0,102,255,0.04)] text-sm text-white rounded-lg px-4 py-3 outline-none transition-all placeholder:text-zinc-700 font-sans"
                  placeholder="••••••••"
                  disabled={loginSubmitting}
                  required
                />
              </div>

              {loginError && (
                <div className="p-3 rounded-lg bg-red-950/25 border border-red-900/20 text-[11px] text-red-400 leading-relaxed text-center">
                  {loginError}
                </div>
              )}

              {/* Submit button with "Used last time" badge overlay */}
              <div className="pt-2 relative">
                
                {/* Overlapping Pill Badge ("Used last time") */}
                <div className="absolute -top-1.5 right-6 z-20 pointer-events-none select-none">
                  <span className="bg-[#0066FF] text-white text-[8px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full shadow-[0_2px_8px_rgba(0,102,255,0.4)]">
                    Used last time
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={loginSubmitting}
                  className="w-full h-12 bg-white text-zinc-950 hover:bg-[#e2e2e7] transition-all duration-300 font-bold text-xs tracking-widest uppercase flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-lg active:scale-[0.98] cursor-pointer"
                >
                  {loginSubmitting ? (
                    <span className="flex items-center gap-2 normal-case tracking-normal">
                      <div className="h-3.5 w-3.5 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin"></div>
                      Verifying access...
                    </span>
                  ) : (
                    <span>Sign In</span>
                  )}
                </button>
              </div>
            </form>

            {/* Forgot Password Footer Link */}
            <div className="mt-8 text-center">
              <span onClick={() => alert("Admin credentials are set via environment variables. Contact platform administrator for resets.")} className="text-[10px] text-zinc-600 hover:text-zinc-400 font-medium tracking-wide cursor-pointer transition-all">
                Forgot password?
              </span>
            </div>
          </div>
        </main>

        {/* Console Brand Footer */}
        <footer className="w-full max-w-7xl mx-auto h-8 flex justify-center items-center border-t border-white/[0.03] pt-4 z-20 relative">
          <span className="text-[9px] text-zinc-600 uppercase tracking-widest select-none">
            Powered by Buff <span className="text-[#0066FF] font-semibold">One Webmaster</span>
          </span>
        </footer>
      </div>
    );
  }

  // MAIN APPLICATION SCREEN (DASHBOARD & VIEW CONTROLLER)
  const isEditor = typeof currentView === 'object' && currentView.name === 'editor';
  const stateClass = isEditor ? 'state-build' : 'state-growth';

  return (
    <div className={`${stateClass} min-h-dvh bg-[#09090b] flex flex-col relative pb-12`}>
      
      {/* Centered Floating Capsule Navbar */}
      <div className="w-full sticky top-4 z-40 px-4">
        <header className={`mx-auto w-full capsule-nav h-16 flex items-center justify-between px-6 transition-all duration-300 ${isEditor ? 'max-w-none' : 'max-w-5xl'}`}>
          
          {/* Logo brand styling */}
          <div 
            onClick={() => setCurrentView('websites')} 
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
              onClick={() => setCurrentView('websites')}
              className={`flex items-center gap-2 text-[11px] uppercase tracking-wider font-semibold px-4 py-2 rounded-full transition-all cursor-pointer ${
                currentView === 'websites' 
                  ? 'bg-brand-neon text-[#050508] font-bold shadow-[0_0_12px_rgba(204,255,0,0.15)]' 
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
              }`}
            >
              <Globe size={14} weight={currentView === 'websites' ? 'bold' : 'regular'} />
              Websites
            </button>
            <button
              onClick={() => setCurrentView('deploy')}
              className={`flex items-center gap-2 text-[11px] uppercase tracking-wider font-semibold px-4 py-2 rounded-full transition-all cursor-pointer ${
                currentView === 'deploy' 
                  ? 'bg-brand-neon text-[#050508] font-bold shadow-[0_0_12px_rgba(204,255,0,0.15)]' 
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
              }`}
            >
              <CloudArrowUp size={14} weight={currentView === 'deploy' ? 'bold' : 'regular'} />
              Deploy Site
            </button>
            {isEditor && (
              <button
                className="flex items-center gap-2 text-[11px] uppercase tracking-wider font-bold px-4 py-2 rounded-full bg-brand-neon/10 text-brand-neon border border-brand-neon/20 shadow-[0_0_15px_var(--accent-color-dim)] animate-fade-in"
              >
                <Terminal size={14} weight="bold" />
                IDE: {currentView.site.name}
              </button>
            )}
          </nav>

          {/* Right actions (user status & logout button) */}
          <div className="flex items-center gap-4">
            <div className="hidden lg:flex items-center gap-2 bg-[#111115]/90 border border-white/5 rounded-full px-3 py-1.5 text-xs font-semibold text-zinc-300">
              <span>{user ? user.charAt(0).toUpperCase() + user.slice(1) : 'Admin'}</span>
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
      <main className={`flex-1 flex flex-col p-4 md:p-6 w-full mx-auto relative z-10 mt-6 transition-all duration-300 ${isEditor ? 'max-w-none px-6 md:px-8' : 'max-w-5xl'}`}>
        {!isEditor ? (
          <Dashboard 
            view={currentView} 
            setView={setCurrentView}
            onOpenEditor={(site) => setCurrentView({ name: 'editor', site })} 
          />
        ) : (
          <CodeEditor 
            site={currentView.site} 
            onBack={() => {
              setCurrentView('websites');
            }} 
          />
        )}
      </main>
    </div>
  );
}
