import { z } from 'zod';

export const SubscriptionStatusSchema = z.enum([
  'trial',
  'pending_payment',
  'active',
  'past_due',
  'suspended',
  'cancelled',
]);

export const SubscriptionBillingCycleSchema = z.enum(['monthly', 'annual', 'custom']);

export const ManualPaymentMethodSchema = z.enum([
  'transferencia_usd',
  'zelle',
  'pago_movil',
  'binance_pay',
  'transferencia_bs',
  'efectivo',
  'otro',
]);

export const ManualPaymentStatusSchema = z.enum([
  'pending_verification',
  'verified',
  'rejected',
]);

export const SubscriptionPlanConfigSchema = z.object({
  planId: z.string(),
  name: z.string(),
  description: z.string(),
  monthlyPriceUsd: z.number().nonnegative(),
  annualPriceUsd: z.number().nonnegative(),
  annualOnly: z.boolean().optional(),
  oneTimeOnly: z.boolean().optional(),
  customPricing: z.boolean().optional(),
  allowBatch: z.boolean().optional(),
  creditableDays: z.number().int().positive().optional(),
  maxUsers: z.number().int().positive().optional(),
  maxTrialSeats: z.number().int().positive().optional(),
  remainingTrialSeats: z.number().int().nonnegative().optional(),
  currency: z.enum(['USD', 'EUR']),
  monthlyQuota: z.number().int().nonnegative(),
  features: z.array(z.string()),
  paymentInstructions: z.string(),
  published: z.boolean(),
  sortOrder: z.number().int(),
});

export const ManualPaymentRecordSchema = z.object({
  paymentId: z.string(),
  userId: z.string(),
  tenantId: z.string(),
  userEmail: z.string(),
  companyName: z.string().optional(),
  planId: z.string(),
  planName: z.string(),
  billingCycle: SubscriptionBillingCycleSchema,
  monthsCovered: z.number().int().positive(),
  amount: z.number().positive(),
  currency: z.enum(['USD', 'EUR', 'VES']),
  method: ManualPaymentMethodSchema,
  referenceCode: z.string().min(2),
  paidAt: z.string(),
  status: ManualPaymentStatusSchema,
  receiptStorageKey: z.string().optional(),
  notes: z.string().optional(),
  verifiedBy: z.string().optional(),
  verifiedAt: z.string().optional(),
  rejectionReason: z.string().optional(),
});

export type SubscriptionStatus = z.infer<typeof SubscriptionStatusSchema>;
export type SubscriptionBillingCycle = z.infer<typeof SubscriptionBillingCycleSchema>;
export type ManualPaymentMethod = z.infer<typeof ManualPaymentMethodSchema>;
export type ManualPaymentStatus = z.infer<typeof ManualPaymentStatusSchema>;
export type SubscriptionPlanConfig = z.infer<typeof SubscriptionPlanConfigSchema>;
export type ManualPaymentRecord = z.infer<typeof ManualPaymentRecordSchema>;

export const DEFAULT_PAYMENT_INSTRUCTIONS = [
  '1. Transferencia / Zelle: solicita los datos de cuenta vigentes a soporte@haforis.com indicando tu correo.',
  '2. Pago Móvil o Transferencia nacional (Bs.): adjunta el comprobante con referencia bancaria completa.',
  '3. Binance Pay (USDT): conserva el Order ID / TxID y repórtalo en el formulario.',
  'Activación verificada en menos de 24 horas hábiles.',
].join('\n');

export const TRIAL_CLASSIFICATION_LIMIT = 10;
export const COURTESY_ONBOARDING_LIMIT = 3;
export const TRIAL_MAX_BATCH_ROWS = 5;

export const ONBOARDING_TRIAL_PLAN: SubscriptionPlanConfig = {
  planId: 'trial',
  name: 'Prueba Gratis',
  description: 'Evalúa Haforis en vivo con tus propios productos antes de activar un plan.',
  monthlyPriceUsd: 0,
  annualPriceUsd: 0,
  allowBatch: false,
  maxUsers: 1,
  currency: 'USD',
  monthlyQuota: TRIAL_CLASSIFICATION_LIMIT,
  features: [
    `${TRIAL_CLASSIFICATION_LIMIT} clasificaciones arancelarias completas (RGI 1–6)`,
    '1 usuario con acceso inmediato al workspace',
    'Sin tarjeta de crédito ni activación manual',
  ],
  paymentInstructions: 'Acceso inmediato sin costo.',
  published: true,
  sortOrder: 0,
};

export const SAAS_PLANS: readonly SubscriptionPlanConfig[] = [
  {
    planId: 'pilot',
    name: 'Piloto Operativo',
    description:
      'Prueba operativa en producción con tus propias facturas: 250 clasificaciones que no caducan, lotes en Excel y dictámenes PDF auditables.',
    monthlyPriceUsd: 150,
    annualPriceUsd: 0,
    oneTimeOnly: true,
    allowBatch: true,
    creditableDays: 30,
    maxUsers: 2,
    currency: 'USD',
    monthlyQuota: 250,
    features: [
      '250 clasificaciones completas sin fecha de vencimiento',
      'Hasta 2 usuarios + procesamiento masivo por lotes (Excel/CSV)',
      'Dictámenes técnicos PDF con cálculo CIF, Unidad Física y respaldo RGI 1–6',
      '$150 acreditables al 100% al activar el Plan Agencia (mensual o anual) dentro de los primeros 30 días + 1 sesión de onboarding',
    ],
    paymentInstructions: DEFAULT_PAYMENT_INSTRUCTIONS,
    published: true,
    sortOrder: 1,
  },
  {
    planId: 'agencia',
    name: 'Agencia',
    description:
      'Estación operativa completa para agencias de aduanas e importadores recurrentes con lotes Excel/CSV, catálogo SKU corporativo y dictámenes suscribibles.',
    monthlyPriceUsd: 300,
    annualPriceUsd: 3000,
    allowBatch: true,
    maxUsers: 5,
    currency: 'USD',
    monthlyQuota: 1000,
    features: [
      'Hasta 1,000 clasificaciones/mes (ampliación rápida de cupo bajo demanda sin detener tus despachos)',
      'Hasta 5 usuarios con firma gráfica y membrete de Registro SENIAT / RIF',
      'Sábana por lotes (Excel/CSV), triage por nivel de confianza y catálogo SKU corporativo',
      'Calculadora tributaria CIF oficial y trazabilidad documental de expediente',
    ],
    paymentInstructions: DEFAULT_PAYMENT_INSTRUCTIONS,
    published: true,
    sortOrder: 2,
  },
  {
    planId: 'enterprise',
    name: 'Enterprise',
    description:
      'Para grandes agencias aduanales, operadores logísticos y grupos importadores multi-sucursal con alto volumen, migración histórica de SKU e integraciones.',
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    customPricing: true,
    allowBatch: true,
    maxUsers: 25,
    currency: 'USD',
    monthlyQuota: 5000,
    features: [
      'Volumen mensual, usuarios y sucursales a la medida de tu operación',
      'Operación multi-aduana, arquitectura multi-país bajo demanda y carga inicial de catálogo SKU',
      'Auditoría tributaria masiva, integraciones ERP y SLA dedicado',
      'Acompañamiento merceológico prioritario y entrenamiento a tu equipo de liquidadores',
    ],
    paymentInstructions:
      'Plan a medida. Solicita una cotización personalizada según tu volumen y sucursales.',
    published: true,
    sortOrder: 3,
  },
] as const;
