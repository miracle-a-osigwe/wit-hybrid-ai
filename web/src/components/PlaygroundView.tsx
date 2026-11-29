import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Cloud,
  Cpu,
  ExternalLink,
  ImagePlus,
  Mic,
  MicOff,
  Radio,
  ShieldAlert,
  Sparkles,
  Volume2,
  Wrench,
  Leaf,
  Tag,
  Compass,
} from "lucide-react";
import {
  LENS_CONFIG,
  type AppSettings,
  type IdentificationRecord,
  type LensId,
  type RemoteConfigState,
} from "../types";
import { ai } from "../firebase/client";
import { normalizeImageForHybridAI, type NormalizedImage } from "../utils/imageUtils";
import {
  getTimeOfDayGreeting,
  runCloudDeepVerify,
  runHybridVisualTriage,
  startWitLiveVoiceSession,
  type LiveVoiceController,
  type VisualTriageResult,
} from "../services/hybridAi";
import {
  isOfflineSpeechRecognitionSupported,
  listenOnceOffline,
  speakOfflineText,
  stopOfflineSpeech,
} from "../services/offlineVoice";
import { formatWitError, type FriendlyError } from "../utils/errorPresenter";
import { CameraModal } from "./CameraModal";
import { ErrorBanner } from "./ErrorBanner";

interface PlaygroundViewProps {
  uid: string;
  isOnline: boolean;
  settings: AppSettings;
  remoteConfig: RemoteConfigState;
  activeRecord: IdentificationRecord | null;
  onRecordSaved: (record: IdentificationRecord) => Promise<void>;
  onLiveStateChange: (active: boolean) => void;
}

const LENS_ICONS: Record<LensId, typeof Compass> = {
  quick: Compass,
  fixit: Wrench,
  nature: Leaf,
  label: Tag,
};

