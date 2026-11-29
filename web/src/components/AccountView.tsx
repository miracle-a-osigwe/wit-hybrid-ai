import { useState } from "react";
import type { User } from "firebase/auth";
import { CheckCircle2, LogIn, LogOut, Shield, Smartphone, UserPlus } from "lucide-react";

interface AccountViewProps {
  user: User | null;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignUp: (email: string, password: string) => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function AccountView({
  user,
  onGoogleSignIn,
  onEmailSignUp,
  onEmailSignIn,
  onSignOut,
}: AccountViewProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isGuest = !user || user.isAnonymous;

  async function handleGoogle() {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await onGoogleSignIn();
      setNotice("Signed in and synced with your Field Log.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google Sign-In failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === "signup") {
        await onEmailSignUp(email.trim(), password);
        setNotice("Account linked! Your existing guest scans are preserved.");
      } else {
        await onEmailSignIn(email.trim(), password);
        setNotice("Welcome back! Field Log synced.");
      }
      setEmail("");
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                isGuest
                  ? "bg-[#F8EAE4] text-[#C86446]"
                  : "bg-[#EBF1E8] text-[#5B7355]"
              }`}
            >
              {isGuest ? (
                <>
                  <Shield className="h-3.5 w-3.5" /> Guest Session (Temporary)
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Synced Account
                </>
              )}
            </span>
            <h1 className="mt-2 text-2xl font-extrabold text-[#243023]">
              {isGuest
                ? "Save & Sync Your Discoveries"
                : user?.displayName || user?.email || "Signed-In Explorer"}
            </h1>
            <p className="mt-1 text-sm text-[#5F6B5D]">
              {isGuest
                ? "You can explore the Voice Playground right away as a guest. Sign up or link your Google account to keep your Field Log across Web and your Android device."
                : "Your discoveries automatically sync in real time between Web and Android via Cloud Firestore."}
            </p>
          </div>
        </div>

        {user && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE] px-4 py-3 text-xs">
            <div>
              <span className="font-semibold text-[#5F6B5D]">Session UID: </span>
              <span className="font-mono font-bold text-[#243023]">{user.uid}</span>
            </div>
            {!isGuest && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-[#FFFDF9] px-3 py-1.5 font-bold text-[#C86446] hover:bg-[#F8EAE4]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            )}
          </div>
        )}
      </div>

      {isGuest && (
        <div className="space-y-5 rounded-3xl border border-[#E6DFD3] bg-[#FFFDF9] p-6 shadow-sm">
          {/* One-Tap Google Sign-In (zero typing!) */}
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#5B7355] px-5 py-3.5 text-sm font-bold text-[#FFFDF9] shadow-sm transition hover:bg-[#465B41] disabled:opacity-50"
          >
            <Smartphone className="h-4 w-4" />
            Continue with Google (One-Tap Web & Android Sync)
          </button>

          <div className="flex items-center gap-3 text-xs text-[#5F6B5D]">
            <div className="h-px flex-1 bg-[#E6DFD3]" />
            <span>or use email & password</span>
            <div className="h-px flex-1 bg-[#E6DFD3]" />
          </div>

          <div className="flex rounded-2xl border border-[#E6DFD3] bg-[#F7F4EE] p-1">
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
                mode === "signup"
                  ? "bg-[#FFFDF9] text-[#243023] shadow-sm"
                  : "text-[#5F6B5D]"
              }`}
            >
              Link / Create Account
            </button>
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
                mode === "signin"
                  ? "bg-[#FFFDF9] text-[#243023] shadow-sm"
                  : "text-[#5F6B5D]"
              }`}
            >
              Sign In Existing
            </button>
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#5F6B5D]">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-xl border border-[#E6DFD3] bg-[#F7F4EE] px-3.5 py-2.5 text-sm text-[#243023] outline-none focus:border-[#5B7355]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5F6B5D]">
                Password (min 6 characters)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-xl border border-[#E6DFD3] bg-[#F7F4EE] px-3.5 py-2.5 text-sm text-[#243023] outline-none focus:border-[#5B7355]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#C86446] px-5 py-3 text-sm font-bold text-[#FFFDF9] shadow-sm hover:bg-[#AE5236] disabled:opacity-50"
            >
              {mode === "signup" ? (
                <>
                  <UserPlus className="h-4 w-4" />
                  Save Guest Session & Sign Up
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Sign In
                </>
              )}
            </button>
          </form>

          {error && (
            <p className="rounded-xl bg-[#F8EAE4] px-3.5 py-2.5 text-xs font-semibold text-[#C86446]">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-xl bg-[#EBF1E8] px-3.5 py-2.5 text-xs font-semibold text-[#5B7355]">
              {notice}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
