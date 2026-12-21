'use client';

import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface PromoCountdownProps {
  endsAtIso: string;
  label?: string;
}

function formatRemaining(ms: number) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  return { days, hours, mins };
}

export default function PromoCountdown({ endsAtIso, label = 'Ends in' }: PromoCountdownProps) {
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  useEffect(() => {
    const endMs = new Date(endsAtIso).getTime();
    const tick = () => {
      const diff = Math.max(0, endMs - Date.now());
      setRemainingMs(diff);
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [endsAtIso]);

  if (remainingMs !== null && remainingMs <= 0) {
    return null;
  }

  const { days, hours, mins } =
    remainingMs === null ? { days: 0, hours: 0, mins: 0 } : formatRemaining(remainingMs);

  return (
    <div
      role="timer"
      aria-live="off"
      className="inline-flex items-center gap-2 rounded-full border border-[#4A5D4E]/30 bg-[#F0F4F1] px-3 py-1 text-xs font-medium text-[#121212]"
    >
      <Clock className="w-3.5 h-3.5 text-[#4A5D4E]" aria-hidden="true" />
      <span>{label}:</span>
      {remainingMs === null ? (
        <span className="font-mono font-bold">&mdash;</span>
      ) : (
        <span className="font-mono font-bold">
          {days}d {String(hours).padStart(2, '0')}h {String(mins).padStart(2, '0')}m
        </span>
      )}
    </div>
  );
}
