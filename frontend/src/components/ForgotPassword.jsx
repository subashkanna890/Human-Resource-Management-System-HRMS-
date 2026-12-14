import React, { useState } from 'react';
import { api } from '../api';
import { Button, Input } from './ui';

export default function ForgotPassword({ login, onBack }) {
  const [email, setEmail] = useState(login);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (!sent) {
        setMessage((await api.forgotPassword(email)).message);
        setSent(true);
      } else {
        setMessage((await api.resetPassword(email, code, password)).message);
        setDone(true);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <form onSubmit={submit} className="p-6 space-y-4">
      <p className="text-[16px] font-extrabold text-[var(--ink)]">Reset password</p>
      {message && (
        <p className="text-[13px] font-semibold text-[var(--success-text)] bg-[var(--success-soft)] border border-[var(--success-border)] px-3.5 py-2.5 rounded-[var(--radius-control)]">
          {message}
        </p>
      )}
      {!done && (
        <>
          <Input required placeholder="Your email or username" value={email} disabled={sent} onChange={(e) => setEmail(e.target.value)} />
          {sent && <Input required inputMode="numeric" placeholder="6-digit code from the email" value={code} onChange={(e) => setCode(e.target.value)} />}
          {sent && <Input type="password" required minLength={8} autoComplete="new-password" placeholder="New password (8 characters or more)" value={password} onChange={(e) => setPassword(e.target.value)} />}
          {error && <p className="text-[12px] font-semibold text-[var(--danger-text)]">{error}</p>}
          <Button type="submit" variant="primary" className="w-full">
            {sent ? 'Change password' : 'Send code'}
          </Button>
        </>
      )}
      <button type="button" onClick={onBack} className="w-full text-[13px] font-bold text-[var(--brand-magenta)] hover:underline cursor-pointer">
        Back to sign in
      </button>
    </form>
  );
}
