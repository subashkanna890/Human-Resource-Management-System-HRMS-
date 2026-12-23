import React, { useMemo, useState } from 'react';
import {
  CheckCircle2, Circle, Eye, EyeOff, KeyRound, Lock, ShieldCheck, X,
} from 'lucide-react';
import { api } from '../api';
import { AixoBusyLoader } from './AixoMotion';

function getStrength(pwd = '') {
  if (!pwd) return { score: 0, label: '', color: 'transparent' };
  let score = 0;
  if (pwd.length >= 8) score += 1;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
  if (/\d/.test(pwd)) score += 1;
  if (/[^A-Za-z0-9]/.test(pwd) || pwd.length >= 12) score += 1;
  const map = {
    1: { label: 'Weak', color: '#DC2626' },
    2: { label: 'Fair', color: '#F59E0B' },
    3: { label: 'Good', color: '#3B82F6' },
    4: { label: 'Strong', color: '#16A34A' },
  };
  return { score, ...(map[score] || map[1]) };
}

// Without `login` the signed-in person changes their own password; with it, an administrator sets someone else's.
export default function PasswordDialog({ login, onClose, onDone }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showAgain, setShowAgain] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const strength = useMemo(() => getStrength(next), [next]);
  const hasMinLen = next.length >= 8;
  const matches = Boolean(next) && next === again;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!hasMinLen) return setError('Use at least 8 characters');
    if (next !== again) return setError('The two passwords do not match');
    setSaving(true);
    try {
      await (login ? api.setPassword(login, next) : api.changePassword(current, next));
      onDone?.(login ? `Password set for ${login}` : 'Password changed successfully');
      onClose();
    } catch (err) {
      setError(err?.message || 'Unable to update password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[4px] ax-fade-in">
      <div className="w-full max-w-[440px] rounded-[20px] bg-[var(--bg-modal)] border border-[var(--border-primary)] shadow-[var(--shadow-overlay)] overflow-hidden ax-modal-in">
        {/* Header with soft AixoHR accent tint */}
        <div
          className="px-6 py-5 border-b border-[var(--border-primary)] flex items-start justify-between gap-4"
          style={{ background: 'var(--banner-bg)' }}
        >
          <div className="flex items-center gap-3.5">
            <div
              className="w-11 h-11 rounded-[14px] flex items-center justify-center text-white shrink-0 shadow-[0_6px_16px_-6px_rgba(212,20,115,0.45)]"
              style={{ background: 'linear-gradient(115deg, #D41473 0%, #FF5C16 100%)' }}
            >
              <ShieldCheck className="w-5 h-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-[17px] font-extrabold text-[var(--text-primary)] leading-snug">
                {login ? 'Set User Password' : 'Change Password'}
              </h2>
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5 truncate max-w-[260px]">
                {login ? `Updating credentials for ${login}` : 'Keep your AixoHR account secure'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close password dialog"
            className="w-8 h-8 rounded-[10px] flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={submit} className="p-6 space-y-4">
          {!login && (
            <div className="space-y-1.5">
              <label className="block text-[12.5px] font-bold text-[var(--text-primary)]">
                Current password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showCurrent ? 'text' : 'password'}
                  required
                  value={current}
                  autoComplete="current-password"
                  placeholder="Enter current password"
                  onChange={(e) => { setCurrent(e.target.value); setError(''); }}
                  className="w-full h-[46px] pl-10 pr-11 rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                  className="w-9 h-9 rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer"
                >
                  {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-[12.5px] font-bold text-[var(--text-primary)]">
              New password
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showNext ? 'text' : 'password'}
                required
                value={next}
                autoComplete="new-password"
                placeholder="Create a strong password"
                onChange={(e) => { setNext(e.target.value); setError(''); }}
                className="w-full h-[46px] pl-10 pr-11 rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70"
              />
              <button
                type="button"
                onClick={() => setShowNext((v) => !v)}
                aria-label={showNext ? 'Hide new password' : 'Show new password'}
                className="w-9 h-9 rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer"
              >
                {showNext ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* 4-Segment Strength Bar */}
            {next && (
              <div className="pt-1.5 space-y-1">
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((seg) => (
                    <div
                      key={seg}
                      className="h-1.5 rounded-full transition-colors duration-200"
                      style={{
                        backgroundColor: seg <= strength.score ? strength.color : 'var(--border-primary)',
                      }}
                    />
                  ))}
                </div>
                <div className="text-[11.5px] font-bold text-right" style={{ color: strength.color }}>
                  {strength.label}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-[12.5px] font-bold text-[var(--text-primary)]">
              Confirm new password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showAgain ? 'text' : 'password'}
                required
                value={again}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                onChange={(e) => { setAgain(e.target.value); setError(''); }}
                className="w-full h-[46px] pl-10 pr-11 rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70"
              />
              <button
                type="button"
                onClick={() => setShowAgain((v) => !v)}
                aria-label={showAgain ? 'Hide confirmation password' : 'Show confirmation password'}
                className="w-9 h-9 rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer"
              >
                {showAgain ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Live Checklist */}
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-[12px]">
            <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: hasMinLen ? 'var(--success-text)' : 'var(--text-secondary)' }}>
              {hasMinLen ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
              At least 8 characters
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: matches ? 'var(--success-text)' : 'var(--text-secondary)' }}>
              {matches ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
              Passwords match
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-[10px] border text-[12.5px] font-semibold"
              style={{
                backgroundColor: 'var(--danger-soft)',
                borderColor: 'var(--danger-border)',
                color: 'var(--danger-text)',
              }}
            >
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-primary)]">
            <button
              type="button"
              onClick={onClose}
              className="h-[42px] px-4 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[13.5px] font-semibold text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-[42px] px-5 rounded-[10px] text-white text-[13.5px] font-bold inline-flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-60 cursor-pointer transition-all"
              style={{ background: 'linear-gradient(115deg, #D41473 0%, #FF5C16 100%)' }}
            >
              <AixoBusyLoader active={saving} size={18} delayMs={180} />
              {saving ? 'Updating…' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
