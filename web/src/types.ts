export type NavTab = "dashboard" | "playground" | "settings" | "account";

export type LensId = "quick" | "fixit" | "nature" | "label";

export type InferencePreference = "PREFER_ON_DEVICE" | "ONLY_ON_DEVICE" | "PREFER_IN_CLOUD";

export type InferenceSourceLabel = "on_device" | "in_cloud" | "pending_offline";

export type VoicePersona = "Aoede" | "Charon" | "Fenrir" | "Kore" | "Puck";

export type BackchannelStyle = "natural" | "frequent" | "concise";

export interface Hypothesis {
  name: string;
  confidence: number; // 0 to 100
  traits: string;
  distinguisher: string;
}

export interface IdentificationRecord {
  id: string;
  uid: string;
  lens: LensId;
  imageDataUrl: string; // compressed JPEG thumbnail
  topGuess: string;
  category: string;
  confidence: number;
  summary: string;
  cautionNote: string;
  hypotheses: Hypothesis[];
  clarifyingQuestion: string;
  inferenceSource: InferenceSourceLabel;
  modelUsed: string;
  latencyMs: number;
  cloudVerified: boolean;
  needsCloudVerification: boolean;
  voiceTranscript: { role: "user" | "wit"; text: string; timestamp: number }[];
  createdAt: number;
  updatedAt: number;
}

export interface AppSettings {
  inferencePreference: InferencePreference;
  defaultLens: LensId;
  voicePersona: VoicePersona;
  backchannelStyle: BackchannelStyle;
  compareMode: boolean;
}

export interface RemoteConfigState {
  cloudModel: string;
  liveModel: string;
  enableSearchGrounding: boolean;
  confidenceThreshold: number;
  lastFetchedAt: number | null;
}

export const LENS_CONFIG: Record<
  LensId,
  { label: string; tagline: string; promptFocus: string }
> = {
  quick: {
    label: "Quick ID",
    tagline: "Everyday objects, tools & mysteries",
    promptFocus:
      "Identify the object concisely, explain what it is used for, and highlight distinguishing visual cues.",
  },
  fixit: {
    label: "Fix-It & Hardware",
    tagline: "Cables, parts, fasteners & warning lights",
    promptFocus:
      "Identify the hardware part, connector standard, pinout/sizing clues, compatibility, and safety or repair checks.",
  },
  nature: {
    label: "Nature & Trail",
    tagline: "Plants, mushrooms, insects & rocks",
    promptFocus:
      "Identify species or specimen, list dangerous or toxic lookalikes explicitly in cautionNote, and suggest key field traits to inspect.",
  },
  label: {
    label: "Label & Travel",
    tagline: "Foreign labels, symbols & artifacts",
    promptFocus:
      "Translate and explain markings, care symbols, ingredients/allergens, or cultural/historical origin.",
  },
};
