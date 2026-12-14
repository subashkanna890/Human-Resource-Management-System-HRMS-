import React, { useState } from 'react';
import { api } from '../api';
import { Button, Field, Input, Modal } from './ui';

// Without `login` the signed-in person changes their own password; with it, an administrator sets someone else's.
export default function PasswordDialog({ login, onClose, onDone }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (next.length < 8) return setError('Use at least 8 characters');
    if (next !== again) return setError('The two passwords differ');
    try {
      await (login ? api.setPassword(login, next) : api.changePassword(current, next));
      onDone?.(login ? `Password set for ${login}` : 'Password changed');
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Modal open title={login ? `Set password for ${login}` : 'Change password'} onClose={onClose} maxWidth="max-w-sm">
      <form onSubmit={submit} className="p-6 space-y-4">
        {!login && (
          <Field label="Current password">
            <Input type="password" required value={current} autoComplete="current-password" onChange={(e) => setCurrent(e.target.value)} />
          </Field>
        )}
        <Field label="New password">
          <Input type="password" required value={next} autoComplete="new-password" onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Field label="New password again" error={error}>
          <Input type="password" required value={again} autoComplete="new-password" onChange={(e) => setAgain(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">Save</Button>
        </div>
      </form>
    </Modal>
  );
}
