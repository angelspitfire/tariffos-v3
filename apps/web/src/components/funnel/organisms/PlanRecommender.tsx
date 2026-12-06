'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import type { SubscriptionPlanConfig } from '@tariffos/shared-types';
import {
  recommendSubscriptionPlan,
  type PlanRecommendation,
  type RecommenderCapability,
  type RecommenderTeamSize,
  type RecommenderVolumeTier,
} from '@/lib/funnel/plan-recommender';
import {
  RECOMMENDER_EXTRA_CAPABILITIES,
  RECOMMENDER_TEAM_OPTIONS,
  RECOMMENDER_VOLUME_OPTIONS,
} from '@/lib/funnel/plan-recommender-options';
import { PlanRecommendationCard } from '../molecules/PlanRecommendationCard';

export interface PlanRecommenderProps {
  plans: readonly SubscriptionPlanConfig[];
  paidOnly?: boolean;
  defaultOpen?: boolean;
  enterpriseHref?: string;
  onApplyRecommendation: (recommendation: PlanRecommendation) => void;
}

export function PlanRecommender({
  plans,
  paidOnly = false,
  defaultOpen = false,
  enterpriseHref,
  onApplyRecommendation,
}: PlanRecommenderProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [monthlyVolume, setMonthlyVolume] = useState<RecommenderVolumeTier>(
    paidOnly ? 'medium' : 'low',
  );
  const [teamSize, setTeamSize] = useState<RecommenderTeamSize>('solo');
  const [needsBatch, setNeedsBatch] = useState(false);
  const [capabilities, setCapabilities] = useState<RecommenderCapability[]>([]);

  const visibleVolumes = RECOMMENDER_VOLUME_OPTIONS.filter(
    (v) => !(paidOnly && v.paidOnlyHide),
  );

  const toggleCapability = (cap: RecommenderCapability) => {
    setCapabilities((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap],
    );
  };

  const recommendation = useMemo(
    () =>
      recommendSubscriptionPlan(
        { monthlyVolume, teamSize, needsBatch, capabilities, paidOnly },
        plans,
      ),
    [capabilities, monthlyVolume, needsBatch, paidOnly, plans, teamSize],
  );

  const matchedPlan = plans.find((p) => p.planId === recommendation.planId);

  return (
    <div
      id="recomendador"
      className="rounded-[20px] border border-border-subtle bg-surface-panel overflow-hidden"
    >
      <div className="px-5 py-3.5 min-h-[52px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Sparkles className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-sm font-medium text-ink-primary">
              ¿No sabes qué plan elegir? Usa el recomendador rápido
            </div>
            <div className="text-xs text-ink-muted leading-snug">
              Indica volumen, equipo y necesidades de lotes para sugerirte el plan óptimo.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full border border-border-strong bg-surface-app hover:bg-surface-hover text-xs font-medium text-accent-ink shrink-0 whitespace-nowrap transition-colors cursor-pointer"
        >
          <span>{isOpen ? 'Ocultar' : 'Recomendar plan'}</span>
          {isOpen ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {isOpen ? (
        <div className="px-5 pb-5 pt-4 border-t border-border-subtle grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-ink-muted">
                1. Clasificaciones estimadas por mes
              </div>
              <div className="flex flex-wrap gap-2">
                {visibleVolumes.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={monthlyVolume === opt.id}
                    onClick={() => setMonthlyVolume(opt.id)}
                    className={`px-3 min-h-[40px] rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      monthlyVolume === opt.id
                        ? 'bg-surface-inverted text-ink-on-inverted border-transparent'
                        : 'bg-surface-app text-ink-secondary border-border-subtle hover:border-border-strong'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-ink-muted">
                2. Tamaño del equipo
              </div>
              <div className="flex flex-wrap gap-2">
                {RECOMMENDER_TEAM_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={teamSize === opt.id}
                    onClick={() => setTeamSize(opt.id)}
                    className={`px-3 min-h-[40px] rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      teamSize === opt.id
                        ? 'bg-surface-inverted text-ink-on-inverted border-transparent'
                        : 'bg-surface-app text-ink-secondary border-border-subtle hover:border-border-strong'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-ink-muted">
                3. Capacidades clave
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={needsBatch}
                  onClick={() => setNeedsBatch((prev) => !prev)}
                  className={`px-3 min-h-[40px] rounded-full text-xs font-normal border transition-colors cursor-pointer whitespace-nowrap ${
                    needsBatch
                      ? 'bg-accent-soft text-accent-ink border-accent-brand'
                      : 'bg-surface-app text-ink-secondary border-border-subtle hover:border-border-strong'
                  }`}
                >
                  Carga por lotes
                </button>
                {RECOMMENDER_EXTRA_CAPABILITIES.map((opt) => {
                  const active = capabilities.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleCapability(opt.id)}
                      className={`px-3 min-h-[40px] rounded-full text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-accent-soft text-accent-ink border-accent-brand'
                          : 'bg-surface-app text-ink-secondary border-border-subtle hover:border-border-strong'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <PlanRecommendationCard
            recommendation={recommendation}
            matchedPlan={matchedPlan}
            enterpriseHref={enterpriseHref}
            onApply={() => onApplyRecommendation(recommendation)}
          />
        </div>
      ) : null}
    </div>
  );
}
