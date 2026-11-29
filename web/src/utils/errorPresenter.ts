export interface FriendlyError {
  title: string;
  message: string;
  actionHint?: string;
  technicalDetail: string;
}

export function formatWitError(raw: unknown): FriendlyError {
  const detail =
    raw instanceof Error ? raw.message : typeof raw === "string" ? raw : String(raw);
  const lower = detail.toLowerCase();

  if (
    lower.includes("genai config not found") ||
    lower.includes("error-genai-config-not-found") ||
    lower.includes("not found") ||
    lower.includes("[400") ||
    lower.includes("[404")
  ) {
    return {
      title: "Firebase AI Logic Setup Needed",
      message:
        "This project's Gemini Developer API config isn't provisioned yet or is still propagating. Wait a minute and retry.",
      actionHint: "Ensure AI Logic (Gemini Developer API) is enabled in Firebase Console.",
      technicalDetail: detail,
    };
  }

  if (
    lower.includes("permission_denied") ||
    lower.includes("permission-denied") ||
    lower.includes("access denied") ||
    lower.includes("api-not-enabled") ||
    lower.includes("403")
  ) {
    return {
      title: "AI Service Access Blocked",
      message:
        "Firebase AI Logic could not authorize this request. If you just enabled the API, wait 1–2 minutes and try again.",
      actionHint: "Check Firebase AI Logic & App Check token settings.",
      technicalDetail: detail,
    };
  }

  if (
    lower.includes("response-error") ||
    lower.includes("handshake") ||
    lower.includes("session-closed") ||
    lower.includes("websocket")
  ) {
    return {
      title: "Live Voice Stream Interrupted",
      message:
        "The Gemini Live voice connection dropped or could not complete its handshake. Your visual guess cards are still saved.",
      actionHint: "Tap the microphone button to reconnect live voice.",
      technicalDetail: detail,
    };
  }

  if (
    lower.includes("notallowederror") ||
    lower.includes("permission") ||
    lower.includes("microphone") ||
    lower.includes("notfounderror")
  ) {
    return {
      title: "Camera or Microphone Access Needed",
      message:
        "WIT needs browser permission for your camera or microphone to snap photos and talk hands-free.",
      actionHint: "Allow Camera & Mic in your browser site settings, then retry.",
      technicalDetail: detail,
    };
  }

  if (
    lower.includes("network") ||
    lower.includes("fetch-error") ||
    lower.includes("failed to fetch") ||
    lower.includes("offline")
  ) {
    return {
      title: "Connection Unavailable",
      message:
        "Could not reach Cloud Gemini right now. You can switch to Private / Offline Only in Settings if your device supports Gemini Nano.",
      actionHint: "Check your internet connection and tap Retry.",
      technicalDetail: detail,
    };
  }

  return {
    title: "Something Went Wrong",
    message:
      "WIT ran into an unexpected snag processing that request. Please try snapping again or retrying voice.",
    technicalDetail: detail,
  };
}
