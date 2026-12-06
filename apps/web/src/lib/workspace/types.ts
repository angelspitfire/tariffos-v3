import type {
  A2UICanvasComponent,
  A2UIDossierComponent,
  A2UIEnvelope,
  A2UIMerceologicalSheet,
  A2UIVerdictComponent,
  DossierReviewStatus,
  IncotermCode,
  OperationalStatus,
  ProcessActivityEvent,
  ProcessItemProgress,
  ProcessKind,
  StreamProgressEvent,
  UserProfileSettings,
} from '@tariffos/shared-types';

export interface BatchItemConfirmation {
  hsCode: string;
  adValoremPercent: number;
  legalRegime: string;
  answers: Record<string, string>;
  merceologicalSheet?: A2UIMerceologicalSheet;
}

export interface WorkspaceAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  status?: 'extracting' | 'ready' | 'error';
  extractedText?: string;
  imageDataUrl?: string;
  storageKey?: string;
  estimatedRows?: number;
  scannedPdf?: boolean;
  warningMessage?: string;
}

export interface ActiveThreadBatchJob {
  filingId: string;
  fileName: string;
  totalItems: number;
  status: string;
}

export interface WorkspaceMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  jurisdictionId: string;
  authorUserId?: string;
  authorName?: string;
  authorInitials?: string;
  attachments?: WorkspaceAttachment[];
  envelope?: A2UIEnvelope;
  progress?: StreamProgressEvent;
  latencyMs?: number;
}

export interface WorkspaceThread {
  id: string;
  title: string;
  jurisdictionId: string;
  status: 'regular' | 'archived';
  eveSessionId?: string;
  processKind?: ProcessKind;
  operationalStatus?: OperationalStatus;
  clientRef?: string | null;
  primaryHsCode?: string | null;
  itemProgress?: ProcessItemProgress | null;
  activeBatchJob?: ActiveThreadBatchJob | null;
  createdByUserId?: string | null;
  assignedToUserId?: string | null;
  processEvents?: ProcessActivityEvent[];
  messagesLoaded?: boolean;
  messages: WorkspaceMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface CanvasArtifact {
  id: string;
  title: string;
  code: string;
  createdAt: string;
  components: A2UICanvasComponent[];
}

export interface DossierVersionSnapshot {
  artifactId: string;
  versionNumber: number;
  timestamp: string;
  triggerLabel: string;
  dossier: A2UIDossierComponent;
  verdict?: A2UIVerdictComponent;
}

export interface SkuDraftSeed {
  sku: string;
  title: string;
  description: string;
  hsCode: string;
  jurisdictionId: string;
  adValoremPercent: number;
  vatPercent: number;
  legalRegime: string;
  originCountry?: string;
  incoterm?: IncotermCode;
  notes?: string;
  reviewStatus?: DossierReviewStatus;
}

export interface WorkspaceToast {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning';
}

export type AnalyticsTabId = 'summary' | 'hs_distribution' | 'hitl_timings' | 'recent_compare';

export const DEFAULT_USER_PROFILE: UserProfileSettings = {
  fullName: 'Agente Aduanal',
  email: 'operaciones@tariffos.app',
  role: 'Agente de Aduanas',
  companyName: 'Haforis Workspace',
  brokerLicense: 'SENIAT-DEMO',
  themePreference: 'light',
  defaultJurisdictionId: 've-seniat',
  defaultIncoterm: 'FOB',
  preferredCurrency: 'USD',
  detailLevel: 'standard',
  approvalWorkflowMode: 'agent_decides',
  autoOpenCanvas: false,
  updatedAt: new Date(0).toISOString(),
};
