import { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, RotateCcw, X } from "lucide-react";
import type { FriendlyError } from "../utils/errorPresenter";

interface ErrorBannerProps {
  error: FriendlyError | null;
  onDismiss: () => void;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorBanner({
  error,
  onDismiss,
  onRetry,
  retryLabel = "Retry",
}: ErrorBannerProps) {
  const [showDetails, setShowDetails] = useState(false);

  if (!error) return null;

  return (
    <div
      role="alert"
      className="rounded-3xl border border-[#C86446]/40 bg-[#F8EAE4] p-4 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#C86446] text-[#FFFDF9]">
          <AlertTriangle className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#243023]">
              {error.title}
            </h3>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss error"
              className="rounded-xl p-1 text-[#5F6B5D] hover:bg-[#FFFDF9]/60 hover:text-[#243023]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#243023]/90">
            {error.message}
          </p>
          {error.actionHint && (
            <p className="mt-1 text-[11px] font-semibold text-[#AE5236]">
              Tip: {error.actionHint}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C86446] px-3 py-1.5 text-xs font-bold text-[#FFFDF9] hover:bg-[#AE5236]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {retryLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowDetails((s) => !s)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#C86446]/30 bg-[#FFFDF9]/70 px-2.5 py-1.5 text-[11px] font-semibold text-[#5F6B5D] hover:text-[#243023]"
            >
              {showDetails ? (
                <>
                  Hide details <ChevronUp className="h-3 w-3" />
                </>
              ) : (
                <>
                  Technical details <ChevronDown className="h-3 w-3" />
                </>
              )}
            </button>
          </div>

          {showDetails && (
            <pre className="mt-2.5 max-h-28 overflow-auto rounded-xl bg-[#243023] p-2.5 text-[11px] leading-snug text-[#FFFDF9] whitespace-pre-wrap break-all">
              {error.technicalDetail}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
