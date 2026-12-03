import { describe, expect, it } from 'vitest';
import { CreatePlanInputSchema, UpdatePlanInputSchema } from '../admin';

describe('Plan input schemas', () => {
  it('keeps omitted fields undefined on UpdatePlanInputSchema without applying create defaults', () => {
    const parsed = UpdatePlanInputSchema.parse({ isArchived: true });

    expect(parsed).toEqual({ isArchived: true });
    expect(parsed.annualOnly).toBeUndefined();
    expect(parsed.maxTokens).toBeUndefined();
    expect(parsed.maxUsers).toBeUndefined();
    expect(parsed.overagePrice).toBeUndefined();
    expect(parsed.allowOverage).toBeUndefined();
    expect(parsed.isPublic).toBeUndefined();
    expect(parsed.features).toBeUndefined();
  });

  it('applies defaults on CreatePlanInputSchema when omitted', () => {
    const parsed = CreatePlanInputSchema.parse({
      name: 'starter',
      displayName: 'Starter',
      basePrice: 99,
      classificationLimit: 100,
    });

    expect(parsed.annualOnly).toBe(false);
    expect(parsed.maxTokens).toBe(1_000_000);
    expect(parsed.maxUsers).toBe(1);
    expect(parsed.overagePrice).toBe(0);
    expect(parsed.allowOverage).toBe(false);
    expect(parsed.isPublic).toBe(true);
    expect(parsed.features).toEqual([]);
  });
});
