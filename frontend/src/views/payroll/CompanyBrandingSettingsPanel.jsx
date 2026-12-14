import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Edit3,
  Eraser,
  Globe,
  Image as ImageIcon,
  Mail,
  MapPin,
  PenTool,
  RotateCcw,
  Save,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../../api';
import { canvasToTrimmedDataUrl, normalizeBrandingImageFile } from '../../utils/imageNormalize';

const DEFAULT_BRANDING = {
  company_id: 1,
  company_display_name: 'Nexus Tech India Pvt Ltd',
  company_logo_data_url: '',
  company_address: 'India',
  hr_email: 'hr@nexushrms.com',
  company_website: 'www.nexushrms.com',
  default_payment_mode: 'Bank Transfer',
  signatory_title: 'Authorized Signatory',
  signatory_subtitle: 'HR Department',
  signature_data_url: '',
  slip_notes: [
    'This is a computer-generated salary slip and does not require a signature.',
    'All amounts are in Indian Rupees (INR).',
    'For any queries, please contact the HR department.',
  ],
  show_zero_lines_on_pdf: true,
  sync_company_master: true,
};

export default function CompanyBrandingSettingsPanel({ notify, reloadAll, refresh }) {
  const [form, setForm] = useState(DEFAULT_BRANDING);
  const [savedSnapshot, setSavedSnapshot] = useState(DEFAULT_BRANDING);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState('');
  const [showSigPad, setShowSigPad] = useState(false);

  const logoInputRef = useRef(null);
  const sigInputRef = useRef(null);
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);

  const loadSettings = async () => {
    setLoading(true);
    setErrMsg('');
    try {
      const res = await api.getBrandingSettings();
      if (res) {
        const merged = { ...DEFAULT_BRANDING, ...res };
        setForm(merged);
        setSavedSnapshot(merged);
      }
    } catch (err) {
      setErrMsg(err?.message || 'Could not load Company Branding & Signature settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    if (!showSigPad || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'var(--ink)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, [showSigPad]);

  const handleUploadImage = async (e, field, maxW, maxH) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await normalizeBrandingImageFile(file, {
        maxWidth: maxW,
        maxHeight: maxH,
        trimWhitespace: true,
        format: 'png',
      });
      setEditing(true);
      setForm((prev) => ({ ...prev, [field]: dataUrl }));
      notify?.(field === 'company_logo_data_url' ? 'High-resolution logo loaded. Click Save Changes to apply.' : 'Signature loaded. Click Save Changes to apply.');
    } catch (err) {
      setErrMsg(err?.message || 'Invalid image file');
    }
  };

  const getCanvasPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) * canvas.width) / rect.width,
      y: ((clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const startDraw = (e) => {
    if (!canvasRef.current) return;
    e.preventDefault();
    drawingRef.current = true;
    const ctx = canvasRef.current.getContext('2d');
    const pt = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const moveDraw = (e) => {
    if (!drawingRef.current || !canvasRef.current) return;
    e.preventDefault();
    const ctx = canvasRef.current.getContext('2d');
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearPad = () => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const applyDrawnSignature = () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasToTrimmedDataUrl(canvasRef.current, {
      maxWidth: 800,
      maxHeight: 260,
      trimWhitespace: true,
      format: 'png',
    });
    setEditing(true);
    setForm((prev) => ({ ...prev, signature_data_url: dataUrl }));
    setShowSigPad(false);
    notify?.('Signature captured from pad. Click Save Changes to persist.');
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    setErrMsg('');
    try {
      const updated = await api.updateBrandingSettings(form);
      const merged = { ...DEFAULT_BRANDING, ...updated };
      setForm(merged);
      setSavedSnapshot(merged);
      setEditing(false);
      setShowSigPad(false);
      notify?.('Company Logo, Name & Authorized Signature saved');
      await reloadAll?.();
      refresh?.();
    } catch (err) {
      setErrMsg(err?.message || 'Failed to save branding settings');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setForm(savedSnapshot);
    setEditing(false);
    setShowSigPad(false);
    setErrMsg('');
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[var(--bg-soft)] border border-[var(--border)] text-[var(--brand-magenta)] flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Company Logo, Name &amp; Authorized Signature Settings</h3>
            <p className="text-xs text-slate-500">
              Configure the company identity, uploaded logo, contact block, and authorized signatory displayed on Salary Slips and PDF exports.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!editing ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit Company &amp; Signature
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="o_btn_secondary px-3 py-1.5 text-xs cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </>
          )}
        </div>
      </div>

      {errMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-lg text-xs font-medium">
          {errMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
          Loading company branding configuration...
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          {/* Logo + Company Identity Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Company Logo Card */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--brand-magenta)]" /> Company Logo
                </div>
                {form.company_logo_data_url && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> Custom Logo Active
                  </span>
                )}
              </div>

              <div className="h-28 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 flex items-center justify-center p-3 overflow-hidden">
                {form.company_logo_data_url ? (
                  <img
                    src={form.company_logo_data_url}
                    alt="Company Logo Preview"
                    className="max-h-20 max-w-full object-contain rounded"
                  />
                ) : (
                  <div className="flex items-center gap-2.5">
                    <svg viewBox="0 0 40 36" className="w-10 h-10 shrink-0" aria-hidden="true">
                      <path d="M4 33 L18 3 L23 12 L13 33 Z" fill="#123C73" />
                      <path d="M18 3 L36 33 L26 33 L18 17 Z" fill="#1E66B3" />
                      <path d="M13 24 L27 24 L24 18 L15 18 Z" fill="#175EA8" />
                    </svg>
                    <span className="text-xs text-slate-500">Default Vector Emblem</span>
                  </div>
                )}
              </div>

              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                onChange={(e) => handleUploadImage(e, 'company_logo_data_url', 1000, 420)}
                className="hidden"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-soft)] hover:bg-[var(--bg-soft)] text-[var(--brand-magenta)] text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> {form.company_logo_data_url ? 'Change Logo' : 'Upload Logo'}
                </button>
                {form.company_logo_data_url && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(true);
                      setForm((prev) => ({ ...prev, company_logo_data_url: '' }));
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset Default
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400">PNG, JPG, WebP, or SVG. Preserves high resolution and trims outer whitespace for crisp print PDFs.</p>
            </div>

            {/* Company Name & Contact Card */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="text-xs font-bold text-slate-800">Company Name &amp; Contact Information</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Company Display Name</label>
                  <input
                    type="text"
                    disabled={!editing}
                    value={form.company_display_name}
                    onChange={(e) => setForm({ ...form, company_display_name: e.target.value })}
                    placeholder="e.g. Nexus Tech India Pvt Ltd"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-700"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Company Address</label>
                  <input
                    type="text"
                    disabled={!editing}
                    value={form.company_address}
                    onChange={(e) => setForm({ ...form, company_address: e.target.value })}
                    placeholder="e.g. Kaniyapuram, Kerala - 695301, India"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">HR Department Email</label>
                  <input
                    type="email"
                    disabled={!editing}
                    value={form.hr_email}
                    onChange={(e) => setForm({ ...form, hr_email: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company Website</label>
                  <input
                    type="text"
                    disabled={!editing}
                    value={form.company_website}
                    onChange={(e) => setForm({ ...form, company_website: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Default Payment Mode</label>
                  <input
                    type="text"
                    disabled={!editing}
                    value={form.default_payment_mode}
                    onChange={(e) => setForm({ ...form, default_payment_mode: e.target.value })}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-700"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!editing}
                      checked={Boolean(form.sync_company_master)}
                      onChange={(e) => setForm({ ...form, sync_company_master: e.target.checked })}
                      className="w-4 h-4 accent-[var(--brand-magenta)]"
                    />
                    <span>Sync Company Name &amp; Logo to Company Master</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Authorized Signature Upload, Draw & Edit Section */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <PenTool className="w-3.5 h-3.5 text-[var(--brand-magenta)]" /> Authorized Signatory &amp; Signature Image
                </div>
                <p className="text-[11px] text-slate-500">
                  Upload a scanned signature image or draw a signature directly to appear above Authorized Signatory on all salary slips.
                </p>
              </div>
              {form.signature_data_url && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3" /> Custom Signature Active
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-5 space-y-2.5">
                <div className="h-28 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 flex flex-col items-center justify-center p-3">
                  {form.signature_data_url ? (
                    <img
                      src={form.signature_data_url}
                      alt="Authorized Signature Preview"
                      className="max-h-14 max-w-full object-contain"
                    />
                  ) : (
                    <svg viewBox="0 0 120 32" className="w-32 h-9 text-slate-800" fill="none" aria-hidden="true">
                      <path
                        d="M14 24 C22 4, 28 28, 38 14 C46 2, 52 24, 64 16 C74 8, 86 22, 106 14"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                  <div className="w-44 border-t border-slate-400 mt-1.5 pt-1 text-center">
                    <div className="text-[11px] font-bold text-slate-800">{form.signatory_title || 'Authorized Signatory'}</div>
                    <div className="text-[10px] text-slate-500">{form.signatory_subtitle || 'HR Department'}</div>
                  </div>
                </div>

                <input
                  ref={sigInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                  onChange={(e) => handleUploadImage(e, 'signature_data_url', 800, 260)}
                  className="hidden"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => sigInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-soft)] hover:bg-[var(--bg-soft)] text-[var(--brand-magenta)] text-xs font-semibold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> {form.signature_data_url ? 'Change Signature' : 'Upload Signature'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(true);
                      setShowSigPad((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <PenTool className="w-3.5 h-3.5" /> {showSigPad ? 'Close Draw Pad' : 'Draw Signature'}
                  </button>
                  {form.signature_data_url && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(true);
                        setForm((prev) => ({ ...prev, signature_data_url: '' }));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset Default
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Signatory Title</label>
                    <input
                      type="text"
                      disabled={!editing}
                      value={form.signatory_title}
                      onChange={(e) => setForm({ ...form, signatory_title: e.target.value })}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Signatory Department Subtitle</label>
                    <input
                      type="text"
                      disabled={!editing}
                      value={form.signatory_subtitle}
                      onChange={(e) => setForm({ ...form, signatory_subtitle: e.target.value })}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-700"
                    />
                  </div>
                </div>

                {showSigPad && (
                  <div className="border border-[var(--border)] bg-[var(--bg-soft)] rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-700">Draw signature with mouse or touch</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={clearPad}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white text-slate-600 text-[11px] font-medium cursor-pointer"
                        >
                          <Eraser className="w-3 h-3" /> Clear
                        </button>
                        <button
                          type="button"
                          onClick={applyDrawnSignature}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#D4147A] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Use Drawn Signature
                        </button>
                      </div>
                    </div>
                    <canvas
                      ref={canvasRef}
                      width={360}
                      height={110}
                      onMouseDown={startDraw}
                      onMouseMove={moveDraw}
                      onMouseUp={endDraw}
                      onMouseLeave={endDraw}
                      onTouchStart={startDraw}
                      onTouchMove={moveDraw}
                      onTouchEnd={endDraw}
                      className="w-full max-w-[360px] h-[110px] bg-white border border-slate-300 rounded cursor-crosshair touch-none"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <div className="font-semibold text-slate-700">Salary Slip Footer Notes (Up to 3 bullets)</div>
                  {[0, 1, 2].map((idx) => (
                    <input
                      key={idx}
                      type="text"
                      disabled={!editing}
                      value={(form.slip_notes || [])[idx] || ''}
                      onChange={(e) => {
                        const next = [...(form.slip_notes || ['', '', ''])];
                        next[idx] = e.target.value;
                        setForm({ ...form, slip_notes: next });
                      }}
                      placeholder={`Note line ${idx + 1}`}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-700"
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Live Salary Slip Header & Footer Preview */}
          <div className="bg-[var(--bg-soft)] border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Live Salary Slip Header Preview (3-Section Layout)
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 md:grid-cols-12 items-center gap-4">
              <div className="md:col-span-3 flex items-center justify-start min-w-0">
                {form.company_logo_data_url ? (
                  <img
                    src={form.company_logo_data_url}
                    alt={form.company_display_name || 'Company Logo'}
                    className="max-w-[132px] max-h-[50px] w-auto h-auto object-contain shrink-0"
                  />
                ) : (
                  <svg viewBox="0 0 40 36" className="w-11 h-11 shrink-0" aria-hidden="true">
                    <path d="M4 33 L18 3 L23 12 L13 33 Z" fill="#123C73" />
                    <path d="M18 3 L36 33 L26 33 L18 17 Z" fill="#1E66B3" />
                    <path d="M13 24 L27 24 L24 18 L15 18 Z" fill="#175EA8" />
                  </svg>
                )}
              </div>
              <div className="md:col-span-5 text-center space-y-1 min-w-0">
                <div className="text-base font-extrabold tracking-tight text-[#123C73] leading-snug break-words">
                  {form.company_display_name || 'Nexus Tech India Pvt Ltd'}
                </div>
                <div className="inline-flex items-center justify-center gap-1 text-[11px] text-slate-600">
                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                  <span>{form.company_address || 'India'}</span>
                </div>
              </div>
              <div className="md:col-span-4 md:border-l border-slate-200 md:pl-4 space-y-1 text-[11px] text-slate-700">
                <div className="text-sm font-extrabold text-slate-900 tracking-wide uppercase leading-none">SALARY SLIP</div>
                <div className="inline-block px-3 py-0.5 rounded-full bg-[#DAEAF9] text-[#123C73] text-[11px] font-bold">
                  December 2026
                </div>
                <div className="flex items-center gap-1.5 truncate pt-0.5"><Mail className="w-3 h-3 text-slate-400 shrink-0" />{form.hr_email || 'hr@nexushrms.com'}</div>
                <div className="flex items-center gap-1.5 truncate"><Globe className="w-3 h-3 text-slate-400 shrink-0" />{form.company_website || 'www.nexushrms.com'}</div>
              </div>
            </div>
          </div>

          {editing && (
            <div className="flex justify-end gap-2">
              <button type="button" onClick={handleCancelEdit} className="o_btn_secondary px-4 py-2 text-xs cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#D4147A] hover:bg-[#B51067] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Company & Signature Settings'}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
