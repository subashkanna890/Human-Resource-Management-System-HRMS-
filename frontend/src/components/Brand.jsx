import React from 'react';
import Logo from './Logo';

// Kept as a thin alias over <Logo /> for backwards compatibility.
export default function Brand({ collapsed = false, height = 36, surface = 'auto' }) {
  return <Logo variant={collapsed ? 'icon' : 'full'} height={height} surface={surface} />;
}
