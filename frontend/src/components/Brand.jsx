import React from 'react';

// Supplied aixohr brand assets — rendered verbatim with no redrawing, recoloring, or stretching.
export default function Brand({ collapsed = false, heightClass = 'h-8', lightPlate = false }) {
  if (collapsed) {
    return (
      <img
        src="/aixohr-icon.svg"
        alt="aixohr"
        width={36}
        height={36}
        className="w-9 h-9 block object-contain shrink-0"
      />
    );
  }
  return (
    <span className={lightPlate ? 'ax-brand-plate inline-flex items-center shrink-0' : 'inline-flex items-center shrink-0'}>
      <img
        src="/aixohr-logo-transparent.png"
        alt="aixohr"
        width={111}
        height={32}
        style={{ aspectRatio: '3055 / 880' }}
        className={`${heightClass} w-auto block object-contain shrink-0`}
      />
    </span>
  );
}
