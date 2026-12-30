export type StudioOrderStatus = 'PENDING' | 'PAID' | 'UPLOADED' | 'TRAINING' | 'DELIVERED';

export type StudioPackageTier = 'CO_BAN' | 'TRON_GOI';

export interface StudioSession {
  orderCode: string;
  clientId?: string;
  signedToken: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  packageName: string;
  packageTier: StudioPackageTier;
  status: StudioOrderStatus;
  usedMinutes: number;
  isAdmin?: boolean;
  isPreview?: boolean;
  voiceReady?: boolean;
  authenticatedAt?: string;
}

export type VoiceStyleId = 'default' | 'storytelling' | 'sales_energetic';

export interface VoiceStyleOption {
  id: VoiceStyleId;
  shortLabel: string;
  label: string;
  description: string;
  requiresFullPackage: boolean;
}

export interface PronunciationRule {
  id: string;
  source: string;
  spoken: string;
}

export type SentenceStatus = 'idle' | 'generating' | 'ready' | 'stale' | 'error';

export interface ScriptSentence {
  id: string;
  text: string;
  status: SentenceStatus;
  durationSec: number;
  audioBlob?: Blob;
  audioUrl?: string;
  error?: string;
  voiceStyleId?: VoiceStyleId;
  speed?: number;
  synthesizedText?: string;
}

export type FairUseLevel = 'normal' | 'warning' | 'exceeded';

export interface FairUseQuota {
  usedMinutes: number;
  limitMinutes: number;
  warnThresholdMinutes: number;
  remainingMinutes: number;
  percent: number;
  level: FairUseLevel;
}

export interface StudioRenderResult {
  audioBlob: Blob;
  durationSec: number;
  simulated: boolean;
}
