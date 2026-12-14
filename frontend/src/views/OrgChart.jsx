import React, { useState } from 'react';

// Org chart drawn level by level: open someone's team and it appears underneath them.
const DOT = { present: 'bg-emerald-500', on_break: 'bg-amber-500' };

function Avatar({ person, size }) {
  return person.avatar_url ? (
    <img src={person.avatar_url} alt="" className={`${size} rounded-full object-cover border-2 border-[var(--bg)] shadow-[var(--shadow-hover)]`} />
  ) : (
    <span className={`${size} rounded-full bg-[#D4147A] text-white font-extrabold flex items-center justify-center border-2 border-[var(--bg)] shadow-[var(--shadow-hover)]`}>
      {(person.name || '?').charAt(0).toUpperCase()}
    </span>
  );
}

export default function OrgChart({ employees, onOpen }) {
  const [path, setPath] = useState([]); // managers whose teams are open, from the top down
  const byId = new Map(employees.map((e) => [e.id, e]));
  const byName = new Map(employees.map((e) => [e.name, e.id]));
  const reports = new Map();
  const roots = [];
  for (const e of employees) {
    const boss = byId.has(e.manager_id) ? e.manager_id : byName.get(e.manager_name);
    if (!boss || boss === e.id) roots.push(e);
    else reports.set(boss, [...(reports.get(boss) || []), e]);
  }
  // Anyone not reachable from the top is in a reporting loop; show them at the top level.
  const reached = new Set();
  const reach = (id) => {
    if (reached.has(id)) return;
    reached.add(id);
    (reports.get(id) || []).forEach((c) => reach(c.id));
  };
  roots.forEach((r) => reach(r.id));
  employees.forEach((e) => {
    if (!reached.has(e.id)) {
      roots.push(e);
      reach(e.id);
    }
  });

  const toggle = (depth, id) => setPath((p) => (p[depth] === id ? p.slice(0, depth) : [...p.slice(0, depth), id]));

  const row = (members, depth) => (
    <div className="flex flex-wrap justify-center gap-4">
      {members.map((e) => {
        const team = (reports.get(e.id) || []).length;
        const open = path[depth] === e.id;
        return (
          <div key={e.id} className={`w-56 pt-6 relative transition-opacity ${path[depth] && !open ? 'opacity-45' : ''}`}>
            <div className="absolute top-0 left-1/2 -translate-x-1/2"><Avatar person={e} size="w-12 h-12" /></div>
            <div className={`h-full flex flex-col rounded-[var(--radius-card)] border bg-[var(--bg)] overflow-hidden transition-colors ${open ? 'border-[var(--brand-magenta)] shadow-[var(--shadow-hover)]' : 'border-[var(--border)]'}`}>
              <button type="button" onClick={() => onOpen(e)} className="relative px-3 pt-8 pb-3 text-center cursor-pointer hover:bg-[var(--bg-soft)] flex-1 transition-colors">
                <span className={`absolute top-8 right-3 w-2.5 h-2.5 rounded-full ${DOT[e.attendance_state] || 'bg-[var(--border-strong)]'}`} />
                <div className="px-3 text-[14px] font-extrabold text-[var(--ink)] truncate">{e.name}</div>
                <div className="text-[12px] font-semibold text-[var(--text-muted)]">{e.job_title}</div>
              </button>
              {team > 0 && (
                <button type="button" onClick={() => toggle(depth, e.id)}
                  className={`w-full min-h-[36px] py-2 text-[12px] font-extrabold cursor-pointer transition-colors ${open ? 'bg-[#D4147A] text-white' : 'bg-[var(--bg-soft)] text-[var(--brand-magenta)] hover:bg-[var(--brand-magenta-soft)]'}`}>
                  {open ? '▾' : '▸'} {team} {team === 1 ? 'person' : 'people'}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  const levels = [];
  const above = new Set();
  for (let depth = 0; depth < path.length; depth += 1) {
    const boss = byId.get(path[depth]);
    above.add(path[depth]);
    const team = (reports.get(path[depth]) || []).filter((c) => !above.has(c.id));
    if (!boss || !team.length) break;
    levels.push(
      <div key={boss.id} className="mt-6">
        <div className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-800">
          <Avatar person={boss} size="w-7 h-7 text-xs" /> {boss.name}
        </div>
        <div className="mx-auto w-px h-3 bg-slate-400" />
        <div className="mx-6 h-3 border-t border-x border-slate-400 rounded-t-lg mb-3" />
        {row(team, depth + 1)}
      </div>,
    );
  }

  return (
    <div className="p-6 w-full">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[20px] font-extrabold text-[var(--ink)]">Organization Chart</h3>
        {path.length > 0 && (
          <button type="button" onClick={() => setPath([])} className="text-[13px] font-extrabold text-[var(--brand-magenta)] hover:underline cursor-pointer">Top level</button>
        )}
      </div>
      {row(roots, 0)}
      {levels}
    </div>
  );
}
