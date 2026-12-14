import React from 'react';

const BRAND_ASSETS = {
  light: '/assets/brand/aixohr-logo-light-mode.png',
  dark: '/assets/brand/aixohr-logo-dark-mode.png',
  icon: '/assets/brand/aixohr-icon-transparent.png',
};

/**
 * Reusable theme-aware aixohr Logo component.
 * Renders the exact supplied transparent PNGs with zero filters, shadows, padding, or background boxes.
 *
 * Props:
 * - variant: 'full' | 'icon' (default 'full')
 * - height: height in pixels or CSS length (default 36)
 * - surface: 'auto' | 'light' | 'dark' (default 'auto'; set explicitly on fixed-background surfaces)
 * - className: optional wrapper class names
 */
export default function Logo({ variant = 'full', height = 36, surface = 'auto', className = '' }) {
  const heightStyle = typeof height === 'number' ? `${height}px` : height;

  if (variant === 'icon') {
    return (
      <img
        src={BRAND_ASSETS.icon}
        alt="aixohr"
        width={570}
        height={560}
        style={{ height: heightStyle, width: 'auto', aspectRatio: '570 / 560' }}
        className={`block object-contain shrink-0 ${className}`}
      />
    );
  }

  const fullStyle = { height: heightStyle, width: 'auto', aspectRatio: '2783 / 608' };

  if (surface === 'light') {
    return (
      <img
        src={BRAND_ASSETS.light}
        alt="aixohr"
        width={2783}
        height={608}
        style={fullStyle}
        className={`block object-contain shrink-0 ${className}`}
      />
    );
  }

  if (surface === 'dark') {
    return (
      <img
        src={BRAND_ASSETS.dark}
        alt="aixohr"
        width={2783}
        height={608}
        style={fullStyle}
        className={`block object-contain shrink-0 ${className}`}
      />
    );
  }

  return (
    <span className={`inline-flex items-center shrink-0 ${className}`}>
      <img
        src={BRAND_ASSETS.light}
        alt="aixohr"
        width={2783}
        height={608}
        style={fullStyle}
        className="ax-logo-light object-contain shrink-0"
      />
      <img
        src={BRAND_ASSETS.dark}
        alt="aixohr"
        width={2783}
        height={608}
        style={fullStyle}
        className="ax-logo-dark object-contain shrink-0"
      />
    </span>
  );
}
