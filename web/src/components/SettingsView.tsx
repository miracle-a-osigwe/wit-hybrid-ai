import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Database,
  Mic,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Trash2,
} from "lucide-react";
import {
  LENS_CONFIG,
  type AppSettings,
  type BackchannelStyle,
  type InferencePreference,
  type LensId,
  type RemoteConfigState,
  type VoicePersona,
} from "../types";

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: Partial<AppSettings>) => void;
  remoteConfig: RemoteConfigState;
  onRefreshRemoteConfig: () => Promise<void>;
  appCheckReady: boolean;
  onClearLocalCache: () => void;
}

const VOICE_OPTIONS: { id: VoicePersona; desc: string }[] = [
  { id: "Aoede", desc: "Warm, clear conversational guide" },
  { id: "Charon", desc: "Calm, grounded technical tone" },
  { id: "Fenrir", desc: "Energetic, expressive field partner" },
  { id: "Kore", desc: "Crisp, steady & articulate" },
  { id: "Puck", desc: "Upbeat, quick-witted companion" },
];

export function SettingsView({
  settings,
  onUpdateSettings,
  remoteConfig,
  onRefreshRemoteConfig,
  appCheckReady,
  onClearLocalCache,
}: SettingsViewProps) {
  const [nanoStatus, setNanoStatus] = useState<string>("Checking browser Nano...");
  const [refreshingRc, setRefreshingRc] = useState(false);

  useEffect(() => {
    async function checkBrowserNano() {
      try {
        const win = window as unknown as {
          LanguageModel?: { availability: () => Promise<string> };
          ai?: { languageModel?: { availability?: () => Promise<string> } };
        };
        if (win.LanguageModel?.availability) {
          const status = await win.LanguageModel.availability();
          setNanoStatus(`Chrome LanguageModel API: ${status}`);
          return;
        }
        if (win.ai?.languageModel?.availability) {
          const status = await win.ai.languageModel.availability();
          setNanoStatus(`Chrome window.ai API: ${status}`);
          return;
        }
        setNanoStatus("Not detected in this browser (Cloud fallback active)");
      } catch {
        setNanoStatus("Unavailable in current browser (Cloud fallback active)");
      }
    }
    checkBrowserNano();
  }, []);

  async function handleRefreshRc() {
    setRefreshingRc(true);
    try {
      await onRefreshRemoteConfig();
    } finally {
      setRefreshingRc(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] p-6 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5B7355]">
          <Sliders className="h-4 w-4" />
          Engine & Voice Configuration
        </div>
        <h1 className="mt-1 text-2xl font-extrabold text-[#243023]">Settings</h1>
        <p className="mt-1 text-sm text-[#5F6B5D]">
          Control how Firebase AI Logic routes visual triage between Gemini Nano on-device and Cloud, plus your Gemini Live voice behavior.
        </p>
      </div>

      {/* Hybrid Inference Mode */}
      <section className="rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Cpu className="h-5 w-5 text-[#5B7355]" />
          <h2 className="text-base font-bold text-[#243023]">
            Hybrid Visual Inference Mode
          </h2>
        </div>
        <p className="mt-1 text-xs text-[#5F6B5D]">
          Controls Stage 1 visual identification before/alongside your Gemini Live voice session.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {(
            [
              {
                id: "PREFER_ON_DEVICE",
                title: "Auto Hybrid",
                desc: "Runs Gemini Nano locally when available; seamlessly falls back to Cloud.",
              },
              {
                id: "ONLY_ON_DEVICE",
                title: "Private / Offline Only",
                desc: "Strictly local execution + device TTS/STT. Never sends images to Cloud.",
              },
              {
                id: "PREFER_IN_CLOUD",
                title: "Cloud Priority",
                desc: "Prioritizes Cloud Gemini for complex items; falls back locally if offline.",
              },
            ] as { id: InferencePreference; title: string; desc: string }[]
          ).map((mode) => {
            const active = settings.inferencePreference === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onUpdateSettings({ inferencePreference: mode.id })}
                className={`rounded-2xl border p-4 text-left transition ${
                  active
                    ? "border-[#5B7355] bg-[#EBF1E8]/70 shadow-sm"
                    : "border-[#E6DFD3] bg-[#F7F4EE]/50 hover:bg-[#F7F4EE]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#243023]">
                    {mode.title}
                  </span>
                  {active && <CheckCircle2 className="h-4 w-4 text-[#5B7355]" />}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5F6B5D]">
                  {mode.desc}
                </p>
              </button>
            );
          })}
        </div>

        <label className="mt-4 flex cursor-pointer items-center justify-between rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE]/60 px-4 py-3">
          <div>
            <p className="text-sm font-bold text-[#243023]">
              Nano vs. Cloud Side-by-Side Compare
            </p>
            <p className="text-xs text-[#5F6B5D]">
              In Auto Hybrid mode, also benchmark Cloud response latency alongside local inference.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.compareMode}
            onChange={(e) => onUpdateSettings({ compareMode: e.target.checked })}
            className="h-5 w-5 accent-[#5B7355]"
          />
        </label>
      </section>

      {/* Gemini Live Voice Engine */}
      <section className="rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Mic className="h-5 w-5 text-[#C86446]" />
          <h2 className="text-base font-bold text-[#243023]">
            Gemini Live Voice & Local Context Mirroring
          </h2>
        </div>
        <p className="mt-1 text-xs text-[#5F6B5D]">
          WIT listens naturally with backchannels and mirrors your spoken cadence, phrasing, and local context.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#5F6B5D]">
              Voice Persona
            </p>
            <div className="mt-2 space-y-2">
              {VOICE_OPTIONS.map((v) => {
                const active = settings.voicePersona === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onUpdateSettings({ voicePersona: v.id })}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                      active
                        ? "border-[#C86446] bg-[#F8EAE4] font-bold text-[#243023]"
                        : "border-[#E6DFD3] bg-[#F7F4EE]/50 text-[#5F6B5D] hover:text-[#243023]"
                    }`}
                  >
                    <span>{v.id}</span>
                    <span className="text-[11px] font-normal">{v.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#5F6B5D]">
                Active Listening Backchannels
              </p>
              <div className="mt-2 space-y-2">
                {(
                  [
                    {
                      id: "frequent",
                      label: "Lively Partner",
                      desc: "Frequent brief cues ('mm-hmm', 'gotcha', 'looking closely') as you talk.",
                    },
                    {
                      id: "natural",
                      label: "Natural Balanced",
                      desc: "Warm human acknowledgments on pauses and visual changes.",
                    },
                    {
                      id: "concise",
                      label: "Direct Field Mode",
                      desc: "Minimal interjections; jumps straight to identification.",
                    },
                  ] as { id: BackchannelStyle; label: string; desc: string }[]
                ).map((style) => {
                  const active = settings.backchannelStyle === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ backchannelStyle: style.id })
                      }
                      className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                        active
                          ? "border-[#5B7355] bg-[#EBF1E8] text-[#243023]"
                          : "border-[#E6DFD3] bg-[#F7F4EE]/50 text-[#5F6B5D]"
                      }`}
                    >
                      <p className="font-bold">{style.label}</p>
                      <p className="mt-0.5 text-[11px] opacity-90">{style.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#5F6B5D]">
                Default Context Lens
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(Object.keys(LENS_CONFIG) as LensId[]).map((lensId) => (
                  <button
                    key={lensId}
                    type="button"
                    onClick={() => onUpdateSettings({ defaultLens: lensId })}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      settings.defaultLens === lensId
                        ? "bg-[#5B7355] text-[#FFFDF9]"
                        : "border border-[#E6DFD3] bg-[#F7F4EE] text-[#5F6B5D]"
                    }`}
                  >
                    {LENS_CONFIG[lensId].label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Diagnostics: Remote Config, App Check, Nano Hardware */}
      <section className="rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#5B7355]" />
            <h2 className="text-base font-bold text-[#243023]">
              Firebase Runtime Diagnostics
            </h2>
          </div>
          <button
            type="button"
            onClick={handleRefreshRc}
            disabled={refreshingRc}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-[#F7F4EE] px-3 py-1.5 text-xs font-semibold text-[#243023] hover:bg-[#EBF1E8]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshingRc ? "animate-spin" : ""}`}
            />
            Refresh Remote Config
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE]/60 p-3.5 text-xs">
            <p className="font-semibold text-[#5F6B5D]">Local Gemini Nano Status</p>
            <p className="mt-1 font-bold text-[#243023]">{nanoStatus}</p>
          </div>
          <div className="rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE]/60 p-3.5 text-xs">
            <p className="font-semibold text-[#5F6B5D]">Firebase App Check</p>
            <p className="mt-1 font-bold text-[#243023]">
              {appCheckReady
                ? "Active (Token Provider Ready)"
                : "Debug / Local Provider"}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE]/60 p-3.5 text-xs">
            <p className="font-semibold text-[#5F6B5D]">
              Remote Config · Cloud Fallback Model
            </p>
            <p className="mt-1 font-mono font-bold text-[#5B7355]">
              {remoteConfig.cloudModel}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE]/60 p-3.5 text-xs">
            <p className="font-semibold text-[#5F6B5D]">
              Remote Config · Gemini Live Voice Model
            </p>
            <p className="mt-1 font-mono font-bold text-[#C86446]">
              {remoteConfig.liveModel}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE]/60 px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-[#5F6B5D]">
            <Database className="h-4 w-4" />
            <span>Clear locally cached Field Log drafts on this browser</span>
          </div>
          <button
            type="button"
            onClick={onClearLocalCache}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F8EAE4] px-3 py-1.5 text-xs font-bold text-[#C86446] hover:bg-[#C86446] hover:text-[#FFFDF9]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Cache
          </button>
        </div>
      </section>
    </div>
  );
}
