import { useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  ai,
  auth,
  googleProvider,
  initWitAppCheck,
  readRemoteConfigState,
  refreshWitRemoteConfig,
} from "./firebase/client";
import {
  clearLocalCache,
  deleteIdentificationRecord,
  loadLocalCache,
  saveIdentificationRecord,
  subscribeFieldLog,
  updateIdentificationRecord,
} from "./services/fieldLog";
import { runCloudDeepVerify } from "./services/hybridAi";
import { normalizeImageForHybridAI } from "./utils/imageUtils";
import { Navbar } from "./components/Navbar";
import { PlaygroundView } from "./components/PlaygroundView";
import { DashboardView } from "./components/DashboardView";
import { SettingsView } from "./components/SettingsView";
import { AccountView } from "./components/AccountView";
import type {
  AppSettings,
  IdentificationRecord,
  NavTab,
  RemoteConfigState,
} from "./types";

const SETTINGS_KEY = "wit_settings_v1";

const DEFAULT_SETTINGS: AppSettings = {
  inferencePreference: "PREFER_ON_DEVICE",
  defaultLens: "quick",
  voicePersona: "Aoede",
  backchannelStyle: "natural",
  compareMode: false,
};

function loadSavedSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("playground");
  const [user, setUser] = useState<User | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [appCheckReady, setAppCheckReady] = useState<boolean>(false);
  const [settings, setSettings] = useState<AppSettings>(loadSavedSettings);
  const [remoteConfig, setRemoteConfig] = useState<RemoteConfigState>(
    readRemoteConfigState
  );
  const [records, setRecords] = useState<IdentificationRecord[]>(loadLocalCache);
  const [selectedRecord, setSelectedRecord] =
    useState<IdentificationRecord | null>(null);
  const [liveActive, setLiveActive] = useState<boolean>(false);
  const [verifyingPending, setVerifyingPending] = useState<boolean>(false);

  useEffect(() => {
    setAppCheckReady(initWitAppCheck());
    refreshWitRemoteConfig().then(setRemoteConfig).catch(() => {});

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        try {
          await signInAnonymously(auth);
        } catch (err) {
          console.warn("Anonymous auth failed:", err);
        }
        return;
      }
      setUser(nextUser);
    });

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      unsubAuth();
    };
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribeFieldLog(user.uid, (docs) => {
      setRecords(docs);
    });
    return () => unsub();
  }, [user?.uid]);

  function handleUpdateSettings(patch: Partial<AppSettings>) {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  async function handleSaveRecord(record: IdentificationRecord) {
    setRecords((prev) => {
      const without = prev.filter((r) => r.id !== record.id);
      return [record, ...without];
    });
    if (user?.uid) {
      await saveIdentificationRecord({ ...record, uid: user.uid });
    }
  }

  async function handleDeleteRecord(id: string) {
    setRecords((prev) => prev.filter((r) => r.id !== id));
    if (user?.uid) {
      await deleteIdentificationRecord(user.uid, id);
    }
  }

  async function handleVerifyPending() {
    if (!user?.uid || !isOnline) return;
    const pending = records.filter((r) => r.needsCloudVerification);
    if (pending.length === 0) return;

    setVerifyingPending(true);
    try {
      for (const item of pending) {
        const img = await normalizeImageForHybridAI(item.imageDataUrl);
        const verified = await runCloudDeepVerify(
          ai,
          img,
          item.lens,
          item.topGuess,
          remoteConfig
        );
        await updateIdentificationRecord(user.uid, item.id, {
          summary: verified.summary,
          confidence: Math.max(item.confidence, verified.confidence),
          cloudVerified: true,
          needsCloudVerification: false,
          inferenceSource: "in_cloud",
          modelUsed: remoteConfig.cloudModel,
          latencyMs: verified.latencyMs,
        });
      }
    } finally {
      setVerifyingPending(false);
    }
  }

  async function handleGoogleSignIn() {
    if (auth.currentUser && auth.currentUser.isAnonymous) {
      try {
        await linkWithPopup(auth.currentUser, googleProvider);
        return;
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code !== "auth/credential-already-in-use") {
          throw err;
        }
      }
    }
    await signInWithPopup(auth, googleProvider);
  }

  async function handleEmailSignUp(email: string, password: string) {
    if (auth.currentUser && auth.currentUser.isAnonymous) {
      const cred = EmailAuthProvider.credential(email, password);
      await linkWithCredential(auth.currentUser, cred);
      return;
    }
    await createUserWithEmailAndPassword(auth, email, password);
  }

  async function handleEmailSignIn(email: string, password: string) {
    await signInWithEmailAndPassword(auth, email, password);
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  const pendingCount = records.filter((r) => r.needsCloudVerification).length;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F7F4EE] text-[#243023]">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isOnline={isOnline}
        liveActive={liveActive}
        pendingCount={pendingCount}
      />

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 md:pb-12">
        {activeTab === "playground" && (
          <PlaygroundView
            uid={user?.uid || "guest"}
            isOnline={isOnline}
            settings={settings}
            remoteConfig={remoteConfig}
            activeRecord={selectedRecord}
            onRecordSaved={handleSaveRecord}
            onLiveStateChange={setLiveActive}
          />
        )}

        {activeTab === "dashboard" && (
          <DashboardView
            records={records}
            isOnline={isOnline}
            onOpenInPlayground={(rec) => {
              setSelectedRecord(rec);
              setActiveTab("playground");
            }}
            onVerifyPending={handleVerifyPending}
            onDeleteRecord={handleDeleteRecord}
            onStartNewSnap={() => {
              setSelectedRecord(null);
              setActiveTab("playground");
            }}
            verifyingPending={verifyingPending}
          />
        )}

        {activeTab === "settings" && (
          <SettingsView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            remoteConfig={remoteConfig}
            onRefreshRemoteConfig={async () => {
              const rc = await refreshWitRemoteConfig();
              setRemoteConfig(rc);
            }}
            appCheckReady={appCheckReady}
            onClearLocalCache={() => {
              clearLocalCache();
              setRecords([]);
            }}
          />
        )}

        {activeTab === "account" && (
          <AccountView
            user={user}
            onGoogleSignIn={handleGoogleSignIn}
            onEmailSignUp={handleEmailSignUp}
            onEmailSignIn={handleEmailSignIn}
            onSignOut={handleSignOut}
          />
        )}
      </main>
    </div>
  );
}
