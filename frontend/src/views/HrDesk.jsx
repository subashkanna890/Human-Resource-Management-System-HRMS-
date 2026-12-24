import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { activeCompanyId } from '../utils/companyScope';

/* Requests & loans, interviews, onboarding & documents, training and company set-up. */

const HR = ['hr_admin', 'system_admin'];
const field = 'mt-1 w-full border border-[var(--border-primary)] rounded-lg px-3 py-2 text-sm bg-[var(--bg-card)] text-[var(--text-primary)]';
const card = 'bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-xl p-4 sm:p-5';
const tone = { approved: 'text-emerald-600', passed: 'text-emerald-600', refused: 'text-red-600', failed: 'text-red-600', pending: 'text-amber-600', scheduled: 'text-amber-600' };
const Status = ({ value }) => <span className={`font-bold capitalize ${tone[value] || ''}`}>{String(value).replace('_', ' ')}</span>;
const Small = ({ children, ...p }) => <button type="button" className="o_btn_secondary px-2.5 py-1 text-xs mr-1.5" {...p}>{children}</button>;

function Form({ title, fields, initial = {}, onSave, submit = 'Save', onCancel }) {
  const blank = () => Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? f.value ?? (f.type === 'checkbox' ? false : '')]));
  const [v, setV] = useState(blank);
  const [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    const out = {};
    fields.forEach((f) => {
      if (f.when && !f.when(v)) return;
      if (f.name.endsWith('_id')) out[f.name] = v[f.name] === '' ? 0 : Number(v[f.name]);
      else if (f.type === 'number') out[f.name] = v[f.name] === '' ? 0 : Number(v[f.name]);
      else out[f.name] = v[f.name];
    });
    if (await onSave(out)) setV(blank());
    setBusy(false);
  };
  return (
    <form onSubmit={send} className={card}>
      <h3 className="font-bold text-sm mb-3">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {fields.filter((f) => !f.when || f.when(v)).map((f) => (
          <label key={f.name} className="text-xs font-semibold text-[var(--text-secondary)]">
            {f.label}
            {f.options ? (
              <select className={field} required={f.required} value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })}>
                <option value="">Choose…</option>
                {f.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            ) : f.type === 'checkbox' ? (
              <input type="checkbox" className="block mt-2 w-4 h-4" checked={!!v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.checked })} />
            ) : (
              <input className={field} type={f.type || 'text'} step={f.type === 'number' ? 'any' : undefined} required={f.required}
                value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} />
            )}
          </label>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={busy} className="o_btn_primary px-4 py-2 text-sm">{submit}</button>
        {onCancel && <button type="button" className="o_btn_secondary px-4 py-2 text-sm" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

function Table({ title, columns, rows, empty = 'Nothing here yet.' }) {
  return (
    <div className={card}>
      <h3 className="font-bold text-sm mb-2">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-[var(--text-secondary)]">{empty}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-[var(--text-secondary)]">{columns.map(([h]) => <th key={h} className="py-2 pr-4 whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id ?? i} className="border-t border-[var(--border-primary)] align-top">
                  {columns.map(([h, show]) => <td key={h} className="py-2 pr-4">{show(r)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function useRows(path) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!path) return;
    try { setRows(await api.desk('GET', path)); setError(''); } catch (e) { setError(e.message); }
  }, [path]);
  useEffect(() => { load(); }, [load]);
  return [rows, load, error];
}

export default function HrDesk({ section, data, user, notify }) {
  const hr = HR.includes(user?.role_key);
  const company = activeCompanyId() || data?.companies?.[0]?.id || 0;
  const employees = (data?.employees || []).filter((e) => e.active !== false && (!hr || !company || e.company_id === Number(company)));
  const people = employees.map((e) => [e.id, `${e.name} (${e.employee_code})`]);
  const run = async (method, path, body, done, reload) => {
    try {
      await api.desk(method, path, body);
      if (done) notify(done);
      reload?.();
      return true;
    } catch (e) {
      notify(e.message);
      return false;
    }
  };
  const props = { hr, company: Number(company), people, employees, run, user, data, notify };
  const View = { hr_settlement: Settlement, hr_requests: Requests, hr_hiring: Interviews, hr_onboarding: Onboarding, hr_training: Training, hr_setup: Setup }[section];
  return (
    <div className="flex-1 min-h-0 overflow-y-auto nx-scroll">
      <div className="max-w-[1280px] mx-auto w-full p-4 sm:p-6 space-y-4">{hr && data?.companies?.length > 1 && (
          <p className="text-xs text-[var(--text-secondary)]">Company: <b>{data.companies.find((c) => c.id === Number(company))?.name}</b> (change it from the top bar)</p>
        )}
        {View && <View key={company} {...props} />}</div>
    </div>
  );
}

function Requests({ hr, people, run, user }) {
  const [rows, load, error] = useRows('/requests');
  const [loans, loadLoans] = useRows('/loans');
  const [balances] = useRows(user?.employee_id ? `/leave-balances/${user.employee_id}` : '');
  const reload = () => { load(); loadLoans(); };
  const act = (r, action) => run('POST', `/requests/${r.id}/action`, { action }, `Request ${action === 'approve' ? 'approved' : action === 'refuse' ? 'refused' : 'cancelled'}`, reload);
  const fields = [
    ...(hr ? [{ name: 'employee_id', label: 'Employee', options: people, required: true }] : []),
    { name: 'kind', label: 'Type', required: true, value: 'general', options: [['general', 'General request'], ['advance', 'Salary advance'], ['loan', 'Loan'], ['compoff', 'Comp-off for extra work']] },
    { name: 'subject', label: 'Subject', required: true, when: (v) => v.kind === 'general' },
    { name: 'amount', label: 'Amount', type: 'number', required: true, when: (v) => v.kind === 'loan' || v.kind === 'advance' },
    { name: 'months', label: 'Repay over (months)', type: 'number', value: 1, when: (v) => v.kind === 'loan' || v.kind === 'advance' },
    { name: 'work_date', label: 'Date you worked', type: 'date', required: true, when: (v) => v.kind === 'compoff' },
    { name: 'amount', label: 'Days', options: [[1, 'One day'], [0.5, 'Half day']], required: true, when: (v) => v.kind === 'compoff' },
    { name: 'details', label: 'Details' },
  ];
  // The two "amount" inputs never show together; keep one of each name.
  const unique = (v) => v.filter((f, i) => v.findIndex((o) => o.name === f.name) === i);
  const amountField = { name: 'amount', label: 'Amount (or days for comp-off)', type: 'number', when: (v) => v.kind !== 'general' };
  return (
    <>
      {error && <p className="text-red-600 text-sm">{error}</p>}
      {balances.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {balances.map((b) => (
            <div key={b.leave_type} className={card}>
              <div className="text-2xl font-extrabold">{b.left}</div>
              <div className="text-xs text-[var(--text-secondary)]">{b.leave_type} left of {b.entitled}</div>
            </div>
          ))}
        </div>
      )}
      <Form title="New request" submit="Send request" fields={unique(fields.map((f) => (f.name === 'amount' ? amountField : f)))}
        onSave={(v) => run('POST', '/requests', { ...v, employee_id: Number(v.employee_id || 0) }, 'Request sent', reload)} />
      <Table title="Requests" rows={rows} columns={[
        ['Employee', (r) => r.employee_name],
        ['Request', (r) => <>{r.subject}{r.details && <div className="text-xs text-[var(--text-secondary)]">{r.details}</div>}</>],
        ['Amount', (r) => (r.kind === 'loan' || r.kind === 'advance' ? `${r.amount.toLocaleString()} over ${r.months} month(s)` : r.kind === 'compoff' ? `${r.amount} day, ${r.work_date}` : '')],
        ['Status', (r) => <><Status value={r.state} />{r.waiting_for && <div className="text-xs">waiting for {r.waiting_for === 'hr' ? 'HR' : 'manager'}</div>}</>],
        ['', (r) => <>{r.can_decide && <><Small onClick={() => act(r, 'approve')}>Approve</Small><Small onClick={() => act(r, 'refuse')}>Refuse</Small></>}{r.can_cancel && <Small onClick={() => act(r, 'cancel')}>Cancel</Small>}</>],
      ]} />
      <Table title="Loans and advances" rows={loans} columns={[
        ['Employee', (l) => l.employee_name], ['Type', (l) => <span className="capitalize">{l.kind}</span>],
        ['Total', (l) => l.principal.toLocaleString()], ['Per month', (l) => l.monthly.toLocaleString()],
        ['Recovered', (l) => l.recovered.toLocaleString()], ['Outstanding', (l) => l.outstanding.toLocaleString()],
        ['Status', (l) => <Status value={l.status} />],
        ['', (l) => hr && l.status !== 'closed' && <Small onClick={() => run('PATCH', `/loans/${l.id}`, { status: l.status === 'paused' ? 'active' : 'paused' }, 'Saved', loadLoans)}>{l.status === 'paused' ? 'Resume' : 'Pause'}</Small>],
      ]} />
    </>
  );
}

function Interviews({ run, data, company }) {
  const [rows, load, error] = useRows('/interviews');
  const applicants = (data?.applicants || []).filter((a) => !company || a.company_id === company).map((a) => [a.id, `${a.partner_name} — ${a.job_name}`]);
  const [editing, setEditing] = useState(null);
  const fields = [
    { name: 'applicant_id', label: 'Applicant', options: applicants, required: true },
    { name: 'starts_at', label: 'Date and time', type: 'datetime-local', required: true },
    { name: 'interviewer', label: 'Interviewer' },
    { name: 'mode', label: 'Mode', value: 'in_person', options: [['in_person', 'In person'], ['video', 'Video call'], ['phone', 'Phone']] },
    { name: 'location', label: 'Room or meeting link' },
    ...(editing ? [
      { name: 'status', label: 'Status', options: [['scheduled', 'Scheduled'], ['done', 'Done'], ['cancelled', 'Cancelled'], ['no_show', 'Did not attend']] },
      { name: 'rating', label: 'Rating (0 to 5)', type: 'number' },
      { name: 'feedback', label: 'Feedback' },
    ] : []),
  ];
  const save = async (v) => {
    const body = { ...v, applicant_id: Number(v.applicant_id) };
    const ok = await run(editing ? 'PUT' : 'POST', editing ? `/interviews/${editing.id}` : '/interviews', body, 'Interview saved', load);
    if (ok) setEditing(null);
    return ok;
  };
  return (
    <>
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <Form key={editing?.id || 'new'} title={editing ? `Interview with ${editing.applicant_name}` : 'Schedule an interview'} fields={fields}
        initial={editing || {}} onSave={save} onCancel={editing ? () => setEditing(null) : undefined} />
      <Table title="Interviews" rows={rows} columns={[
        ['Applicant', (r) => r.applicant_name], ['When', (r) => r.starts_at.replace('T', ' ')], ['Interviewer', (r) => r.interviewer],
        ['Where', (r) => r.location || r.mode.replace('_', ' ')], ['Status', (r) => <Status value={r.status} />],
        ['Rating', (r) => (r.rating ? `${r.rating}/5` : '')], ['', (r) => <Small onClick={() => setEditing(r)}>Update</Small>],
      ]} />
    </>
  );
}

function Onboarding({ hr, people, run, user, notify }) {
  const [tasks, load] = useRows('/onboarding');
  const [docs, loadDocs] = useRows('/documents');
  const [expiring] = useRows('/expiring');
  const [who, setWho] = useState('');
  const shown = who ? tasks.filter((t) => t.employee_id === Number(who)) : tasks;
  const upload = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const { title, expiry, employee_id, file } = Object.fromEntries(new FormData(form));
    if (file.size > 5 * 1024 * 1024) return notify('The file must be under 5 MB');
    const content = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const ok = await run('POST', '/documents', { title, expiry, employee_id: Number(employee_id || user.employee_id), filename: file.name, content }, 'Uploaded', loadDocs);
    if (ok) form.reset();
    return ok;
  };
  const open = async (d) => {
    try {
      const full = await api.desk('GET', `/documents/${d.id}`);
      const a = document.createElement('a');
      a.href = `data:application/octet-stream;base64,${full.content}`;
      a.download = full.filename;
      a.click();
    } catch (e) { notify(e.message); }
  };
  return (
    <>
      {hr && (
        <label className="block text-xs font-semibold max-w-sm">
          Show employee
          <select className={field} value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Everyone</option>
            {people.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      )}
      {expiring.length > 0 && (
        <Table title="Expired or expiring in 60 days" rows={expiring} columns={[
          ['Employee', (d) => d.employee_name], ['Document', (d) => d.title], ['Expiry', (d) => d.expiry],
          ['', (d) => <span className={`font-bold ${d.days_left < 0 ? 'text-red-600' : 'text-amber-600'}`}>{d.days_left < 0 ? 'Expired' : `${d.days_left} days left`}</span>],
        ]} />
      )}
      <Table title={`Onboarding checklist (${shown.filter((t) => t.done).length} of ${shown.length} done)`} rows={shown} columns={[
        ['Employee', (t) => t.employee_name], ['Task', (t) => t.title], ['By', (t) => (t.owner === 'hr' ? 'HR' : 'Employee')],
        ['Done', (t) => <input type="checkbox" className="w-4 h-4" checked={t.done} disabled={!hr && !(t.owner === 'employee' && t.employee_id === user.employee_id)}
          onChange={() => run('PATCH', `/onboarding/${t.id}/toggle`, undefined, '', load)} />],
        ['On', (t) => t.done_on],
      ]} />
      {hr && who && <Form title="Add a task" fields={[{ name: 'title', label: 'Task', required: true }, { name: 'owner', label: 'Done by', value: 'hr', options: [['hr', 'HR'], ['employee', 'Employee']] }]}
        onSave={(v) => run('POST', '/onboarding', { ...v, employee_id: Number(who) }, 'Task added', load)} />}
      <form onSubmit={upload} className={card}>
        <h3 className="font-bold text-sm mb-3">Upload a document</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {hr && <label className="text-xs font-semibold">Employee<select name="employee_id" required className={field}><option value="">Choose…</option>{people.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
          <label className="text-xs font-semibold">Title<input name="title" required className={field} placeholder="Passport, visa…" /></label>
          <label className="text-xs font-semibold">Expires on<input name="expiry" type="date" className={field} /></label>
          <label className="text-xs font-semibold">File<input name="file" type="file" required accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" className={field} /></label>
        </div>
        <button type="submit" className="o_btn_primary px-4 py-2 text-sm mt-3">Upload</button>
      </form>
      <Table title="Documents" rows={docs} columns={[
        ['Title', (d) => d.title], ['Employee', (d) => people.find(([id]) => id === d.employee_id)?.[1] || (d.applicant_id ? 'Applicant' : '')],
        ['File', (d) => d.filename], ['Expires', (d) => d.expiry],
        ['', (d) => <><Small onClick={() => open(d)}>Download</Small>{hr && <Small onClick={() => window.confirm('Delete this document?') && run('DELETE', `/documents/${d.id}`, undefined, 'Deleted', loadDocs)}>Delete</Small>}</>],
      ]} />
    </>
  );
}

function Training({ hr, company, people, run }) {
  const [courses, loadCourses] = useRows('/courses');
  const [sessions, loadSessions] = useRows('/training-sessions');
  const [rows, load] = useRows('/enrolments');
  const [questions, setQuestions] = useState([]);
  const [chosen, setChosen] = useState([]);
  const [taking, setTaking] = useState(null);
  const [answers, setAnswers] = useState([]);
  const courseOptions = courses.map((c) => [c.id, c.title]);
  const test = courses.find((c) => c.id === taking?.course_id);

  const addQuestion = (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const options = [f.a, f.b, f.c, f.d].filter((x) => x?.trim());
    if (Number(f.answer) >= options.length) return;
    setQuestions([...questions, { q: f.q, options, answer: Number(f.answer) }]);
    e.currentTarget.reset();
  };

  if (taking && test) {
    return (
      <div className={card}>
        <h3 className="font-bold mb-3">{test.title} — pass mark {test.pass_mark}%</h3>
        {test.questions.map((q, i) => (
          <fieldset key={i} className="mb-4">
            <legend className="font-semibold text-sm mb-1">{i + 1}. {q.q}</legend>
            {q.options.map((o, j) => (
              <label key={j} className="flex items-center gap-2 text-sm py-1">
                <input type="radio" name={`q${i}`} checked={answers[i] === j} onChange={() => setAnswers(Object.assign([...answers], { [i]: j }))} /> {o}
              </label>
            ))}
          </fieldset>
        ))}
        <button type="button" className="o_btn_primary px-4 py-2 text-sm mr-2" disabled={test.questions.some((_, i) => answers[i] === undefined)}
          onClick={async () => { if (await run('POST', `/enrolments/${taking.id}/submit`, { answers }, 'Test submitted', load)) setTaking(null); }}>Submit answers</button>
        <button type="button" className="o_btn_secondary px-4 py-2 text-sm" onClick={() => setTaking(null)}>Back</button>
      </div>
    );
  }

  return (
    <>
      <Table title="Training and results" rows={rows} columns={[
        ['Employee', (r) => r.employee_name], ['Course', (r) => r.course_title], ['Status', (r) => <Status value={r.status} />],
        ['Score', (r) => (r.status === 'assigned' ? '' : `${r.score}%`)], ['Taken', (r) => r.taken_on],
        ['', (r) => <>{r.can_take && <Small onClick={() => { setTaking(r); setAnswers([]); }}>Take test</Small>}{hr && r.status !== 'assigned' && <Small onClick={() => run('POST', `/enrolments/${r.id}/reset`, undefined, 'The test can be taken again', load)}>Allow retake</Small>}</>],
      ]} />
      <Table title="Sessions" rows={sessions} columns={[['Course', (s) => s.course_title], ['When', (s) => s.starts_at.replace('T', ' ')], ['Trainer', (s) => s.trainer], ['Where', (s) => s.location]]} />
      {hr && (
        <>
          <form onSubmit={addQuestion} className={card}>
            <h3 className="font-bold text-sm mb-1">New course: add the test questions first ({questions.length} added)</h3>
            {questions.map((q, i) => <div key={i} className="text-xs">{i + 1}. {q.q} <button type="button" className="text-red-600" onClick={() => setQuestions(questions.filter((_, j) => j !== i))}>remove</button></div>)}
            <div className="grid gap-3 sm:grid-cols-3 mt-2">
              <label className="text-xs font-semibold sm:col-span-3">Question<input name="q" required className={field} /></label>
              {['a', 'b', 'c', 'd'].map((k, i) => <label key={k} className="text-xs font-semibold">Answer {i + 1}<input name={k} required={i < 2} className={field} /></label>)}
              <label className="text-xs font-semibold">Right answer<select name="answer" className={field}>{[0, 1, 2, 3].map((i) => <option key={i} value={i}>Answer {i + 1}</option>)}</select></label>
            </div>
            <button type="submit" className="o_btn_secondary px-4 py-2 text-sm mt-3">Add question</button>
          </form>
          <Form title="Create the course" fields={[{ name: 'title', label: 'Course title', required: true }, { name: 'description', label: 'Description' }, { name: 'pass_mark', label: 'Pass mark (%)', type: 'number', value: 60 }]}
            onSave={async (v) => { const ok = await run('POST', '/courses', { ...v, company_id: company, questions }, 'Course created', loadCourses); if (ok) setQuestions([]); return ok; }} />
          <Form title="Plan a session" fields={[{ name: 'course_id', label: 'Course', options: courseOptions, required: true }, { name: 'starts_at', label: 'Date and time', type: 'datetime-local', required: true }, { name: 'trainer', label: 'Trainer' }, { name: 'location', label: 'Place' }]}
            onSave={(v) => run('POST', '/training-sessions', { ...v, course_id: Number(v.course_id) }, 'Session planned', loadSessions)} />
          <div className={card}>
            <h3 className="font-bold text-sm mb-2">Assign a course</h3>
            <div className="max-h-48 overflow-y-auto grid sm:grid-cols-3 gap-1">
              {people.map(([id, name]) => <label key={id} className="text-sm flex gap-2"><input type="checkbox" checked={chosen.includes(id)} onChange={() => setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id])} />{name}</label>)}
            </div>
            <Form title="" submit={`Assign to ${chosen.length} selected`} fields={[{ name: 'course_id', label: 'Course', options: courseOptions, required: true }]}
              onSave={async (v) => { if (!chosen.length) return false; const ok = await run('POST', '/enrolments', { course_id: Number(v.course_id), employee_ids: chosen }, 'Course assigned', load); if (ok) setChosen([]); return ok; }} />
          </div>
        </>
      )}
    </>
  );
}

function DemoLogins({ run }) {
  const [state, setState] = useState(null);
  const load = useCallback(() => api.desk('GET', '/demo-logins').then(setState).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  if (!state) return null;
  return (
    <div className={card}>
      <h3 className="font-bold text-sm mb-1">Built-in demo logins (admin01, hradmin01 and others)</h3>
      <p className="text-sm text-[var(--text-secondary)] mb-3">
        They are <b>{state.enabled ? 'on' : 'off'}</b>. Before going live, create your own System Administrator user, sign in with it, then switch these off.
      </p>
      <button type="button" className="o_btn_secondary px-4 py-2 text-sm"
        onClick={() => window.confirm(state.enabled ? 'Switch the demo logins off?' : 'Switch the demo logins on?') && run('PUT', '/demo-logins', { enabled: !state.enabled }, 'Saved', load)}>
        Switch {state.enabled ? 'off' : 'on'}
      </button>
    </div>
  );
}

function Settlement({ company, people, run, data, notify }) {
  const [figures, setFigures] = useState(null);
  const [runs, setRuns] = useState([]);
  useEffect(() => {
    api.desk('GET', `/payroll/runs?company_id=${company}`).then((r) => setRuns(r.filter((x) => ['approved', 'locked', 'paid'].includes(x.status)))).catch(() => {});
  }, [company]);
  const currency = data?.companies?.find((c) => c.id === company)?.currency || '';
  const bankFile = async (r) => {
    try {
      const file = await api.desk('GET', `/payroll/runs/${r.id}/bank-file`);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([file.content], { type: 'text/csv' }));
      a.download = file.filename;
      a.click();
      URL.revokeObjectURL(a.href);
      notify(file.missing.length ? `Not in the file (no IBAN): ${file.missing.join(', ')}` : 'Bank file downloaded');
    } catch (e) { notify(e.message); }
  };
  return (
    <>
      <Form title="Final settlement" submit="Work out" fields={[
        { name: 'employee_id', label: 'Employee', options: people, required: true },
        { name: 'resignation_date', label: 'Resigned on', type: 'date', required: true },
        { name: 'last_working_day', label: 'Last working day', type: 'date', required: true },
      ]} onSave={async (v) => {
        try {
          setFigures({ ...v, ...(await api.desk('GET', `/separations/preview?employee_id=${v.employee_id}&last_working_day=${v.last_working_day}`)) });
        } catch (e) { notify(e.message); }
        return false;
      }} />
      {figures && (
        <div className={card}>
          <h3 className="font-bold text-sm mb-2">{people.find(([id]) => id === figures.employee_id)?.[1]} — {figures.years_of_service} years of service</h3>
          {[['Gratuity / end of service', figures.gratuity], [`Unused leave (${figures.unused_leave_days} days)`, figures.leave_encashment], ['Less loans and advances', -figures.loan_deduction || 0], ['Final settlement', figures.final_settlement]].map(([label, value]) => (
            <div key={label} className="flex justify-between text-sm py-1 border-t border-[var(--border-primary)]"><span>{label}</span><b>{currency} {value.toLocaleString()}</b></div>
          ))}
          <p className="text-xs text-[var(--text-secondary)] my-2">Unpaid salary for the last month is paid through payroll. Have the figures checked before paying.</p>
          <button type="button" className="o_btn_primary px-4 py-2 text-sm" onClick={async () => {
            const ok = await run('POST', '/separations', {
              employee_id: figures.employee_id, resignation_date: figures.resignation_date, last_working_day: figures.last_working_day,
              years_of_service: figures.years_of_service, leave_encashment: figures.leave_encashment, loan_deduction: figures.loan_deduction,
            }, 'Settlement case created. Follow it under Separation & EOSB.');
            if (ok) setFigures(null);
          }}>Create settlement case</button>
        </div>
      )}
      <Table title="Salary bank files" empty="No approved payroll runs yet." rows={runs} columns={[
        ['Run', (r) => r.run_number], ['Status', (r) => <Status value={r.status} />],
        ['', (r) => <Small onClick={() => bankFile(r)}>Download CSV</Small>],
      ]} />
    </>
  );
}

function Setup({ company, people, employees, run, user }) {
  const q = `?company_id=${company}`;
  const [branches, loadB] = useRows(`/branches${q}`);
  const [schedules, loadS] = useRows(`/work-schedules${q}`);
  const [policies, loadP] = useRows(`/leave-policies${q}`);
  const [flows, loadF] = useRows(`/approval-flows${q}`);
  const departments = [...new Set(employees.map((e) => e.department_name).filter(Boolean))].map((d) => [d, d]);
  const types = [...new Set(policies.map((p) => p.leave_type_name))].map((t) => [t, t]);
  const remove = (path, load) => window.confirm('Delete this?') && run('DELETE', path, undefined, 'Deleted', load);
  const chains = [['manager,hr', 'Manager, then HR'], ['manager', 'Manager only'], ['hr', 'HR only']];
  const kinds = { leave: 'Leave', general: 'General requests', advance: 'Salary advance', loan: 'Loan', compoff: 'Comp-off' };
  return (
    <>
      {user?.role_key === 'system_admin' && <DemoLogins run={run} />}
      <Table title="Who approves" rows={flows} columns={[
        ['Request', (f) => kinds[f.kind]],
        ['Approval chain', (f) => <select className={field} value={f.steps.join(',')} onChange={(e) => run('PUT', '/approval-flows', { company_id: company, kind: f.kind, steps: e.target.value.split(',') }, 'Saved', loadF)}>
          {chains.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>],
      ]} />
      <Table title="Leave policy" rows={policies} columns={[
        ['Leave type', (p) => p.leave_type_name],
        ['Applies to', (p) => (p.scope === 'company' ? 'Everyone' : p.scope === 'group' ? `${p.group_name} department` : people.find(([id]) => id === p.employee_id)?.[1])],
        ['Days a year', (p) => p.days], ['In use', (p) => <input type="checkbox" className="w-4 h-4" checked={p.enabled} onChange={() => run('PUT', `/leave-policies/${p.id}`, { ...p, enabled: !p.enabled }, 'Saved', loadP)} />],
        ['', (p) => <><Small onClick={() => { const d = window.prompt('Days a year', p.days); if (d !== null && d !== '') run('PUT', `/leave-policies/${p.id}`, { ...p, days: Number(d) }, 'Saved', loadP); }}>Change days</Small>{p.scope !== 'company' && <Small onClick={() => remove(`/leave-policies/${p.id}`, loadP)}>Delete</Small>}</>],
      ]} />
      <Form title="Add a leave policy" fields={[
        { name: 'leave_type_name', label: 'Leave type', options: types, required: true },
        { name: 'scope', label: 'For', value: 'group', options: [['group', 'A department'], ['employee', 'One employee'], ['company', 'Everyone']] },
        { name: 'group_name', label: 'Department', options: departments, required: true, when: (v) => v.scope === 'group' },
        { name: 'employee_id', label: 'Employee', options: people, required: true, when: (v) => v.scope === 'employee' },
        { name: 'days', label: 'Days a year', type: 'number', required: true },
      ]} onSave={(v) => run('POST', '/leave-policies', { ...v, company_id: company, employee_id: v.employee_id ? Number(v.employee_id) : null }, 'Policy added', loadP)} />
      <Table title="Branches" rows={branches} columns={[['Name', (b) => b.name], ['City', (b) => b.city], ['Address', (b) => b.address], ['', (b) => <Small onClick={() => remove(`/branches/${b.id}`, loadB)}>Delete</Small>]]} />
      <Form title="Add a branch" fields={[{ name: 'name', label: 'Name', required: true }, { name: 'city', label: 'City' }, { name: 'address', label: 'Address' }]}
        onSave={(v) => run('POST', '/branches', { ...v, company_id: company }, 'Branch added', loadB)} />
      <Table title="Work schedules" rows={schedules} columns={[
        ['Name', (s) => <>{s.name}{s.is_default && <span className="text-xs text-emerald-600"> (default)</span>}</>],
        ['Days', (s) => s.work_days.split(',').map((d) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][d - 1]).join(', ')],
        ['Hours', (s) => `${s.start_time} to ${s.end_time}`], ['Break', (s) => `${s.break_minutes} min`],
        ['', (s) => <Small onClick={() => remove(`/work-schedules/${s.id}`, loadS)}>Delete</Small>],
      ]} />
      <Form title="Add a work schedule" fields={[
        { name: 'name', label: 'Name', required: true }, { name: 'work_days', label: 'Working days (1 = Monday, 7 = Sunday)', value: '1,2,3,4,5', required: true },
        { name: 'start_time', label: 'Starts', type: 'time', value: '09:00' }, { name: 'end_time', label: 'Ends', type: 'time', value: '18:00' },
        { name: 'break_minutes', label: 'Break (minutes)', type: 'number', value: 60 }, { name: 'is_default', label: 'Use as default', type: 'checkbox' },
      ]} onSave={(v) => run('POST', '/work-schedules', { ...v, company_id: company }, 'Schedule added', loadS)} />
    </>
  );
}
