import { initializeApp } from "firebase/app";
import { getAI, GoogleAIBackend } from "firebase/ai";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from "firebase/app-check";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";
import {
  fetchAndActivate,
  getBoolean,
  getNumber,
  getRemoteConfig,
  getString,
} from "firebase/remote-config";
import type { RemoteConfigState } from "../types";

export const firebaseConfig = {
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
};

if (!firebaseConfig.apiKey || !firebaseConfig.projectId || !firebaseConfig.appId) {
  throw new Error(
    "Missing Firebase Web credentials. Copy web/.env.example to web/.env.local and fill in your Firebase project settings."
  );
}

export const app = initializeApp(firebaseConfig);

// App Check setup (supports debug token on localhost / hackathon testing + reCAPTCHA Enterprise key when configured)
let appCheckInstance: AppCheck | null = null;
export function initWitAppCheck(): boolean {
  if (appCheckInstance) return true;
  try {
    const debugEnv = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN as
      | string
      | undefined;
    if (
      debugEnv ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1"
    ) {
      (
        self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string }
      ).FIREBASE_APPCHECK_DEBUG_TOKEN = debugEnv || true;
    }

    const siteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY as
      | string
      | undefined;
    if (siteKey) {
      appCheckInstance = initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
      return true;
    }
    return Boolean(debugEnv);
  } catch (err) {
    console.warn("App Check initialization skipped:", err);
    return false;
  }
}

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Offline-persistent Firestore for Field Log sync (even in Airplane Mode)
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});

// Firebase AI Logic service (Gemini Developer API + On-Device Hybrid support)
export const ai = getAI(app, { backend: new GoogleAIBackend() });

// Firebase Remote Config defaults
export const remoteConfig = getRemoteConfig(app);
remoteConfig.settings.minimumFetchIntervalMillis = 60_000;
remoteConfig.defaultConfig = {
  wit_cloud_model: "gemini-3.8-flash",
  wit_live_model: "gemini-3.1-flash-live-preview",
  wit_enable_search_grounding: true,
  wit_confidence_threshold: 75,
};

export function readRemoteConfigState(): RemoteConfigState {
  return {
    cloudModel: getString(remoteConfig, "wit_cloud_model") || "gemini-3.8-flash",
    liveModel:
      getString(remoteConfig, "wit_live_model") ||
      "gemini-3.1-flash-live-preview",
    enableSearchGrounding: getBoolean(
      remoteConfig,
      "wit_enable_search_grounding"
    ),
    confidenceThreshold:
      getNumber(remoteConfig, "wit_confidence_threshold") || 75,
    lastFetchedAt: Date.now(),
  };
}

export async function refreshWitRemoteConfig(): Promise<RemoteConfigState> {
  try {
    await fetchAndActivate(remoteConfig);
  } catch (err) {
    console.warn("Remote Config fetch skipped (using defaults):", err);
  }
  return readRemoteConfigState();
}
