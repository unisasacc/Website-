'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { FaImage } from 'react-icons/fa';
import { cn } from '@/lib/utils';

// next/image with a graceful fallback: if the photo is missing/broken (deleted
// upload, dead pasted link) the card keeps its shape with a neutral placeholder
// (initials when fallbackLabel is given) instead of a broken-image hole.
// Accepts the same props as next/image; `fill` and fixed width/height both work.
export default function SafeImage({ src, alt = '', fallbackLabel, className, onError, ...props }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);

  if (!src || broken) {
    const initials = fallbackLabel
      ? String(fallbackLabel).split(/\s+/).filter((w) => w && !w.endsWith('.')).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
      : '';
    return (
      <span
        role="img"
        aria-label={alt || fallbackLabel || 'Photo unavailable'}
        className={cn(
          'flex items-center justify-center bg-gradient-to-br from-surface-2 to-canvas-2 text-muted',
          props.fill && 'absolute inset-0 h-full w-full',
          className
        )}
      >
        {initials ? <span className="text-lg font-bold text-orange-700 dark:text-orange-400">{initials}</span> : <FaImage aria-hidden className="text-2xl opacity-60" />}
      </span>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      className={className}
      onError={(e) => {
        setBroken(true);
        onError?.(e);
      }}
      {...props}
    />
  );
}
