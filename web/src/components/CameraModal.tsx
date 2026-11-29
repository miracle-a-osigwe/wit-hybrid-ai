import { useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, X } from "lucide-react";
import { captureVideoFrameAsBlob } from "../utils/imageUtils";

interface CameraModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (blob: Blob) => void;
}

export function CameraModal({ open, onClose, onCapture }: CameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [error, setError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    if (!open) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      return;
    }

    let cancelled = false;
    setError(null);

    async function startCamera() {
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not access camera. Check browser permissions or upload an image instead."
          );
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open, facingMode]);

  if (!open) return null;

  async function handleSnap() {
    if (!videoRef.current || capturing) return;
    setCapturing(true);
    try {
      const blob = await captureVideoFrameAsBlob(videoRef.current);
      onCapture(blob);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to capture frame");
    } finally {
      setCapturing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#243023]/75 p-3 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E6DFD3] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-[#5B7355]" />
            <h2 className="text-base font-bold text-[#243023]">Snap & Send</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setFacingMode((m) => (m === "environment" ? "user" : "environment"))
              }
              className="rounded-xl border border-[#E6DFD3] bg-[#F7F4EE] p-2 text-[#5F6B5D] hover:text-[#243023]"
              title="Flip camera"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E6DFD3] bg-[#F7F4EE] p-2 text-[#5F6B5D] hover:text-[#243023]"
              title="Close camera"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#243023]">
          {error ? (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[#FFFDF9]">
              {error}
            </div>
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="max-h-[56dvh] w-full object-contain"
            />
          )}
        </div>

        <div className="flex items-center justify-center gap-4 bg-[#FFFDF9] px-6 py-4">
          <button
            type="button"
            disabled={Boolean(error) || capturing}
            onClick={handleSnap}
            className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#C86446]/30 bg-[#C86446] text-[#FFFDF9] shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:opacity-50"
            aria-label="Capture photo"
          >
            <Camera className="h-7 w-7" />
          </button>
        </div>
      </div>
    </div>
  );
}
