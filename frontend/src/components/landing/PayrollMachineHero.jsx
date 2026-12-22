import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Fingerprint, CheckCircle2, ShieldCheck } from 'lucide-react';

/**
 * Original animated 3D-inspired metallic payroll processing machine.
 * Inspired by Datanex's hero printing press concept, tailored for AixoHR.
 * Sequence (10s seamless loop):
 *   0-2s: Employee profile ID card enters the top feed slot
 *   2-4s: Biometric attendance verification scan
 *   4-6s: Automated payroll calculation bar
 *   6-8s: Salary slip prints smoothly from the bottom slot
 *   8-10s: Approval confirmation & seamless loop
 */
export default function PayrollMachineHero() {
  const wrapRef = useRef(null);
  const [userPaused, setUserPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq) {
      setReducedMotion(mq.matches);
      const handler = (e) => setReducedMotion(e.matches);
      mq.addEventListener?.('change', handler);
      return () => mq.removeEventListener?.('change', handler);
    }
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.1 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const isRunning = inView && !userPaused && !reducedMotion;

  return (
    <div
      ref={wrapRef}
      className={`relative w-full max-w-[580px] mx-auto select-none ${
        isRunning ? 'ax-machine-running' : 'ax-machine-paused'
      }`}
    >
      {/* Subtle ambient glow behind machine */}
      <div
        aria-hidden="true"
        className="absolute inset-x-8 top-12 bottom-16 rounded-full pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 52% 46%, rgba(212,20,115,0.14) 0%, rgba(255,92,22,0.09) 42%, rgba(245,246,248,0) 74%)',
        }}
      />

      {/* Top incoming Employee ID Card (enters slot 0-2s) */}
      <div className="relative z-10 flex justify-center h-[68px] overflow-visible pointer-events-none">
        <div
          className="ax-anim-card w-[240px] sm:w-[270px] rounded-[14px] px-4 py-3 flex items-center gap-3 border border-[#101114]/10 bg-white"
          style={{
            boxShadow: '0 14px 32px -10px rgba(16,17,20,0.22)',
          }}
        >
          <div
            className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-white text-[13px] font-extrabold"
            style={{ background: 'linear-gradient(110deg, #D41473, #FF5C16)' }}
          >
            AN
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-extrabold text-[#101114] truncate">
              Aarav Nair
            </div>
            <div className="text-[10px] font-semibold text-[#626570] ax-mono">
              EMP-1042 · IN Entity
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#F5F6F8] text-[#101114] border border-[#101114]/10">
            ID IN
          </span>
        </div>
      </div>

      {/* Metallic Payroll Processing Machine Housing */}
      <div className="relative z-20 mx-auto w-full rounded-[28px] p-[2px]"
        style={{
          background:
            'linear-gradient(155deg, #FFFFFF 0%, #D9DDE4 32%, #9EA5B2 68%, #EEF0F4 100%)',
          boxShadow:
            '0 34px 70px -24px rgba(16, 17, 20, 0.28), 0 10px 24px -12px rgba(16, 17, 20, 0.14)',
        }}
      >
        <div
          className="relative rounded-[26px] overflow-hidden px-5 sm:px-7 pt-5 pb-6"
          style={{
            background:
              'linear-gradient(180deg, #F1F3F6 0%, #E1E5EC 48%, #CFD5DF 100%)',
          }}
        >
          {/* Top Metallic Feed Slot */}
          <div className="mx-auto w-[72%] h-[10px] rounded-full bg-[#191A20] shadow-inner mb-5 flex items-center justify-center overflow-hidden">
            <div className="w-[88%] h-[2px] rounded-full opacity-75" style={{ background: 'linear-gradient(90deg, #D41473, #FF5C16, #FFB800)' }} />
          </div>

          {/* Brushed Steel Top Roller Bar with engraved protocol marks */}
          <div
            className="relative rounded-[14px] h-[38px] mb-5 overflow-hidden border border-[#101114]/10 flex items-center justify-between px-4"
            style={{
              background:
                'linear-gradient(180deg, #AEB5C1 0%, #F4F6F9 36%, #C3C9D4 72%, #8F96A3 100%)',
              boxShadow: 'inset 0 2px 4px rgba(255,255,255,0.65), 0 4px 10px rgba(16,17,20,0.12)',
            }}
          >
            {/* Moving subtle groove stripes for mechanical roller illusion */}
            <div
              aria-hidden="true"
              className="ax-anim-roller absolute inset-0 opacity-20 pointer-events-none"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(90deg, rgba(16,17,20,0.35) 0 1px, transparent 1px 14px)',
              }}
            />
            <span className="relative z-10 text-[9px] sm:text-[10px] font-bold tracking-[0.18em] text-[#2B303A] uppercase">
              IN · OM · SA · AE
            </span>
            <span className="relative z-10 text-[9px] sm:text-[10px] font-bold tracking-[0.14em] text-[#2B303A] uppercase">
              Payroll Engine
            </span>
          </div>

          {/* Center Control Faceplate (Engraved AixoHR Logo + Biometric Scanner + Status Screen) */}
          <div className="grid grid-cols-12 gap-3 sm:gap-4 items-stretch mb-5">
            {/* Left Biometric Module */}
            <div
              className="col-span-4 rounded-[18px] p-3 sm:p-4 flex flex-col items-center justify-between relative overflow-hidden border border-white/10"
              style={{
                background: 'linear-gradient(160deg, #191A20 0%, #0A0B10 100%)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.1)',
              }}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-white/55">
                  Scan
                </span>
                <span className="ax-anim-led w-2 h-2 rounded-full bg-[#FF5C16]" />
              </div>

              <div className="relative my-2 flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border border-white/12 bg-white/[0.03] overflow-hidden">
                <Fingerprint className="w-8 h-8 sm:w-9 sm:h-9 text-[#D41473]" strokeWidth={1.6} />
                {/* Animated Laser Scan Beam */}
                <div
                  aria-hidden="true"
                  className="ax-anim-scan absolute left-1 right-1 h-[2.5px] rounded-full"
                  style={{
                    background: 'linear-gradient(90deg, transparent, #FF5C16, #FFB800, #FF5C16, transparent)',
                    boxShadow: '0 0 12px rgba(255,92,22,0.9)',
                  }}
                />
              </div>

              <span className="text-[9px] sm:text-[10px] font-semibold text-white/70 text-center">
                Biometric Sync
              </span>
            </div>

            {/* Right Engraved Logo + Payroll Calculation Console */}
            <div
              className="col-span-8 rounded-[18px] p-4 flex flex-col justify-between relative overflow-hidden border border-white/10"
              style={{
                background: 'linear-gradient(160deg, #191A20 0%, #0A0B10 100%)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.1)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <img
                    src="/assets/brand/aixohr-icon-transparent.png"
                    alt="aixohr mark"
                    className="w-6 h-6 object-contain"
                  />
                  <span className="text-[12px] font-extrabold tracking-tight text-white">
                    aixohr
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-white/10 text-[#FFB800]">
                  <ShieldCheck className="w-3 h-3" /> Statutory
                </span>
              </div>

              {/* Calculation Progress */}
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-semibold text-white/65">
                  <span>Automated Calculation</span>
                  <span className="ax-mono text-white/90">EPF · SPF · GOSI · GPSSA</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="ax-anim-calc h-full rounded-full"
                    style={{
                      background: 'linear-gradient(90deg, #D41473 0%, #FF5C16 65%, #FFB800 100%)',
                    }}
                  />
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-[10px]">
                <span className="text-white/55 font-medium">Attendance Records</span>
                <span className="text-white font-bold ax-mono">22 / 22 Days</span>
              </div>
            </div>
          </div>

          {/* Illuminated Accent Strip */}
          <div className="flex items-center justify-between px-1 mb-3">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D41473] ax-anim-led" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF5C16] ax-anim-led" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#FFB800] ax-anim-led" />
            </div>
            <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#565C68]">
              Encrypted Output Slot
            </span>
          </div>

          {/* Bottom Output Slot */}
          <div className="mx-auto w-[86%] h-[11px] rounded-full bg-[#101114] shadow-inner" />
        </div>
      </div>

      {/* Printing Salary Slip Sheet (emerges from bottom slot 6-8s) */}
      <div className="relative z-10 -mt-[4px] mx-auto w-[80%] sm:w-[76%] overflow-hidden pb-6">
        <div
          className="ax-anim-slip bg-white border border-[#101114]/10 border-t-0 rounded-b-[18px] px-5 pt-5 pb-5"
          style={{
            boxShadow: '0 24px 48px -18px rgba(16, 17, 20, 0.22)',
          }}
        >
          {/* Slip Header */}
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-dashed border-[#101114]/15">
            <div>
              <div className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#D41473]">
                Sample Salary Slip
              </div>
              <div className="text-[14px] font-extrabold text-[#101114] mt-0.5">
                Aarav Nair · Senior Analyst
              </div>
              <div className="text-[10px] font-medium text-[#626570] ax-mono">
                ID: EMP-1042 · Sample Data
              </div>
            </div>

            {/* Animated Approval Checkmark (8-10s) */}
            <div className="ax-anim-approve inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold text-white shrink-0"
              style={{ background: 'linear-gradient(110deg, #D41473, #FF5C16)' }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Approved
            </div>
          </div>

          {/* Slip Breakdown Rows (Fictional Sample Figures) */}
          <div className="grid grid-cols-3 gap-3 pt-3 text-[11px]">
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#626570]">
                Earnings
              </div>
              <div className="font-extrabold text-[#101114] ax-mono mt-0.5">
                ₹82,000
              </div>
            </div>
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#626570]">
                Deductions
              </div>
              <div className="font-extrabold text-[#D41473] ax-mono mt-0.5">
                -₹6,450
              </div>
            </div>
            <div className="text-right">
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#626570]">
                Net Pay
              </div>
              <div className="font-extrabold text-[#101114] ax-mono mt-0.5">
                ₹75,550
              </div>
            </div>
          </div>

          {/* Mini slip barcode / verification strip */}
          <div className="mt-4 pt-2.5 border-t border-[#101114]/8 flex items-center justify-between text-[9px] font-semibold text-[#626570]">
            <span>Bank WPS Ready</span>
            <span className="ax-mono">Fictional preview data</span>
          </div>
        </div>
      </div>

      {/* Pause / Play Control */}
      <div className="flex items-center justify-between px-2 mt-1">
        <span className="text-[11px] font-semibold text-[#626570]">
          {isRunning ? 'Automated payroll cycle preview' : 'Paused on completed slip'}
        </span>
        <button
          type="button"
          onClick={() => setUserPaused((p) => !p)}
          aria-pressed={userPaused}
          aria-label={isRunning ? 'Pause payroll animation' : 'Play payroll animation'}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border border-[#101114]/15 bg-white text-[#101114] hover:border-[#D41473] hover:text-[#D41473] transition-colors cursor-pointer"
        >
          {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {isRunning ? 'Pause' : 'Play'}
        </button>
      </div>
    </div>
  );
}
