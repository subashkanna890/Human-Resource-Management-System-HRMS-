import React, { useEffect, useRef, useState } from 'react';

/**
 * Full-screen brand startup overlay using <aixo-motion mode="intro">.
 * Fades out immediately once `active` becomes false — never introduces artificial delays.
 */
export function AixoBrandIntro({ active }) {
  const [mounted, setMounted] = useState(Boolean(active));
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (active) {
      setMounted(true);
      setFading(false);
      return undefined;
    }
    if (!mounted) return undefined;
    setFading(true);
    const id = setTimeout(() => setMounted(false), 220);
    return () => clearTimeout(id);
  }, [active, mounted]);

  if (!mounted) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={active}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[var(--bg-primary)] text-[var(--text-primary)] transition-opacity duration-[220ms] ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <aixo-motion mode="intro" />
    </div>
  );
}

/**
 * Debounced busy loader using <aixo-motion mode="busy">.
 * Appears ONLY if `active` stays true longer than `delayMs` (default 180ms).
 * Clears immediately when loading completes, errors, or unmounts.
 */
export function AixoBusyLoader({ active, size = 28, delayMs = 180, className = '' }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return undefined;
    }
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => {
      clearTimeout(timer);
      setVisible(false);
    };
  }, [active, delayMs]);

  if (!visible) return null;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      aria-busy="true"
    >
      <aixo-motion
        mode="busy"
        style={{ '--aixo-size': `${size}px` }}
      />
    </span>
  );
}

/**
 * Single persistent sidebar logo using <aixo-motion mode="side">.
 * Keeps the "A" symbol stationary at the same left anchor and smoothly
 * reveals/hides the wordmark over 220ms when `collapsed` changes.
 */
export function AixoSideLogo({ collapsed = false, width = 146, className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.toggleAttribute('collapsed', Boolean(collapsed));
  }, [collapsed]);

  return (
    <aixo-motion
      ref={ref}
      mode="side"
      class={className}
      style={{ '--aixo-width': `${width}px` }}
    />
  );
}
