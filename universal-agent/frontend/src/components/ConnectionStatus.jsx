import React from 'react';

const STATUS_STYLES = {
  'Not connected': {
    dot: 'bg-neutral-400',
    badge: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  },
  Connecting: {
    dot: 'bg-amber-500 animate-pulse',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  Connected: {
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  'Connection failed': {
    dot: 'bg-rose-500',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export default function ConnectionStatus({ status = 'Not connected' }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES['Not connected'];

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${style.badge}`}
      role="status"
      aria-live="polite"
    >
      <span className={`h-2 w-2 rounded-full ${style.dot}`} />
      {status}
    </span>
  );
}
