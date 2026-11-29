# WIT (What Is This?) — Voice-First Hybrid Visual Field Companion

> **Built for `#BuildHybridAI 2026`** · **License:** Apache-2.0  
> **Platforms:** Web (React + Vite + TypeScript on Firebase Hosting) & Android (Kotlin + Jetpack Compose + CameraX)

**WIT** is an offline-first, **strictly voice-first (zero typing)** visual identification companion powered by **Firebase AI Logic Hybrid Inference** and the **Gemini Live Voice Engine**.

---

## WIT Hybrid AI

People most often ask *"what is this?"* where internet is poor, roaming is expensive, or privacy matters—on hiking trails (plants/mushrooms), in basements/garages (connectors, circuit components, warning lights), or abroad (labels & signs).

1. **Adaptive Hybrid Visual Triage (`PREFER_ON_DEVICE`):**
   - On supported hardware (such as **Chrome Desktop 139+** with Gemini Nano), Stage 1 runs **locally on-device** with zero cloud latency/cost and works offline.
   - On Android devices without local AICore/Gemini Nano (tested on **UMIDIGI S110**), the exact same Firebase AI Logic `GenerativeModel` automatically falls back to **Cloud Gemini** (`IN_CLOUD`), displaying live `inferenceSource` telemetry (`On-Device Nano` vs `Cloud`) and round-trip latency (`ms`).
2. **Gemini Live Voice Engine (Zero Typing + Human-Like Active Listening):**
   - Uses `getLiveGenerativeModel` (Web) / `liveModel` (Android) with `startAudioConversation` for real-time bidirectional voice streaming (`ResponseModality.AUDIO`).
   - Tuned with conversational backchannel instructions so WIT reacts naturally as you talk (*"mm-hmm"*, *"gotcha, looking closely at that ridge"*), supports instant **barge-in interruption**, and updates the **Top-3 Ranked Hypothesis Cards** in real time via client-side function calling (`update_guess_card`).
   - Tap **Show Closer Angle** mid-conversation to stream a second photo directly into the active `LiveSession`.
3. **Offline-to-Cloud Auto-Upgrade (`Dashboard`):**
   - Offline captures save immediately via Firestore local persistence as `Pending Cloud` drafts and use native device TTS/STT to stay 100% voice-first even in Airplane Mode.
   - Once back online, one tap (**Verify All in Cloud**) enriches pending drafts using **Google Search Grounding**.

---

## Architecture & Navigation

Both Web and Android share your Firebase backend and 4 functional groups:
- **Web:** Sticky **Top Header Navigation** (`Dashboard` · `Playground` · `Settings` · `Account`)
- **Mobile / Android:** Thumb-reachable **Bottom Navigation Bar** (`Dashboard` · `Playground` · `Settings` · `Account`)
- **Theme:** Earthy Sage & Terracotta (Warm Light: `#F7F4EE` oatmeal, `#FFFDF9` cream, `#5B7355` olive-sage, `#C86446` terracotta)

### Firebase Services Used
- **Firebase AI Logic:** Hybrid `GenerativeModel` (`InferenceMode.PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, `PREFER_IN_CLOUD`) + `LiveGenerativeModel` (`gemini-3.1-flash-live-preview`) + Google Search Grounding
- **Firebase App Check:** reCAPTCHA Enterprise / Debug token support (Web) & Play Integrity / `DebugAppCheckProviderFactory` (Android)
- **Firebase Authentication:** Instant Guest Anonymous Auth + Google Sign-In & Email/Password account linking for Web ↔ Android sync
- **Cloud Firestore:** Offline-persistent `users/{uid}/identifications/{id}` Field Log with strict owner-scoped `firestore.rules`
- **Firebase Remote Config:** Remotely updates cloud fallback model (`wit_cloud_model`), Live API model (`wit_live_model`), and Search Grounding flags
- **Firebase Hosting:** Hosted Web SPA (`npm run build && firebase deploy --only hosting`)

---

## Project Structure

```text
├── web/                              # React + Vite + TypeScript + Tailwind Web App
│   ├── .env.example                  # Template for Web Firebase credentials -> copy to web/.env.local
│   └── src/firebase/client.ts        # Reads VITE_FIREBASE_* from environment variables
├── android/                          # Kotlin + Jetpack Compose + CameraX Android App
│   └── app/
│       └── google-services.example.json  # Template -> place your google-services.json in android/app/
├── .firebaserc.example               # Template -> copy to .firebaserc with your Firebase project ID
├── firebase.json                     # Hosting, Firestore, Remote Config, Auth config
├── firestore.rules                   # Owner-scoped schema-validated Security Rules
├── remote_config.json                # Remote Config template
└── LICENSE                           # Apache-2.0
```

---

## Setup & Running Locally

### 1. Prerequisites
- Node.js 20+
- Android Studio / JDK 17+ (for Android build)
- Firebase CLI (`npx -y firebase-tools@latest --version`)
- Create a Firebase project and enable **Firebase AI Logic** (`firebasevertexai.googleapis.com`) and the **Gemini Developer API** (`generativelanguage.googleapis.com`):
  ```bash
  npx -y firebase-tools@latest init ailogic
  ```
- Enable **Authentication** providers (Anonymous, Email/Password, and optionally Google Sign-In in Firebase Console), create a **Cloud Firestore** database, and deploy rules/indexes/Remote Config:
  ```bash
  cp .firebaserc.example .firebaserc
  # Edit .firebaserc with your Firebase project ID, then deploy backend config:
  npx -y firebase-tools@latest deploy --only firestore,remoteconfig
  ```

### 2. Configure Credentials (Gitignored)
All project keys and service configs live in gitignored local files so the repository stays safe to fork and reuse:
- **Firebase CLI:** Copy `.firebaserc.example` to `.firebaserc` and set your project ID.
- **Web App:** Copy `web/.env.example` to `web/.env.local` and paste your Firebase Web App config (`VITE_FIREBASE_*`).
- **Android App:** Download your `google-services.json` from Firebase Console (package name `com.wit.hybridai`) into `android/app/google-services.json` (see `android/app/google-services.example.json` for the expected structure).

### 3. Web App
```bash
cd web
cp .env.example .env.local   # fill in your Firebase Web App credentials
npm install
npm run dev
```
To test **On-Device Gemini Nano** in Chrome Desktop (139+):
1. Enable `chrome://flags/#optimization-guide-on-device-model` (`Enabled BypassPerfRequirement`) and `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`.
2. Open `http://localhost:5173` and select **Auto Hybrid** or **Private / Offline Only** in **Settings**.
3. For **App Check** during local testing, check the browser console for the generated `AppCheck debug token` UUID and register it in Firebase Console → **App Check → Apps → Manage debug tokens**.

### 4. Android App
1. Open `android/` in Android Studio (or run `./gradlew :app:assembleDebug` / `gradle :app:assembleDebug`).
2. `DebugAppCheckProviderFactory` is automatically enabled in debug builds—check Logcat for `DebugAppCheckProvider` to register your debug token in Firebase Console if App Check enforcement is enabled.
3. Install on a physical device (e.g., `adb install android/app/build/outputs/apk/debug/app-debug.apk`).

---

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
