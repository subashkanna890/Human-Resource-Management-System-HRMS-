import React, { useState, useEffect } from 'react';
import { MessageSquare, FileText, Send } from 'lucide-react';
import { api } from '../api';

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
    <div className="bg-white border border-[#E2E8F0] rounded p-4 flex flex-col gap-3">
      <div className="flex items-center gap-2 border-b border-gray-200 pb-2">
        <button
          type="button"
          onClick={() => setMode('comment')}
          className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 ${
            mode === 'comment' ? 'bg-indigo-600 hover:bg-indigo-700 text-white font-semibold' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" /> Send message
        </button>
        <button
          type="button"
          onClick={() => setMode('notification')}
          className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 ${
            mode === 'notification' ? 'bg-indigo-600 hover:bg-indigo-700 text-white font-semibold' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          <FileText className="w-3.5 h-3.5" /> Log note
        </button>
      </div>

      <form onSubmit={handleSend} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={mode === 'comment' ? 'Send a message to followers...' : 'Log an internal HR note...'}
          className="flex-1 border border-gray-300 rounded px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-600"
        />
        <button type="submit" className="o_btn_primary px-3 py-1.5 text-xs flex items-center gap-1">
          <Send className="w-3.5 h-3.5" /> Post
        </button>
      </form>

      <div className="space-y-2.5 max-h-64 overflow-y-auto pt-1">
        {messages.length === 0 && (
          <p className="text-xs text-gray-400 italic">No chatter history yet for this record.</p>
        )}
        {messages.map((m) => (
          <div key={m.id} className="border-l-2 border-indigo-600/40 pl-3 py-1">
            <div className="flex items-center justify-between text-[11px] text-gray-500">
              <span className="font-semibold text-gray-800">{m.author}</span>
              <span>{m.message_type === 'notification' ? 'Internal Note' : 'Message'}</span>
            </div>
            <p className="text-xs text-gray-700 mt-0.5">{m.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
