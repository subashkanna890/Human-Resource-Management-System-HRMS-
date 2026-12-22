import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, Eye, EyeOff, Fingerprint, Loader2, Lock, Mail, X,
} from 'lucide-react';
import Logo from './Logo';
import ForgotPassword from './ForgotPassword';

/**
 * Premium Two-Column Black, White & Golden-Yellow Login Wizard Modal
 * - Desktop: 900px wide, 92vw max, 90dvh max, 14px radius
 * - Left 45%: Black cinematic background, white AixoHR logo, B&W workforce photo,
 *   golden biometric fingerprint badge, "Welcome to AixoHR."
 * - Right 55%: Pure white, 50px inputs (8px radius), password visibility toggle,
 *   Forgot password, golden-yellow primary button with black bold text.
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

  useEffect(() => {
    if (!open) return;
    lastFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = setTimeout(() => {
      emailInputRef.current?.focus();
    }, 80);

    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      lastFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/75 backdrop-blur-[10px] ax-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ax-login-title"
        className="relative w-[900px] max-w-[92vw] max-h-[90dvh] rounded-[14px] overflow-hidden bg-white shadow-[0_36px_90px_-20px_rgba(0,0,0,0.65)] grid md:grid-cols-12 ax-modal-in"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-[8px] border border-[#E5E5E5] bg-white/95 text-[#525252] hover:text-black hover:border-[#FFB800] flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={2} />
        </button>

        {/* LEFT SIDE — 45% Cinematic Black + B&W Photography + Gold */}
        <div className="hidden md:flex md:col-span-5 relative flex-col justify-between p-8 bg-[#000000] text-white overflow-hidden">
          <img
            src="/assets/hero/aixohr-workforce-bw.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-35 grayscale"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black via-black/75 to-black/55"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-16 -right-16 w-56 h-56 rounded-full blur-3xl opacity-25 pointer-events-none"
            style={{ background: 'radial-gradient(circle, #FFB800 0%, transparent 70%)' }}
          />

          <div className="relative z-10">
            <Logo variant="full" height={32} surface="dark" />
          </div>

          <div className="relative z-10 my-6 ax-login-float">
            <div className="inline-flex items-center gap-3 px-4 py-3 rounded-[10px] bg-black/75 border border-[#FFB800]/45 backdrop-blur-sm">
              <div className="w-10 h-10 rounded-[8px] bg-[#FFB800] text-black flex items-center justify-center shrink-0">
                <Fingerprint className="w-5 h-5" strokeWidth={2} />
              </div>
              <div>
                <div className="text-[12px] font-bold text-white leading-tight">Biometric &amp; SSO Ready</div>
                <div className="text-[10.5px] text-white/65 font-mono">RBAC · Encrypted Session</div>
              </div>
            </div>
          </div>

          <div className="relative z-10 space-y-3">
            <h3 className="text-[32px] font-bold tracking-[-0.025em] leading-[1.12]">
              Welcome to
              <br />
              <span className="text-[#FFB800]">AixoHR.</span>
            </h3>
            <p className="text-[13px] text-white/75 leading-relaxed">
              Manage people, attendance, payroll and compliance across borders.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-2 text-[11px] font-medium text-white/60 uppercase tracking-wider">
              <span>India</span>
              <span className="text-[#FFB800]">•</span>
              <span>Oman</span>
              <span className="text-[#FFB800]">•</span>
              <span>Saudi Arabia</span>
              <span className="text-[#FFB800]">•</span>
              <span>UAE</span>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE — 55% Pure White Form */}
        <div className="ax-login-white-panel md:col-span-7 bg-white p-7 sm:p-10 flex flex-col justify-center overflow-y-auto">
          <div className="md:hidden mb-6 pr-8">
            <Logo variant="full" height={28} surface="light" />
          </div>

          {forgot ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 id="ax-login-title" className="text-[26px] font-bold text-[#111111] tracking-[-0.02em]">
                  Reset Password
                </h2>
                <p className="text-[14px] text-[#525252]">
                  Recover access to your AixoHR workspace.
                </p>
              </div>
              <ForgotPassword login={email} onBack={() => setForgot(false)} />
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-5">
              <div className="space-y-1">
                <h2 id="ax-login-title" className="text-[30px] font-bold text-[#111111] tracking-[-0.025em] leading-tight">
                  Sign In
                </h2>
                <p className="text-[14px] text-[#525252]">
                  Access your AixoHR workspace.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ax-login-email" className="block text-[12.5px] font-semibold text-[#111111]">
                  Work email or login ID
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#737373] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.8} />
                  <input
                    ref={emailInputRef}
                    id="ax-login-email"
                    type="text"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className={`w-full h-[50px] pl-11 pr-4 rounded-[8px] border text-[14px] font-medium text-[#111111] bg-white outline-none transition-all ${
                      loginError ? 'border-[#DC2626]' : 'border-[#E5E5E5] focus:border-[#FFB800]'
                    }`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="ax-login-password" className="block text-[12.5px] font-semibold text-[#111111]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setForgot(true)}
                    className="text-[12.5px] font-semibold text-[#111111] hover:text-[#FFB800] underline underline-offset-4 cursor-pointer transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#737373] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.8} />
                  <input
                    id="ax-login-password"
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full h-[50px] pl-11 pr-12 rounded-[8px] border text-[14px] font-medium text-[#111111] bg-white outline-none transition-all ${
                      loginError ? 'border-[#DC2626]' : 'border-[#E5E5E5] focus:border-[#FFB800]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                    className="w-10 h-10 rounded-[6px] text-[#737373] hover:text-[#111111] absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer transition-colors"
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
                className="group w-full h-[50px] rounded-[8px] bg-[#FFB800] hover:bg-[#FF9700] text-[#000000] text-[14px] font-bold uppercase tracking-[0.06em] flex items-center justify-center gap-2.5 hover:-translate-y-[2px] disabled:opacity-65 disabled:cursor-not-allowed disabled:transform-none transition-all cursor-pointer mt-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign In
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>

              <p className="text-[11.5px] text-[#737373] text-center pt-1">
                Protected by role-based access and encrypted sessions.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
