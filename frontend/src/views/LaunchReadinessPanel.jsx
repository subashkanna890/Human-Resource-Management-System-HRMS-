import React, { useEffect, useState } from 'react';
import {
  CheckCircle2, ExternalLink, Fingerprint, Mail, RefreshCw,
  ShieldCheck, AlertTriangle, ArrowRight,
} from 'lucide-react';
import { api } from '../api';

export default function LaunchReadinessPanel({ data, notify, onOpenMail }) {
  const [signoffs, setSignoffs] = useState({});
  const [editingCode, setEditingCode] = useState(null);
  const [form, setForm] = useState({ reviewer_name: '', reviewer_role: '', reference_url: '', notes: '', status: 'Approved' });
  const [deviceResults, setDeviceResults] = useState({});
  const [testingId, setTestingId] = useState(null);
  const [mailCount, setMailCount] = useState(0);

  const load = async () => {
    const [so, ms] = await Promise.all([
      api.getComplianceSignoff().catch(() => ({})),
      api.listMailServers().catch(() => []),
    ]);
    setSignoffs(so || {});
    setMailCount(Array.isArray(ms) ? ms.length : 0);
  };

  useEffect(() => { load(); }, []);

  const startSignoff = (code) => {
    const cur = signoffs[code] || {};
    setEditingCode(code);
    setForm({
      reviewer_name: cur.reviewer_name || '',
      reviewer_role: cur.reviewer_role || 'Payroll / Legal Reviewer',
      reference_url: cur.reference_url || cur.official_url || '',
      notes: cur.notes || '',
      status: cur.status === 'Approved' ? 'Pending Verification' : 'Approved',
    });
  };

  const saveSignoff = async (e) => {
    e.preventDefault();
    try {
      const updated = await api.updateComplianceSignoff({ country_code: editingCode, ...form });
      setSignoffs(updated);
      setEditingCode(null);
      notify(`${editingCode} statutory sign-off saved`);
    } catch (err) {
      notify(err?.message || 'Failed to save sign-off');
    }
  };

  const testDevice = async (devId) => {
    setTestingId(devId);
    try {
      const res = await api.testDeviceConnection(devId);
      setDeviceResults((prev) => ({ ...prev, [devId]: res }));
      notify(res.reachable ? `Device reachable (${res.latency_ms} ms)` : 'Device unreachable — check network/port');
    } catch (err) {
      setDeviceResults((prev) => ({ ...prev, [devId]: { reachable: false, message: err?.message || 'Probe failed' } }));
    } finally {
      setTestingId(null);
    }
  };

  const devices = data?.devices || [];
  const entries = Object.values(signoffs);
  const approvedCount = entries.filter((x) => x.status === 'Approved').length;

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[14px] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">Statutory Sign-Off</div>
          <div className="text-[22px] font-extrabold text-[var(--text-primary)] mt-1">{approvedCount} / {entries.length || 4}</div>
          <div className="text-[12px] text-[var(--text-secondary)]">Countries verified (IN, OM, SA, AE)</div>
        </div>
        <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[14px] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">Biometric Terminals</div>
          <div className="text-[22px] font-extrabold text-[var(--text-primary)] mt-1">{devices.length}</div>
          <div className="text-[12px] text-[var(--text-secondary)]">Registered devices ready for TCP probe</div>
        </div>
        <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[14px] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">SMTP Mail Servers</div>
          <div className="text-[22px] font-extrabold text-[var(--text-primary)] mt-1">{mailCount}</div>
          <div className="text-[12px] text-[var(--text-secondary)]">{mailCount > 0 ? 'Configured — run test email' : 'Add credentials in Mail Servers'}</div>
        </div>
      </div>

      {/* 1. Statutory Sign-Off (IN / OM / SA / AE) */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#DB1577]" />
          <h3 className="text-[16px] font-bold text-[var(--text-primary)]">1. Statutory Tax &amp; PF Sign-Off (IN / OM / SA / AE)</h3>
        </div>
        <div className="divide-y divide-[var(--border-primary)] border border-[var(--border-primary)] rounded-[12px] overflow-hidden">
          {entries.map((row) => (
            <div key={row.country_code} className="p-4 flex flex-wrap items-start justify-between gap-3 bg-[var(--bg-card)]">
              <div className="space-y-1 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-[14px] text-[var(--text-primary)]">{row.country_name} ({row.country_code})</span>
                  <span
                    className="px-2 py-0.5 rounded-[8px] text-[11px] font-bold"
                    style={row.status === 'Approved'
                      ? { backgroundColor: 'var(--success-soft)', color: 'var(--success-text)' }
                      : { backgroundColor: 'var(--warning-soft)', color: 'var(--warning-text)' }}
                  >
                    {row.status}
                  </span>
                  <a href={row.reference_url || row.official_url} target="_blank" rel="noreferrer" className="text-[11.5px] font-semibold text-[#DB1577] inline-flex items-center gap-1 hover:underline">
                    Official Source <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="text-[12.5px] text-[var(--text-secondary)]">{row.summary}</div>
                {row.reviewer_name && (
                  <div className="text-[11.5px] text-[var(--text-secondary)]">
                    Reviewed by <strong className="text-[var(--text-primary)]">{row.reviewer_name}</strong> ({row.reviewer_role}) {row.signed_at && `· ${row.signed_at}`}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => startSignoff(row.country_code)}
                className="px-3.5 py-2 rounded-[10px] text-[12.5px] font-bold border border-[var(--border-primary)] bg-[var(--bg-secondary)] hover:border-[#DB1577] text-[var(--text-primary)] cursor-pointer"
              >
                {row.status === 'Approved' ? 'Update / Revoke' : 'Record Sign-Off'}
              </button>
            </div>
          ))}
        </div>

        {editingCode && (
          <form onSubmit={saveSignoff} className="p-4 rounded-[12px] border border-[#DB1577]/40 bg-[var(--bg-secondary)]/60 space-y-3 text-[13px]">
            <div className="font-bold text-[var(--text-primary)]">Record Legal / Payroll Sign-Off — {editingCode}</div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input required placeholder="Reviewer Full Name" value={form.reviewer_name} onChange={(e) => setForm({ ...form, reviewer_name: e.target.value })} className="px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
              <input placeholder="Designation / Firm" value={form.reviewer_role} onChange={(e) => setForm({ ...form, reviewer_role: e.target.value })} className="px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
              <input placeholder="Official Reference URL" value={form.reference_url} onChange={(e) => setForm({ ...form, reference_url: e.target.value })} className="px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]">
                <option value="Approved">Approved (Signed Off)</option>
                <option value="Pending Verification">Pending Verification</option>
              </select>
            </div>
            <textarea rows={2} placeholder="Sign-off notes / effective date…" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-input)] text-[var(--text-primary)]" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingCode(null)} className="px-3.5 py-1.5 rounded-[8px] border border-[var(--border-primary)] text-[var(--text-primary)] font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-[8px] bg-[#DB1577] text-white font-bold cursor-pointer">Save Sign-Off</button>
            </div>
          </form>
        )}
      </div>

      {/* 2. Physical Biometric Device TCP Probe */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Fingerprint className="w-5 h-5 text-[#DB1577]" />
          <h3 className="text-[16px] font-bold text-[var(--text-primary)]">2. Live Physical Biometric Terminal Connectivity Test</h3>
        </div>
        <p className="text-[12.5px] text-[var(--text-secondary)]">
          Runs a real TCP socket probe from the backend server to each terminal&apos;s IP:Port (timeout 3s). No simulated status.
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          {devices.map((dev) => {
            const res = deviceResults[dev.id];
            return (
              <div key={dev.id} className="p-4 rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-secondary)]/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-[13.5px] text-[var(--text-primary)]">{dev.name}</div>
                    <div className="text-[12px] font-mono text-[var(--text-secondary)]">{dev.protocol} · {dev.ip_address}</div>
                  </div>
                  <button
                    type="button"
                    disabled={testingId === dev.id}
                    onClick={() => testDevice(dev.id)}
                    className="px-3 py-1.5 rounded-[8px] bg-[#DB1577] text-white text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testingId === dev.id ? 'animate-spin' : ''}`} />
                    Test TCP
                  </button>
                </div>
                {res && (
                  <div className="text-[12px] flex items-center gap-1.5" style={{ color: res.reachable ? 'var(--success-text)' : 'var(--danger-text)' }}>
                    {res.reachable ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                    <span>{res.message}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Live SMTP Email Credentials Setup */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-[16px] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-[#DB1577]" />
            <h3 className="text-[16px] font-bold text-[var(--text-primary)]">3. SMTP Live Email Credentials &amp; Test</h3>
          </div>
          <p className="text-[12.5px] text-[var(--text-secondary)]">
            Configure Gmail, Microsoft 365, Zoho Mail, or AWS SES credentials (TLS port 587 / SSL port 465) and send a live test email directly from Mail Servers.
          </p>
        </div>
        {onOpenMail && (
          <button
            type="button"
            onClick={onOpenMail}
            className="px-4 py-2.5 rounded-[10px] bg-[#DB1577] hover:bg-[#BE1266] text-white text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            Open Mail Servers <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
