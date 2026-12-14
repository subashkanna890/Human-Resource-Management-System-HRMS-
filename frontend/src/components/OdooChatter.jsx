import React, { useState, useEffect } from 'react';
import { MessageSquare, FileText, Send } from 'lucide-react';
import { api } from '../api';
import { Button, Input } from './ui';

export default function OdooChatter({ modelName, resId, author = 'HR Administrator' }) {
  const [messages, setMessages] = useState([]);
  const [mode, setMode] = useState('comment'); // comment | notification
  const [text, setText] = useState('');

  const load = async () => {
    if (!resId) return;
    try {
      const data = await api.getChatter(modelName, resId);
      setMessages(data);
    } catch {
      setMessages([]);
    }
  };

  useEffect(() => {
    load();
  }, [modelName, resId]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    await api.postChatter({
      model_name: modelName,
      res_id: resId,
      author,
      body: text.trim(),
      message_type: mode,
    });
    setText('');
    load();
  };

  return (
    <div className="bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 flex flex-col gap-3.5">
      <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
        <Button
          variant={mode === 'comment' ? 'primary' : 'ghost'}
          size="sm"
          onClick={() => setMode('comment')}
        >
          <MessageSquare className="w-4 h-4" strokeWidth={1.75} /> Send message
        </Button>
        <Button
          variant={mode === 'notification' ? 'primary' : 'ghost'}
          size="sm"
          onClick={() => setMode('notification')}
        >
          <FileText className="w-4 h-4" strokeWidth={1.75} /> Log note
        </Button>
      </div>

      <form onSubmit={handleSend} className="flex gap-2">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={mode === 'comment' ? 'Send a message to followers...' : 'Log an internal HR note...'}
          className="flex-1"
        />
        <Button type="submit" variant="primary" size="md">
          <Send className="w-4 h-4" strokeWidth={1.75} /> Post
        </Button>
      </form>

      <div className="space-y-2.5 max-h-64 overflow-y-auto nx-scroll pt-1">
        {messages.length === 0 && (
          <p className="text-[12px] font-semibold text-[var(--text-muted)]">No chatter history yet for this record.</p>
        )}
        {messages.map((m) => (
          <div key={m.id} className="rounded-[var(--radius-control)] bg-[var(--bg-soft)] border-l-[3px] border-l-[var(--brand-magenta)] px-3.5 py-2.5">
            <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
              <span className="font-extrabold text-[var(--ink)]">{m.author}</span>
              <span className="font-semibold">{m.message_type === 'notification' ? 'Internal Note' : 'Message'}</span>
            </div>
            <p className="text-[13px] font-semibold text-[var(--ink)] mt-1">{m.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
