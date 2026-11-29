export interface NormalizedImage {
  base64: string;
  mimeType: "image/jpeg";
  dataUrl: string;
  thumbnailDataUrl: string;
  width: number;
  height: number;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawResizedJpeg(
  img: HTMLImageElement,
  maxDim: number,
  quality: number
): { dataUrl: string; width: number; height: number } {
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create 2D canvas context");

  ctx.drawImage(img, 0, 0, width, height);
  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  return { dataUrl, width, height };
}

/**
 * Normalizes any uploaded/captured image (WebP, HEIC-decoded, PNG, JPEG)
 * into inline JPEG bytes compatible with both Gemini Nano on-device and Cloud models,
 * plus a compact thumbnail data URL for offline-first Firestore persistence.
 */
export async function normalizeImageForHybridAI(
  input: File | Blob | string
): Promise<NormalizedImage> {
  let objectUrl: string | null = null;
  try {
    const src =
      typeof input === "string"
        ? input
        : (objectUrl = URL.createObjectURL(input));
    const img = await loadImageElement(src);

    const full = drawResizedJpeg(img, 1024, 0.86);
    const thumb = drawResizedJpeg(img, 420, 0.72);
    const base64 = full.dataUrl.split(",")[1] ?? "";

    return {
      base64,
      mimeType: "image/jpeg",
      dataUrl: full.dataUrl,
      thumbnailDataUrl: thumb.dataUrl,
      width: full.width,
      height: full.height,
    };
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export function captureVideoFrameAsBlob(
  video: HTMLVideoElement
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      reject(new Error("Canvas unavailable"));
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to capture camera frame"));
      },
      "image/jpeg",
      0.9
    );
  });
}
