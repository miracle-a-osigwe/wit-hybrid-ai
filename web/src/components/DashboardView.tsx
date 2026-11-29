import { useMemo, useState } from "react";
import {
  Cloud,
  Cpu,
  Mic,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { LENS_CONFIG, type IdentificationRecord, type LensId } from "../types";
import { speakOfflineText } from "../services/offlineVoice";

interface DashboardViewProps {
  records: IdentificationRecord[];
  isOnline: boolean;
  onOpenInPlayground: (record: IdentificationRecord) => void;
  onVerifyPending: () => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onStartNewSnap: () => void;
  verifyingPending: boolean;
}

export function DashboardView({
  records,
  isOnline,
  onOpenInPlayground,
  onVerifyPending,
  onDeleteRecord,
  onStartNewSnap,
  verifyingPending,
}: DashboardViewProps) {
  const [filterLens, setFilterLens] = useState<LensId | "all">("all");

  const stats = useMemo(() => {
    const total = records.length;
    const onDevice = records.filter((r) => r.inferenceSource === "on_device").length;
    const pending = records.filter((r) => r.needsCloudVerification).length;
    const avgLatency = total
      ? Math.round(records.reduce((sum, r) => sum + (r.latencyMs || 0), 0) / total)
      : 0;
    return { total, onDevice, pending, avgLatency };
  }, [records]);

  const filtered = useMemo(() => {
    if (filterLens === "all") return records;
    return records.filter((r) => r.lens === filterLens);
  }, [records, filterLens]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] p-6 shadow-sm sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF1E8] px-3 py-1 text-xs font-semibold text-[#5B7355]">
            <Sparkles className="h-3.5 w-3.5" />
            Field Log · Cross-Device Sync
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#243023]">
            Your Hybrid Discovery Dashboard
          </h1>
          <p className="mt-1 text-sm text-[#5F6B5D]">
            Every voice-first identification across Web & Android lands here—including offline Gemini Nano drafts ready for Cloud verification.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartNewSnap}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#C86446] px-5 py-3 text-sm font-bold text-[#FFFDF9] shadow-sm transition hover:bg-[#AE5236]"
        >
          <Mic className="h-4 w-4" />
          Open Voice Playground
        </button>
      </section>

      {/* Hybrid Telemetry Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#E6DFD3] bg-[#FFFDF9] p-4">
          <p className="text-xs font-semibold text-[#5F6B5D]">Total Scans</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#243023]">
            {stats.total}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E6DFD3] bg-[#FFFDF9] p-4">
          <p className="text-xs font-semibold text-[#5F6B5D]">On-Device Nano</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#5B7355]">
            {stats.onDevice}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E6DFD3] bg-[#FFFDF9] p-4">
          <p className="text-xs font-semibold text-[#5F6B5D]">Pending Cloud</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#C86446]">
            {stats.pending}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E6DFD3] bg-[#FFFDF9] p-4">
          <p className="text-xs font-semibold text-[#5F6B5D]">Avg Triage</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#243023]">
            {stats.avgLatency ? `${stats.avgLatency} ms` : "—"}
          </p>
        </div>
      </section>

      {/* Offline-to-Cloud Auto Upgrade Banner */}
      {stats.pending > 0 && (
        <section className="flex flex-col justify-between gap-3 rounded-2xl border border-[#C86446]/30 bg-[#F8EAE4] p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-[#C86446]" />
            <div>
              <p className="text-sm font-bold text-[#243023]">
                {stats.pending} offline {stats.pending === 1 ? "capture" : "captures"} ready for Cloud verification
              </p>
              <p className="text-xs text-[#5F6B5D]">
                Upgrade local Nano drafts with Cloud Gemini depth & Search Grounding now that you’re synced.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={!isOnline || verifyingPending}
            onClick={onVerifyPending}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C86446] px-4 py-2 text-xs font-bold text-[#FFFDF9] shadow-sm transition hover:bg-[#AE5236] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${verifyingPending ? "animate-spin" : ""}`} />
            {verifyingPending ? "Verifying..." : "Verify All in Cloud"}
          </button>
        </section>
      )}

      {/* Lens Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterLens("all")}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            filterLens === "all"
              ? "bg-[#5B7355] text-[#FFFDF9]"
              : "border border-[#E6DFD3] bg-[#FFFDF9] text-[#5F6B5D] hover:text-[#243023]"
          }`}
        >
          All Lenses ({records.length})
        </button>
        {(Object.keys(LENS_CONFIG) as LensId[]).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilterLens(id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filterLens === id
                ? "bg-[#5B7355] text-[#FFFDF9]"
                : "border border-[#E6DFD3] bg-[#FFFDF9] text-[#5F6B5D] hover:text-[#243023]"
            }`}
          >
            {LENS_CONFIG[id].label}
          </button>
        ))}
      </div>

      {/* Discovery Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#E6DFD3] bg-[#FFFDF9] p-10 text-center">
          <p className="text-base font-bold text-[#243023]">No field discoveries yet</p>
          <p className="mt-1 text-sm text-[#5F6B5D]">
            Jump into the Voice Playground to snap or upload your first mystery item and talk through it hands-free.
          </p>
          <button
            type="button"
            onClick={onStartNewSnap}
            className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[#5B7355] px-5 py-2.5 text-sm font-bold text-[#FFFDF9] hover:bg-[#465B41]"
          >
            <Mic className="h-4 w-4" />
            Launch Playground
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="flex flex-col overflow-hidden rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] shadow-sm transition hover:shadow-md"
            >
              <div className="relative aspect-[16/10] w-full bg-[#F7F4EE]">
                <img
                  src={item.imageDataUrl}
                  alt={item.topGuess}
                  className="h-full w-full object-cover"
                />
                <div className="absolute left-3 top-3 flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm ${
                      item.inferenceSource === "on_device"
                        ? "bg-[#5B7355] text-[#FFFDF9]"
                        : "bg-[#C86446] text-[#FFFDF9]"
                    }`}
                  >
                    {item.inferenceSource === "on_device" ? (
                      <>
                        <Cpu className="h-3 w-3" /> On-Device
                      </>
                    ) : (
                      <>
                        <Cloud className="h-3 w-3" /> Cloud
                      </>
                    )}
                  </span>
                  {item.needsCloudVerification && (
                    <span className="rounded-full bg-[#FFFDF9]/95 px-2.5 py-1 text-[11px] font-bold text-[#C86446]">
                      Pending Cloud
                    </span>
                  )}
                </div>
                <span className="absolute right-3 top-3 rounded-full bg-[#243023]/80 px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#FFFDF9]">
                  {item.confidence}% match
                </span>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#5F6B5D]">
                  <span>{LENS_CONFIG[item.lens]?.label ?? "Quick ID"}</span>
                  <span className="tabular-nums">{item.latencyMs} ms</span>
                </div>
                <h3 className="mt-1 text-base font-extrabold text-[#243023]">
                  {item.topGuess}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#5F6B5D]">
                  {item.summary}
                </p>

                {item.cautionNote && (
                  <div className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-[#F8EAE4] px-2.5 py-1.5 text-[11px] font-medium text-[#C86446]">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="line-clamp-2">{item.cautionNote}</span>
                  </div>
                )}

                <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                  <button
                    type="button"
                    onClick={() => onOpenInPlayground(item)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EBF1E8] px-3 py-2 text-xs font-bold text-[#5B7355] hover:bg-[#5B7355] hover:text-[#FFFDF9]"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Discuss in Voice
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      speakOfflineText(
                        `${item.topGuess}. ${item.summary}${
                          item.cautionNote ? ` Caution: ${item.cautionNote}` : ""
                        }`
                      )
                    }
                    className="rounded-xl border border-[#E6DFD3] p-2 text-[#5F6B5D] hover:bg-[#F7F4EE] hover:text-[#243023]"
                    title="Read aloud"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(item.id)}
                    className="rounded-xl border border-[#E6DFD3] p-2 text-[#5F6B5D] hover:bg-[#F8EAE4] hover:text-[#C86446]"
                    title="Delete discovery"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
