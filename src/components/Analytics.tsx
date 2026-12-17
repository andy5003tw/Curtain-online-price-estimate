'use client';

import { useEffect } from 'react';
import { initializeAnalytics, trackContactLink } from '@/lib/analytics';

export default function Analytics() {
  useEffect(() => {
    if (!initializeAnalytics()) return;

    // Capture clicks before the floating LINE menu stops propagation.
    document.addEventListener('click', trackContactLink, true);
    return () => document.removeEventListener('click', trackContactLink, true);
  }, []);

  return null;
}
