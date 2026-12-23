import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, X } from 'lucide-react';
import Logo from './Logo';
import { AixoBusyLoader } from './AixoMotion';
import ForgotPassword from './ForgotPassword';

/**
 * Original AixoHR Two-Column Login Wizard
 * Features an original animated HR org / biometric constellation SVG in brand Pink, Orange & Gold.
 */
export default function LoginModal({
  open,
  onClose,
  onSubmit,
  email,
  setEmail,
  password,
  setPassword,
  loginError,
  loading = false,
  forgot,
  setForgot,
}) {
  const [showPwd, setShowPwd] = useState(false);
  const emailInputRef = useRef(null);
  const lastFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    lastFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = setTimeout(() => {
      emailInputRef.current?.focus();
    }, 80);

    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current?.();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      lastFocusRef.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#101014]/65 backdrop-blur-[12px] ax-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ax-login-title"
        className="relative w-[880px] max-w-[92vw] max-h-[90dvh] rounded-[24px] overflow-hidden bg-white shadow-[0_36px_90px_-20px_rgba(16,16,20,0.5)] grid md:grid-cols-12 ax-modal-in"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full border border-[#E5E7EB] bg-white text-[#5F626E] hover:text-[#101014] hover:border-[#D41473] flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={2} />
        </button>

        {/* Left Panel — Corporate Workforce Photography + Animated HR Constellation */}
        <div className="hidden md:flex md:col-span-5 relative flex-col justify-between p-8 bg-[#101014] text-white overflow-hidden">
          <img
            src="/assets/hero/aixohr-workforce-bw.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-28 grayscale"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#101014] via-[#101014]/82 to-[#101014]/65"
          />
          <div
            aria-hidden="true"
            className="absolute -top-20 -right-16 w-64 h-64 rounded-full blur-3xl opacity-35 pointer-events-none"
            style={{ background: 'radial-gradient(circle, #D41473 0%, #FF5C16 60%, transparent 72%)' }}
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-24 -left-16 w-60 h-60 rounded-full blur-3xl opacity-22 pointer-events-none"
            style={{ background: 'radial-gradient(circle, #FFB800 0%, transparent 70%)' }}
          />

          <div className="relative z-10">
            <Logo variant="full" height={32} surface="dark" />
          </div>

          {/* Original Animated HR / Biometric Network SVG */}
          <div className="relative z-10 my-4 flex items-center justify-center">
            <svg viewBox="0 0 240 160" className="w-full h-auto ax-soft-bob" aria-hidden="true">
              <defs>
                <linearGradient id="axOrbGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#D41473" />
                  <stop offset="55%" stopColor="#FF5C16" />
                  <stop offset="100%" stopColor="#FFB800" />
                </linearGradient>
              </defs>
              <line x1="120" y1="80" x2="48" y2="42" stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" strokeDasharray="3 3" />
              <line x1="120" y1="80" x2="194" y2="44" stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" strokeDasharray="3 3" />
              <line x1="120" y1="80" x2="54" y2="122" stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" strokeDasharray="3 3" />
              <line x1="120" y1="80" x2="190" y2="120" stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" strokeDasharray="3 3" />

              <circle cx="120" cy="80" r="38" fill="none" stroke="rgba(212,20,115,0.32)" strokeWidth="1" className="ax-bio-ring" />
              <circle cx="120" cy="80" r="24" fill="url(#axOrbGrad)" />
              <text x="120" y="84" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">HR</text>

              {[
                { x: 48, y: 42, c: '#D41473', t: 'People' },
                { x: 194, y: 44, c: '#FF5C16', t: 'Sync' },
                { x: 54, y: 122, c: '#FFB800', t: 'Leave' },
                { x: 190, y: 120, c: '#D41473', t: 'Pay' },
              ].map((n) => (
                <g key={n.t}>
                  <rect x={n.x - 24} y={n.y - 12} width="48" height="24" rx="12" fill="#18181F" stroke={n.c} strokeWidth="1.2" />
                  <text x={n.x} y={n.y + 3.5} textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
                    {n.t}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="relative z-10 space-y-2.5">
            <h3 className="text-[26px] font-extrabold tracking-[-0.03em] leading-tight">
              Your Workforce,{' '}
              <span className="bg-gradient-to-r from-[#D41473] via-[#FF5C16] to-[#FFB800] bg-clip-text text-transparent">
                In Sync.
              </span>
            </h3>
            <p className="text-[13px] text-white/65 leading-relaxed">
              Multi-country HR, biometric attendance, leave approvals, and automated payroll in one workspace.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-x-2 text-[11px] font-semibold text-white/55">
              <span>India</span>
              <span className="text-[#D41473]">•</span>
              <span>Oman</span>
              <span className="text-[#FF5C16]">•</span>
              <span>Saudi Arabia</span>
              <span className="text-[#FFB800]">•</span>
              <span>UAE</span>
            </div>
          </div>
        </div>

        {/* Right Panel — Pure White Form */}
        <div className="ax-login-white-panel md:col-span-7 bg-white p-7 sm:p-10 flex flex-col justify-center overflow-y-auto">
          <div className="md:hidden mb-6 pr-8">
            <Logo variant="full" height={28} surface="light" />
          </div>

          {forgot ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 id="ax-login-title" className="text-[26px] font-extrabold text-[#101014] tracking-[-0.03em]">
                  Reset Password
                </h2>
                <p className="text-[14px] text-[#5F626E]">Recover access to your AixoHR workspace.</p>
              </div>
              <ForgotPassword login={email} onBack={() => setForgot(false)} />
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-5">
              <div className="space-y-1">
                <h2 id="ax-login-title" className="text-[28px] font-extrabold text-[#101014] tracking-[-0.03em] leading-tight">
                  Sign in to aixohr
                </h2>
                <p className="text-[14px] text-[#5F626E]">
                  Enter your work email or login ID to continue.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ax-login-email" className="block text-[12.5px] font-bold text-[#101014]">
                  Work email or login ID
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#7D8291] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.85} />
                  <input
                    ref={emailInputRef}
                    id="ax-login-email"
                    type="text"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className={`w-full h-[50px] pl-11 pr-4 rounded-[12px] border text-[14px] font-medium text-[#101014] bg-white outline-none transition-all ${
                      loginError ? 'border-[#DC2626]' : 'border-[#E5E7EB] focus:border-[#D41473]'
                    }`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="ax-login-password" className="block text-[12.5px] font-bold text-[#101014]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setForgot(true)}
                    className="text-[12.5px] font-bold text-[#D41473] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#7D8291] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.85} />
                  <input
                    id="ax-login-password"
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full h-[50px] pl-11 pr-12 rounded-[12px] border text-[14px] font-medium text-[#101014] bg-white outline-none transition-all ${
                      loginError ? 'border-[#DC2626]' : 'border-[#E5E7EB] focus:border-[#D41473]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                    className="w-10 h-10 rounded-[8px] text-[#7D8291] hover:text-[#101014] absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {loginError && (
                  <p role="alert" className="text-[12.5px] font-semibold text-[#DC2626] pt-1">
                    {loginError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="group w-full h-[50px] rounded-[12px] text-white text-[15px] font-bold flex items-center justify-center gap-2.5 shadow-[0_12px_28px_-10px_rgba(212,20,115,0.55)] hover:-translate-y-[2px] hover:brightness-105 disabled:opacity-65 disabled:cursor-not-allowed disabled:transform-none transition-all cursor-pointer mt-2"
                style={{ background: 'linear-gradient(115deg, #D41473 0%, #FF5C16 100%)' }}
              >
                {loading ? (
                  <>
                    <AixoBusyLoader active={loading} size={20} delayMs={180} />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign In
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>

              <p className="text-[11.5px] text-[#7D8291] text-center pt-1">
                Role-based workspace access · Encrypted sessions
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