export function PlaygroundView({
  uid,
  isOnline,
  settings,
  remoteConfig,
  activeRecord,
  onRecordSaved,
  onLiveStateChange,
}: PlaygroundViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const followUpInputRef = useRef<HTMLInputElement | null>(null);
  const liveControllerRef = useRef<LiveVoiceController | null>(null);
  const scanTokenRef = useRef(0);
  const liveUpdatedScanTokenRef = useRef(0);

  const [lens, setLens] = useState<LensId>(settings.defaultLens);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<"primary" | "followup">("primary");

  const [currentImage, setCurrentImage] = useState<NormalizedImage | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    activeRecord?.imageDataUrl ?? null
  );
  const [recordId, setRecordId] = useState<string>(
    activeRecord?.id ?? crypto.randomUUID()
  );
  const recordCreatedAtRef = useRef<number>(
    activeRecord?.createdAt ?? Date.now()
  );

  const [triage, setTriage] = useState<VisualTriageResult | null>(
    activeRecord
      ? {
          topGuess: activeRecord.topGuess,
          category: activeRecord.category,
          confidence: activeRecord.confidence,
          summary: activeRecord.summary,
          cautionNote: activeRecord.cautionNote,
          hypotheses: activeRecord.hypotheses,
          clarifyingQuestion: activeRecord.clarifyingQuestion,
          inferenceSource: activeRecord.inferenceSource,
          modelUsed: activeRecord.modelUsed,
          latencyMs: activeRecord.latencyMs,
        }
      : null
  );

  const [compareCloudResult, setCompareCloudResult] = useState<{
    topGuess: string;
    latencyMs: number;
    summary: string;
  } | null>(null);

  const [groundingSources, setGroundingSources] = useState<
    { title: string; uri: string }[]
  >([]);

  const [scanning, setScanning] = useState(false);
  const [verifyingCloud, setVerifyingCloud] = useState(false);
  const [liveVoiceActive, setLiveVoiceActive] = useState(false);
  const [offlineListening, setOfflineListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string>(
    "Snap or upload a photo to start talking"
  );
  const [friendlyError, setFriendlyError] = useState<FriendlyError | null>(null);

  // Sync when user opens a record from Dashboard
  useEffect(() => {
    if (!activeRecord) return;
    setRecordId(activeRecord.id);
    recordCreatedAtRef.current = activeRecord.createdAt;
    setLens(activeRecord.lens);
    setPreviewUrl(activeRecord.imageDataUrl);
    setCurrentImage(null);
    setGroundingSources([]);
    setCompareCloudResult(null);
    setTriage({
      topGuess: activeRecord.topGuess,
      category: activeRecord.category,
      confidence: activeRecord.confidence,
      summary: activeRecord.summary,
      cautionNote: activeRecord.cautionNote,
      hypotheses: activeRecord.hypotheses,
      clarifyingQuestion: activeRecord.clarifyingQuestion,
      inferenceSource: activeRecord.inferenceSource,
      modelUsed: activeRecord.modelUsed,
      latencyMs: activeRecord.latencyMs,
    });
  }, [activeRecord]);

  useEffect(() => {
    return () => {
      liveControllerRef.current?.stop();
      stopOfflineSpeech();
    };
  }, []);

  async function persistRecord(
    nextTriage: VisualTriageResult,
    thumbnailUrl: string,
    id: string,
    createdAt: number
  ) {
    const now = Date.now();
    await onRecordSaved({
      id,
      uid,
      lens,
      imageDataUrl: thumbnailUrl,
      topGuess: nextTriage.topGuess,
      category: nextTriage.category,
      confidence: nextTriage.confidence,
      summary: nextTriage.summary,
      cautionNote: nextTriage.cautionNote,
      hypotheses: nextTriage.hypotheses,
      clarifyingQuestion: nextTriage.clarifyingQuestion,
      inferenceSource: nextTriage.inferenceSource,
      modelUsed: nextTriage.modelUsed,
      latencyMs: nextTriage.latencyMs,
      cloudVerified: nextTriage.inferenceSource === "in_cloud",
      needsCloudVerification: nextTriage.inferenceSource === "on_device",
      voiceTranscript: [],
      createdAt,
      updatedAt: now,
    });
  }

  async function startLiveVoiceWithImage(
    img: NormalizedImage,
    initialTriage: VisualTriageResult | null,
    id: string,
    token = scanTokenRef.current
  ) {
    const useOfflineVoice =
      !isOnline || settings.inferencePreference === "ONLY_ON_DEVICE";

    if (useOfflineVoice) {
      setVoiceStatus("Offline Voice Mode (On-Device TTS)");
      if (initialTriage) {
        speakOfflineText(
          `${initialTriage.topGuess}, ${initialTriage.confidence} percent confidence. ${initialTriage.summary} ${initialTriage.clarifyingQuestion}`
        );
      } else {
        speakOfflineText(
          `Hi! ${getTimeOfDayGreeting()} — I've got your photo. While I take a close look, where did you spot this?`
        );
      }
      return;
    }

    try {
      await liveControllerRef.current?.stop();
      const controller = await startWitLiveVoiceSession({
        ai,
        image: img,
        lens,
        voicePersona: settings.voicePersona,
        backchannelStyle: settings.backchannelStyle,
        remoteConfig,
        initialTriage,
        onCardUpdate: (patch) => {
          liveUpdatedScanTokenRef.current = token;
          if (scanTokenRef.current === token) {
            setScanning(false);
          }
          setTriage((prev) => {
            const base: VisualTriageResult = prev ?? {
              topGuess: "Inspecting Item",
              category: "Field Observation",
              confidence: 65,
              summary: "",
              cautionNote: "",
              hypotheses: [],
              clarifyingQuestion: "",
              inferenceSource: "in_cloud",
              modelUsed: remoteConfig.liveModel,
              latencyMs: 0,
            };
            const merged: VisualTriageResult = {
              ...base,
              ...patch,
              hypotheses: patch.hypotheses ?? base.hypotheses,
            };
            persistRecord(merged, img.thumbnailDataUrl, id, recordCreatedAtRef.current).catch(() => {});
            return merged;
          });
        },
        onStatusChange: (status) => setVoiceStatus(status),
      });
      liveControllerRef.current = controller;
      setLiveVoiceActive(true);
      onLiveStateChange(true);
    } catch (err) {
      setFriendlyError(formatWitError(err));
      setVoiceStatus("Voice standby — tap mic to retry or listen offline");
      if (initialTriage) {
        speakOfflineText(
          `${initialTriage.topGuess}. ${initialTriage.summary} ${initialTriage.clarifyingQuestion}`
        );
      }
    }
  }

  async function handlePrimaryImage(input: File | Blob) {
    const token = ++scanTokenRef.current;
    setFriendlyError(null);
    setScanning(true);
    setTriage(null);
    setGroundingSources([]);
    setCompareCloudResult(null);
    setVoiceStatus(`Hi! ${getTimeOfDayGreeting()} — tuning in voice & inspecting photo...`);

    const newId = crypto.randomUUID();
    const createdAt = Date.now();
    setRecordId(newId);
    recordCreatedAtRef.current = createdAt;

    let normalized: NormalizedImage | null = null;
    try {
      normalized = await normalizeImageForHybridAI(input);
      if (scanTokenRef.current !== token) return;
      setCurrentImage(normalized);
      setPreviewUrl(normalized.dataUrl);

      // Start voice immediately upon upload/snap so the user is greeted & engaged right away,
      // while Stage 1 Hybrid Visual Triage runs concurrently in parallel.
      const voicePromise = startLiveVoiceWithImage(normalized, null, newId, token);

      // Stage 1: Hybrid Visual Triage (with 15s timeout + auto Cloud fallback if on-device stalls)
      let result: VisualTriageResult | null = null;
      try {
        result = await runHybridVisualTriage(
          ai,
          normalized,
          lens,
          settings.inferencePreference,
          remoteConfig
        );
      } catch (triageErr) {
        if (scanTokenRef.current !== token) return;
        // Wait briefly to see if Live Voice connected and is handling the conversation
        await voicePromise;
        if (liveControllerRef.current || liveUpdatedScanTokenRef.current === token) {
          console.warn("Stage 1 triage skipped/timed out while Live voice active:", triageErr);
          return;
        }
        throw triageErr;
      }

      if (scanTokenRef.current !== token) return;

      // Preserve any richer Live voice update that already landed while keeping Stage 1 metadata
      if (liveUpdatedScanTokenRef.current !== token) {
        setTriage(result);
      }
      setScanning(false);

      // Persist asynchronously so Firestore never blocks the UI or voice
      persistRecord(result, normalized.thumbnailDataUrl, newId, createdAt).catch(
        (err) => console.warn("Field Log save warning:", err)
      );

      // Optional Nano vs. Cloud Compare Mode
      if (
        settings.compareMode &&
        isOnline &&
        settings.inferencePreference === "PREFER_ON_DEVICE" &&
        result.inferenceSource === "on_device"
      ) {
        runCloudDeepVerify(
          ai,
          normalized,
          lens,
          result.topGuess,
          remoteConfig
        )
          .then((cloudRes) => {
            setCompareCloudResult({
              topGuess: cloudRes.topGuess,
              latencyMs: cloudRes.latencyMs,
              summary: cloudRes.summary,
            });
          })
          .catch(() => {});
      }

      await voicePromise;

      // Feed Stage 1 results into the active live voice session or announce offline
      if (liveControllerRef.current) {
        liveControllerRef.current
          .sendSpokenCue(
            `Quick visual triage finished: top guess is "${result.topGuess}" (${result.confidence}% confidence). Summary: ${result.summary}. Weave this naturally into your next spoken response and ask: "${result.clarifyingQuestion}".`
          )
          .catch(() => {});
      } else if (!isOnline || settings.inferencePreference === "ONLY_ON_DEVICE") {
        speakOfflineText(
          `Here is what I found: ${result.topGuess}, ${result.confidence} percent confidence. ${result.summary} ${result.clarifyingQuestion}`
        );
      }
    } catch (err) {
      if (scanTokenRef.current === token) {
        setFriendlyError(formatWitError(err));
        setVoiceStatus("Ready to try another snap or upload");
      }
    } finally {
      if (scanTokenRef.current === token) {
        setScanning(false);
      }
    }
  }

  async function handleFollowUpAngle(input: File | Blob) {
    setFriendlyError(null);
    try {
      const normalized = await normalizeImageForHybridAI(input);
      setCurrentImage(normalized);
      setPreviewUrl(normalized.dataUrl);

      if (liveVoiceActive && liveControllerRef.current) {
        await liveControllerRef.current.sendFollowUpImage(normalized);
      } else {
        setScanning(true);
        const result = await runHybridVisualTriage(
          ai,
          normalized,
          lens,
          settings.inferencePreference,
          remoteConfig,
          triage ? `Refining previous guess: ${triage.topGuess}` : undefined
        );
        setTriage(result);
        setScanning(false);
        persistRecord(result, normalized.thumbnailDataUrl, recordId, recordCreatedAtRef.current).catch(
          (err) => console.warn("Field Log save warning:", err)
        );
        speakOfflineText(
          `Updated guess: ${result.topGuess}, ${result.confidence} percent confidence. ${result.summary}`
        );
      }
    } catch (err) {
      setFriendlyError(formatWitError(err));
    } finally {
      setScanning(false);
    }
  }

  async function handleToggleLiveVoice() {
    if (liveVoiceActive) {
      await liveControllerRef.current?.stop();
      liveControllerRef.current = null;
      setLiveVoiceActive(false);
      onLiveStateChange(false);
      setVoiceStatus("Live voice paused — tap mic to resume");
      return;
    }

    let img = currentImage;
    if (!img && previewUrl) {
      img = await normalizeImageForHybridAI(previewUrl);
      setCurrentImage(img);
    }
    if (!img) {
      setFriendlyError({
        title: "Photo Needed First",
        message: "Snap or upload an image first so WIT can see what you're talking about.",
        technicalDetail: "No active image in Playground.",
      });
      return;
    }
    setFriendlyError(null);
    await startLiveVoiceWithImage(img, triage, recordId);
  }

  function handleOfflineVoiceReply() {
    if (!isOfflineSpeechRecognitionSupported()) {
      setFriendlyError({
        title: "Offline Speech Unavailable",
        message: "Local browser speech recognition is not supported on this device.",
        technicalDetail: "SpeechRecognition API missing.",
      });
      return;
    }
    if (offlineListening) return;
    setOfflineListening(true);
    setVoiceStatus("Listening offline...");
    listenOnceOffline(
      async (spokenText) => {
        setVoiceStatus(`Heard: "${spokenText}"`);
        let img = currentImage;
        if (!img && previewUrl) {
          img = await normalizeImageForHybridAI(previewUrl);
        }
        if (!img) return;
        setScanning(true);
        try {
          const updated = await runHybridVisualTriage(
            ai,
            img,
            lens,
            settings.inferencePreference,
            remoteConfig,
            spokenText
          );
          setTriage(updated);
          setScanning(false);
          persistRecord(updated, img.thumbnailDataUrl, recordId, recordCreatedAtRef.current).catch(
            (err) => console.warn("Field Log save warning:", err)
          );
          speakOfflineText(
            `${updated.topGuess}, ${updated.confidence} percent confidence. ${updated.summary}`
          );
        } finally {
          setScanning(false);
        }
      },
      (err) => setFriendlyError(formatWitError(err)),
      () => setOfflineListening(false)
    );
  }

  async function handleCloudVerify() {
    if (!isOnline) {
      setFriendlyError(formatWitError("offline"));
      return;
    }
    let img = currentImage;
    if (!img && previewUrl) {
      img = await normalizeImageForHybridAI(previewUrl);
      setCurrentImage(img);
    }
    if (!img || !triage) return;

    setVerifyingCloud(true);
    setFriendlyError(null);
    try {
      const verified = await runCloudDeepVerify(
        ai,
        img,
        lens,
        triage.topGuess,
        remoteConfig
      );
      setGroundingSources(verified.groundingSources);
      const nextTriage: VisualTriageResult = {
        ...triage,
        summary: verified.summary,
        confidence: Math.max(triage.confidence, verified.confidence),
        inferenceSource: "in_cloud",
        modelUsed: remoteConfig.cloudModel,
        latencyMs: verified.latencyMs,
      };
      setTriage(nextTriage);
      await persistRecord(nextTriage, img.thumbnailDataUrl, recordId, recordCreatedAtRef.current);

      if (liveVoiceActive && liveControllerRef.current) {
        await liveControllerRef.current.sendSpokenCue(
          `Cloud Search Grounding confirmed: ${verified.summary}. Summarize this briefly in voice.`
        );
      } else {
        speakOfflineText(verified.summary);
      }
    } catch (err) {
      setFriendlyError(formatWitError(err));
    } finally {
      setVerifyingCloud(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Lens Selector Strip */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(LENS_CONFIG) as LensId[]).map((id) => {
            const Icon = LENS_ICONS[id];
            const active = lens === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setLens(id)}
                className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-[#5B7355] text-[#FFFDF9] shadow-sm"
                    : "border border-[#E6DFD3] bg-[#F7F4EE] text-[#5F6B5D] hover:text-[#243023]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {LENS_CONFIG[id].label}
              </button>
            );
          })}
        </div>
        <span className="text-xs font-medium text-[#5F6B5D]">
          {LENS_CONFIG[lens].tagline}
        </span>
      </section>

      {/* Friendly Error Banner (visible above the fold on mobile & desktop) */}
      <ErrorBanner
        error={friendlyError}
        onDismiss={() => setFriendlyError(null)}
        onRetry={currentImage ? () => handleToggleLiveVoice() : undefined}
        retryLabel="Retry Voice"
      />

      {/* Main Split Studio */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Visual Capture & Gemini Live Voice Orb */}
        <section className="min-w-0 space-y-4 lg:col-span-5">
          <div className="overflow-hidden rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] shadow-sm">
            <div className="relative flex h-56 max-h-[34dvh] w-full items-center justify-center overflow-hidden bg-[#F7F4EE] sm:h-72 sm:max-h-[400px]">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Captured item"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EBF1E8] text-[#5B7355]">
                    <Camera className="h-7 w-7" />
                  </div>
                  <p className="mt-3 text-sm font-bold text-[#243023]">
                    Snap or upload anything
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-[#5F6B5D]">
                    Strictly voice-first—no typing needed. Show WIT an object and talk through it naturally.
                  </p>
                </div>
              )}

              {scanning &&
                (liveVoiceActive ? (
                  <div className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-2 rounded-full bg-[#243023]/80 px-3 py-1.5 text-[11px] font-bold text-[#FFFDF9] backdrop-blur-xs">
                    <Sparkles className="h-3.5 w-3.5 animate-spin" />
                    Running Hybrid Visual Triage...
                  </div>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#243023]/55 text-[#FFFDF9] backdrop-blur-xs">
                    <Sparkles className="h-7 w-7 animate-spin" />
                    <p className="mt-2 text-xs font-bold tracking-wide">
                      Running Hybrid Visual Triage...
                    </p>
                  </div>
                ))}
            </div>

            {/* Capture Action Buttons */}
            <div className="grid grid-cols-2 gap-3 p-4">
              <button
                type="button"
                onClick={() => {
                  setCameraMode("primary");
                  setCameraOpen(true);
                }}
                className="flex items-center justify-center gap-2 rounded-2xl bg-[#C86446] px-4 py-3 text-sm font-bold text-[#FFFDF9] shadow-sm transition hover:bg-[#AE5236]"
              >
                <Camera className="h-4 w-4" />
                Snap & Send
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE] px-4 py-3 text-sm font-bold text-[#243023] transition hover:bg-[#EBF1E8]"
              >
                <ImagePlus className="h-4 w-4 text-[#5B7355]" />
                Upload Image
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handlePrimaryImage(file);
                  e.target.value = "";
                }}
              />
              <input
                ref={followUpInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFollowUpAngle(file);
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          {/* Gemini Live Voice Engine Card (Zero Typing) */}
          <div className="rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#C86446]">
                  <Radio className="h-3.5 w-3.5" />
                  Gemini Live Voice Engine
                </div>
                <p className="mt-1 text-sm font-bold text-[#243023]">
                  {voiceStatus}
                </p>
                <p className="mt-0.5 text-xs text-[#5F6B5D]">
                  Persona: <span className="font-semibold">{settings.voicePersona}</span> · Listening:{" "}
                  <span className="font-semibold capitalize">{settings.backchannelStyle}</span>
                </p>
              </div>

              <div className="relative flex items-center justify-center">
                {liveVoiceActive && (
                  <span className="voice-ring absolute h-16 w-16 rounded-full bg-[#C86446]/30" />
                )}
                {isOnline && settings.inferencePreference !== "ONLY_ON_DEVICE" ? (
                  <button
                    type="button"
                    onClick={handleToggleLiveVoice}
                    className={`relative flex h-14 w-14 items-center justify-center rounded-full shadow-md transition ${
                      liveVoiceActive
                        ? "bg-[#C86446] text-[#FFFDF9]"
                        : "bg-[#5B7355] text-[#FFFDF9] hover:bg-[#465B41]"
                    }`}
                    aria-label={
                      liveVoiceActive ? "Stop live voice" : "Start live voice"
                    }
                  >
                    {liveVoiceActive ? (
                      <MicOff className="h-6 w-6" />
                    ) : (
                      <Mic className="h-6 w-6" />
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOfflineVoiceReply}
                    className={`relative flex h-14 w-14 items-center justify-center rounded-full shadow-md transition ${
                      offlineListening
                        ? "bg-[#C86446] text-[#FFFDF9]"
                        : "bg-[#5B7355] text-[#FFFDF9]"
                    }`}
                    aria-label="Speak offline clue"
                  >
                    <Mic className="h-6 w-6" />
                  </button>
                )}
              </div>
            </div>

            {previewUrl && (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E6DFD3] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setCameraMode("followup");
                    setCameraOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#EBF1E8] px-3 py-2 text-xs font-bold text-[#5B7355] hover:bg-[#5B7355] hover:text-[#FFFDF9]"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Show Closer Angle
                </button>
                <button
                  type="button"
                  onClick={() => followUpInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-[#F7F4EE] px-3 py-2 text-xs font-bold text-[#243023] hover:bg-[#EBF1E8]"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  Upload 2nd Angle
                </button>
              </div>
            )}
          </div>

        </section>

        {/* Right: Top-3 Ranked Hypotheses & Hybrid Telemetry */}
        <section className="min-w-0 space-y-4 lg:col-span-7">
          {!triage ? (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-3xl border border-dashed border-[#E6DFD3] bg-[#FFFDF9] p-8 text-center">
              <span className="rounded-full bg-[#EBF1E8] px-3 py-1 text-xs font-bold text-[#5B7355]">
                Hybrid Deduction Studio
              </span>
              <h2 className="mt-3 text-xl font-extrabold text-[#243023]">
                Waiting for your first snap
              </h2>
              <p className="mt-2 max-w-md text-sm text-[#5F6B5D]">
                1. Snap or upload an object · 2. WIT runs instant on-device/cloud triage for Top-3 guesses · 3. Talk live with natural back-and-forth until WIT locks onto the exact match.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Top Identification Card */}
              <div className="rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                        triage.inferenceSource === "on_device"
                          ? "bg-[#5B7355] text-[#FFFDF9]"
                          : "bg-[#C86446] text-[#FFFDF9]"
                      }`}
                    >
                      {triage.inferenceSource === "on_device" ? (
                        <>
                          <Cpu className="h-3.5 w-3.5" /> On-Device (Gemini Nano)
                        </>
                      ) : (
                        <>
                          <Cloud className="h-3.5 w-3.5" /> Cloud ({triage.modelUsed})
                        </>
                      )}
                    </span>
                    <span className="rounded-full bg-[#F7F4EE] px-3 py-1 text-xs font-bold tabular-nums text-[#5F6B5D]">
                      {triage.latencyMs} ms
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      speakOfflineText(
                        `${triage.topGuess}. ${triage.summary}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-[#F7F4EE] px-3 py-1.5 text-xs font-bold text-[#243023] hover:bg-[#EBF1E8]"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#5B7355]" />
                    Replay Audio
                  </button>
                </div>

                <div className="mt-4 flex items-baseline justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#5F6B5D]">
                      {triage.category}
                    </p>
                    <h2 className="mt-0.5 text-2xl font-extrabold text-[#243023]">
                      {triage.topGuess}
                    </h2>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-extrabold tabular-nums text-[#5B7355]">
                      {triage.confidence}%
                    </span>
                    <p className="text-[11px] font-semibold text-[#5F6B5D]">
                      confidence
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#243023]">
                  {triage.summary}
                </p>

                {triage.cautionNote && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#C86446]/30 bg-[#F8EAE4] p-3.5 text-xs font-semibold text-[#C86446]">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{triage.cautionNote}</span>
                  </div>
                )}

                {triage.clarifyingQuestion && (
                  <div className="mt-4 rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE] p-3.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B7355]">
                      Ask & Answer by Voice
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[#243023]">
                      “{triage.clarifyingQuestion}”
                    </p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={!isOnline || verifyingCloud}
                    onClick={handleCloudVerify}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#5B7355] px-4 py-2.5 text-xs font-bold text-[#FFFDF9] shadow-sm transition hover:bg-[#465B41] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {verifyingCloud
                      ? "Verifying with Google Search..."
                      : "Lock & Verify in Cloud (Search Grounding)"}
                  </button>
                </div>

                {groundingSources.length > 0 && (
                  <div className="mt-4 border-t border-[#E6DFD3] pt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F6B5D]">
                      Search Grounding Sources
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {groundingSources.map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl border border-[#E6DFD3] bg-[#F7F4EE] px-2.5 py-1 text-xs font-semibold text-[#5B7355] hover:underline"
                        >
                          {src.title}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Top-3 Ranked Hypotheses */}
              <div className="rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] p-5 shadow-sm">
                <h3 className="text-sm font-extrabold text-[#243023]">
                  Top Ranked Hypotheses
                </h3>
                <p className="text-xs text-[#5F6B5D]">
                  Updates live as you talk through clues or snap another angle.
                </p>

                <div className="mt-3 space-y-3">
                  {triage.hypotheses.map((hyp, idx) => (
                    <div
                      key={`${hyp.name}-${idx}`}
                      className="rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE]/60 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#243023]">
                          #{idx + 1} · {hyp.name}
                        </span>
                        <span className="text-xs font-extrabold tabular-nums text-[#5B7355]">
                          {hyp.confidence}%
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E6DFD3]">
                        <div
                          className={`h-full rounded-full transition-all ${
                            idx === 0 ? "bg-[#5B7355]" : "bg-[#C86446]/70"
                          }`}
                          style={{ width: `${hyp.confidence}%` }}
                        />
                      </div>
                      {(hyp.traits || hyp.distinguisher) && (
                        <p className="mt-2 text-xs text-[#5F6B5D]">
                          {hyp.traits}
                          {hyp.distinguisher ? ` · Key cue: ${hyp.distinguisher}` : ""}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Optional Side-by-Side Nano vs. Cloud Benchmark */}
              {compareCloudResult && (
                <div className="rounded-3xl border border-[#5B7355]/30 bg-[#EBF1E8]/60 p-5">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#5B7355]">
                    Hybrid Compare · Cloud Shadow Benchmark
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#243023]">
                    {compareCloudResult.topGuess} ({compareCloudResult.latencyMs} ms)
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5F6B5D]">
                    {compareCloudResult.summary}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <CameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(blob) => {
          if (cameraMode === "followup") {
            handleFollowUpAngle(blob);
          } else {
            handlePrimaryImage(blob);
          }
        }}
      />
    </div>
  );
}
