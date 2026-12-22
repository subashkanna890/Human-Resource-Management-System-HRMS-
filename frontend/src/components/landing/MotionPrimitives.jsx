import React, { useEffect, useRef, useState } from 'react';

/**
 * Reusable AixoHR Motion Primitives
 * Lightweight, 60fps transform/opacity/clip-path animations with full prefers-reduced-motion support.
 */

export function FadeReveal({ children, className = '', delay = 0, direction = 'up' }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.14 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const initialTransform =
    direction === 'left'
      ? 'translate3d(-26px, 0, 0)'
      : direction === 'right'
        ? 'translate3d(26px, 0, 0)'
        : 'translate3d(0, 26px, 0)';

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translate3d(0,0,0)' : initialTransform,
        transition: `opacity 700ms cubic-bezier(0.22,1,0.36,1) ${delay}ms, transform 700ms cubic-bezier(0.22,1,0.36,1) ${delay}ms`,
        willChange: 'opacity, transform',
      }}
    >
      {children}
    </div>
  );
}

/**
 * Desktop mouse-driven perspective tilt stage (automatically disabled on touch/mobile & reduced-motion).
 */
export function PerspectiveStage({ children, className = '' }) {
  const ref = useRef(null);
  const [tilt, setTilt] = useState({ rx: 2, ry: -2 });
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia?.('(pointer: fine)').matches;
    setEnabled(!reduced && !!fine);
  }, []);

  const handleMove = (e) => {
    if (!enabled || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ rx: -py * 4.5, ry: px * 5.5 });
  };

  const handleLeave = () => {
    if (!enabled) return;
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={className}
      style={{ perspective: '1400px' }}
    >
      <div
        style={{
          transform: enabled
            ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`
            : 'none',
          transition: 'transform 320ms cubic-bezier(0.22,1,0.36,1)',
          transformStyle: 'preserve-3d',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Clip-path image reveal on viewport entry with subtle hover zoom.
 */
export function ImageRevealFrame({ src, alt, className = '', imgClassName = '', priority = false, aspect = 'aspect-[4/5]' }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(priority);

  useEffect(() => {
    if (priority) return;
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setOpen(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setOpen(true);
          io.disconnect();
        }
      },
      { threshold: 0.16 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [priority]);

  return (
    <div
      ref={ref}
      className={`relative overflow-hidden group ${aspect} ${className}`}
      style={{
        clipPath: open ? 'inset(0% 0% 0% 0%)' : 'inset(8% 0% 0% 0%)',
        opacity: open ? 1 : 0.25,
        transition: 'clip-path 850ms cubic-bezier(0.22,1,0.36,1), opacity 650ms ease',
      }}
    >
      <img
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        className={`w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05] ${imgClassName}`}
      />
    </div>
  );
}
