'use client';

import { useEffect } from 'react';

export default function PWARegistration() {
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      window.location.protocol.startsWith('http')
    ) {
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((k) => k === 'momken-flutter-v1')
                .map((k) => caches.delete(k))
            )
          )
          .catch(() => {});
      }

      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          reg.update().catch(() => {});
          if (reg.installing) {
            console.log('[PWA] Service Worker installing');
          } else if (reg.active) {
            console.log('[PWA] Service Worker active');
          }
        })
        .catch((err) => {
          console.warn('[PWA] Service Worker registration failed:', err);
        });
    }
  }, []);

  return null;
}
