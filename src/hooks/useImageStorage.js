'use client';
import { useEffect, useState } from 'react';
import { apiSecure } from '@/lib/api-client';

// Where image uploads go (Dashboard → Settings → Image Storage → default). One request is shared by
// every upload control on the page (kept 60 s): { defaultProvider, label, available }.
let shared = null;
let sharedAt = 0;

function load() {
  if (!shared || Date.now() - sharedAt > 60_000) {
    sharedAt = Date.now();
    shared = apiSecure.get('/image-storage').then(
      (res) => res.data.data,
      () => null
    );
  }
  return shared;
}

export default function useImageStorage({ enabled = true } = {}) {
  const [state, setState] = useState({ loading: enabled, defaultProvider: '', label: '', available: true });
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    load().then((data) => alive && setState({ loading: false, ...(data || {}) }));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return state;
}
