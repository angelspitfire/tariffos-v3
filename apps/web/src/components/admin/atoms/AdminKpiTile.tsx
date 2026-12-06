import type { ReactNode } from 'react';
import Link from 'next/link';
import { FunnelCard } from '@/components/funnel/atoms/FunnelCard';

export interface AdminKpiTileProps {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'brand' | 'amber' | 'emerald' | 'rose';
  icon?: ReactNode;
  href?: string;
}

const TONE_CLASS: Record<NonNullable<AdminKpiTileProps['tone']>, string> = {
  default: 'text-ink-primary',
  brand: 'text-accent-ink',
  amber: 'text-amber-700 dark:text-amber-400',
  emerald: 'text-emerald-700 dark:text-emerald-400',
  rose: 'text-rose-700 dark:text-rose-400',
};

export function AdminKpiTile({
  label,
  value,
  hint,
  tone = 'default',
  icon,
  href,
}: AdminKpiTileProps) {
  const card = (
    <FunnelCard
      padding="p-4"
      className={`h-full space-y-1 ${href ? 'hover:border-accent-border transition-colors' : ''}`}
    >
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-ink-muted">
        <span>{label}</span>
        {icon}
      </div>
      <div className={`text-2xl font-bold font-mono tabular-nums ${TONE_CLASS[tone]}`}>
        {value}
      </div>
      {hint && <div className="text-[11px] text-ink-subtle">{hint}</div>}
    </FunnelCard>
  );

  if (href) {
    return (
      <Link href={href} className="block group rounded-2xl focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none">
        {card}
      </Link>
    );
  }
  return card;
}
