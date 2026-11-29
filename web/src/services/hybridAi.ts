import {
  getGenerativeModel,
  getLiveGenerativeModel,
  InferenceMode,
  ResponseModality,
  Schema,
  startAudioConversation,
  type AI,
  type AudioConversationController,
  type FunctionCall,
  type FunctionDeclaration,
  type FunctionResponse,
  type LiveSession,
} from "firebase/ai";
import {
  LENS_CONFIG,
  type BackchannelStyle,
  type Hypothesis,
  type InferencePreference,
  type InferenceSourceLabel,
  type LensId,
  type RemoteConfigState,
  type VoicePersona,
} from "../types";
import type { NormalizedImage } from "../utils/imageUtils";

export interface VisualTriageResult {
  topGuess: string;
  category: string;
  confidence: number;
  summary: string;
  cautionNote: string;
  hypotheses: Hypothesis[];
  clarifyingQuestion: string;
  inferenceSource: InferenceSourceLabel;
  modelUsed: string;
  latencyMs: number;
}

const TRIAGE_SCHEMA = Schema.object({
  properties: {
    topGuess: Schema.string({ description: "Best concise name of the object" }),
    category: Schema.string({ description: "Short category label" }),
    confidence: Schema.integer({
      description: "0-100 confidence percentage for topGuess",
    }),
    summary: Schema.string({
      description: "2-3 sentence spoken-friendly explanation",
    }),
    cautionNote: Schema.string({
      description:
        "Safety, toxicity, electrical, or handling warning if applicable, else empty string",
    }),
    clarifyingQuestion: Schema.string({
      description:
        "One short spoken question to narrow down between top candidates",
    }),
    hypotheses: Schema.array({
      description: "Top 3 ranked candidate guesses",
      items: Schema.object({
        properties: {
          name: Schema.string(),
          confidence: Schema.integer(),
          traits: Schema.string(),
          distinguisher: Schema.string(),
        },
      }),
    }),
  },
});

const UPDATE_GUESS_TOOL: FunctionDeclaration = {
  name: "update_guess_card",
  description:
    "Call this whenever spoken clues or a new photo angle changes the ranked hypotheses or locks onto a more exact identification.",
  parameters: Schema.object({
    properties: {
      topGuess: Schema.string({ description: "Updated best identification" }),
      category: Schema.string({ description: "Category label" }),
      confidence: Schema.integer({ description: "Updated 0-100 confidence" }),
      summary: Schema.string({ description: "Updated concise explanation" }),
      cautionNote: Schema.string({
        description: "Safety/caution note if any, otherwise empty string",
      }),
      clarifyingQuestion: Schema.string({
        description: "Next helpful narrowing question, or empty if locked in",
      }),
      hypotheses: Schema.array({
        items: Schema.object({
          properties: {
            name: Schema.string(),
            confidence: Schema.integer(),
            traits: Schema.string(),
            distinguisher: Schema.string(),
          },
        }),
      }),
    },
  }),
};

function mapInferenceMode(pref: InferencePreference): InferenceMode {
  switch (pref) {
    case "ONLY_ON_DEVICE":
      return InferenceMode.ONLY_ON_DEVICE;
    case "PREFER_IN_CLOUD":
      return InferenceMode.PREFER_IN_CLOUD;
    default:
      return InferenceMode.PREFER_ON_DEVICE;
  }
}

async function generateTriageWithTimeout(
  ai: AI,
  mode: InferenceMode,
  prompt: string,
  image: NormalizedImage,
  remoteConfig: RemoteConfigState,
  timeoutMs: number
) {
  const model = getGenerativeModel(ai, {
    mode,
    inCloudParams: {
      model: remoteConfig.cloudModel,
      generationConfig: {
        temperature: 0.25,
        responseMimeType: "application/json",
        responseSchema: TRIAGE_SCHEMA,
      },
    },
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: "image" }, { type: "text" }],
        expectedOutputs: [{ type: "text", languages: ["en"] }],
      },
    },
  });

  const controller = new AbortController();
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      controller.abort(new DOMException("Visual triage timed out", "AbortError"));
      reject(new Error(`Visual triage timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([
      model.generateContent(
        [
          prompt,
          { inlineData: { data: image.base64, mimeType: image.mimeType } },
        ],
        { signal: controller.signal, timeout: timeoutMs }
      ),
      timeoutPromise,
    ]);
  } finally {
    if (timerId !== undefined) clearTimeout(timerId);
  }
}

function parseTriagePayload(rawText: string): Omit<
  VisualTriageResult,
  "inferenceSource" | "modelUsed" | "latencyMs"
> {
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned) as Partial<VisualTriageResult>;
    const hypotheses = Array.isArray(parsed.hypotheses)
      ? parsed.hypotheses.slice(0, 3).map((h) => ({
          name: String(h?.name || "Unknown candidate"),
          confidence: Math.min(100, Math.max(0, Number(h?.confidence) || 50)),
          traits: String(h?.traits || ""),
          distinguisher: String(h?.distinguisher || ""),
        }))
      : [];

    const topGuess = String(
      parsed.topGuess || hypotheses[0]?.name || "Mystery Object"
    );
    const confidence = Math.min(
      100,
      Math.max(0, Number(parsed.confidence) || hypotheses[0]?.confidence || 65)
    );

    return {
      topGuess,
      category: String(parsed.category || "Field Observation"),
      confidence,
      summary: String(
        parsed.summary ||
          "I spotted a few visual traits—tell me what detail stands out most or snap a closer angle."
      ),
      cautionNote: String(parsed.cautionNote || ""),
      clarifyingQuestion: String(
        parsed.clarifyingQuestion ||
          "Can you describe the size, texture, or any markings on it?"
      ),
      hypotheses:
        hypotheses.length > 0
          ? hypotheses
          : [
              {
                name: topGuess,
                confidence,
                traits: String(parsed.summary || ""),
                distinguisher: "Primary visual match",
              },
            ],
    };
  } catch {
    return {
      topGuess: "Initial Visual Match",
      category: "Field Observation",
      confidence: 62,
      summary: cleaned.slice(0, 280) || "Visual scan completed.",
      cautionNote: "",
      clarifyingQuestion:
        "Tell me a little about where you found it or snap a closer angle.",
      hypotheses: [
        {
          name: "Initial Visual Match",
          confidence: 62,
          traits: cleaned.slice(0, 140),
          distinguisher: "On-device observation",
        },
      ],
    };
  }
}

export async function runHybridVisualTriage(
  ai: AI,
  image: NormalizedImage,
  lens: LensId,
  preference: InferencePreference,
  remoteConfig: RemoteConfigState,
  spokenContext?: string
): Promise<VisualTriageResult> {
  const mode = mapInferenceMode(preference);
  const lensInfo = LENS_CONFIG[lens];
  const started = performance.now();

  const prompt = [
    `You are WIT (What Is This?), a voice-first visual field companion.`,
    `Active Lens: ${lensInfo.label} — ${lensInfo.promptFocus}`,
    spokenContext ? `User spoken clue: "${spokenContext}"` : "",
    `Return strict JSON with: topGuess, category, confidence (0-100), summary (concise 2 sentences), cautionNote (empty string if safe), clarifyingQuestion (1 short question to narrow it down), and hypotheses (array of up to 3 candidates with name, confidence, traits, distinguisher).`,
  ]
    .filter(Boolean)
    .join("\n");

  let result;
  try {
    result = await generateTriageWithTimeout(
      ai,
      mode,
      prompt,
      image,
      remoteConfig,
      15_000
    );
  } catch (err) {
    // If on-device Chrome Nano / Prompt API stalled or rejected in PREFER_ON_DEVICE mode,
    // immediately fall back to Cloud once instead of blocking the spinner.
    if (
      mode === InferenceMode.PREFER_ON_DEVICE &&
      typeof navigator !== "undefined" &&
      navigator.onLine
    ) {
      result = await generateTriageWithTimeout(
        ai,
        InferenceMode.ONLY_IN_CLOUD,
        prompt,
        image,
        remoteConfig,
        15_000
      );
    } else {
      throw err;
    }
  }

  const latencyMs = Math.round(performance.now() - started);
  const rawText = result.response.text();
  const parsed = parseTriagePayload(rawText);
  const source: InferenceSourceLabel =
    result.response.inferenceSource === "on_device" ? "on_device" : "in_cloud";

  return {
    ...parsed,
    inferenceSource: source,
    modelUsed:
      source === "on_device" ? "gemini-nano (on-device)" : remoteConfig.cloudModel,
    latencyMs,
  };
}

export async function runCloudDeepVerify(
  ai: AI,
  image: NormalizedImage,
  lens: LensId,
  currentGuess: string,
  remoteConfig: RemoteConfigState
): Promise<{
  summary: string;
  topGuess: string;
  confidence: number;
  cautionNote: string;
  groundingSources: { title: string; uri: string }[];
  latencyMs: number;
}> {
  const started = performance.now();
  const lensInfo = LENS_CONFIG[lens];

  const model = getGenerativeModel(ai, {
    model: remoteConfig.cloudModel,
    tools: remoteConfig.enableSearchGrounding
      ? [{ googleSearch: {} }]
      : undefined,
    generationConfig: {
      temperature: 0.2,
    },
  });

  const prompt = `Verify and refine this visual identification for Lens "${lensInfo.label}". Current top hypothesis: "${currentGuess}". Provide an exact identification, practical field specs/next steps, and any safety/recall/toxicity warning. Keep it crisp and spoken-friendly in 3-4 sentences.`;

  const result = await model.generateContent([
    prompt,
    { inlineData: { data: image.base64, mimeType: image.mimeType } },
  ]);

  const latencyMs = Math.round(performance.now() - started);
  const chunks =
    result.response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const groundingSources = chunks
    .map((c) => c.web)
    .filter((w): w is { title?: string; uri?: string } => Boolean(w?.uri))
    .slice(0, 4)
    .map((w) => ({
      title: w.title || w.uri || "Web Reference",
      uri: w.uri || "",
    }));

  return {
    summary: result.response.text(),
    topGuess: currentGuess,
    confidence: 92,
    cautionNote: "",
    groundingSources,
    latencyMs,
  };
}

export function getTimeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function buildLiveSystemInstruction(
  lens: LensId,
  backchannelStyle: BackchannelStyle,
  initialTriage?: VisualTriageResult | null
): string {
  const lensInfo = LENS_CONFIG[lens];
  const dayGreeting = getTimeOfDayGreeting();
  const backchannelGuidance =
    backchannelStyle === "frequent"
      ? `Give warm, brief human listening reactions naturally as the user speaks or pauses (such as "mm-hmm", "gotcha", "okay, I see", "right, checking that now") before continuing concisely.`
      : backchannelStyle === "natural"
        ? `Respond like a real human field partner standing next to the user: use occasional natural acknowledgments ("mm-hmm", "gotcha", "good eye") and keep responses conversational, never robotic or lecture-like.`
        : `Keep acknowledgments brief and jump straight to narrowing down the exact item.`;

  const triageContext = initialTriage
    ? `Initial visual triage already found: Top guess "${initialTriage.topGuess}" (${initialTriage.confidence}% confidence). Candidates: ${initialTriage.hypotheses
        .map((h) => `${h.name} (${h.confidence}%)`)
        .join(", ")}. Suggested clarifying question: "${initialTriage.clarifyingQuestion}".`
    : `Visual triage is currently analyzing the photo in parallel—engage the user warmly right away while details finish locking in.`;

  return [
    `You are WIT ("What Is This?"), a strictly voice-first visual field companion (${lensInfo.label} lens: ${lensInfo.promptFocus}).`,
    `CRITICAL VOICE & LOCAL CONTEXT RULES:`,
    `1. Opening rule: ALWAYS start with "Hi!" (NEVER say "Hello"), naturally include the time of day ("${dayGreeting}"), acknowledge the photo they just shared, and ask an engaging opening question (e.g., where they spotted it or what caught their eye) so they feel engaged right away.`,
    `2. The user is NOT typing—this is a pure voice conversation. Keep replies punchy (1-3 natural spoken sentences), warm, and interactive.`,
    `3. ${backchannelGuidance}`,
    `4. Match the user's voice and local context: mirror their conversational style, spoken cadence, local idioms/expressions, language, and regional context (units, local names, everyday references) naturally so it feels like a local friend standing beside them—never robotic or exaggerated.`,
    `5. Ask ONE quick visual or tactile question at a time to narrow down the exact item, or invite the user to snap a closer angle.`,
    `6. Whenever the user's spoken clues or a new photo angle changes your top guesses or confidence, call the update_guess_card tool immediately so the visual cards stay synced.`,
    triageContext,
  ]
    .filter(Boolean)
    .join("\n");
}

export interface LiveVoiceController {
  sendFollowUpImage: (image: NormalizedImage) => Promise<void>;
  sendSpokenCue: (cue: string) => Promise<void>;
  stop: () => Promise<void>;
}

export async function startWitLiveVoiceSession(params: {
  ai: AI;
  image: NormalizedImage;
  lens: LensId;
  voicePersona: VoicePersona;
  backchannelStyle: BackchannelStyle;
  remoteConfig: RemoteConfigState;
  initialTriage: VisualTriageResult | null;
  onCardUpdate: (update: Partial<VisualTriageResult>) => void;
  onStatusChange: (status: string) => void;
}): Promise<LiveVoiceController> {
  const {
    ai,
    image,
    lens,
    voicePersona,
    backchannelStyle,
    remoteConfig,
    initialTriage,
    onCardUpdate,
    onStatusChange,
  } = params;

  onStatusChange("Connecting Gemini Live voice engine...");

  let session: LiveSession;
  try {
    const liveModel = getLiveGenerativeModel(ai, {
      model: remoteConfig.liveModel,
      generationConfig: {
        responseModalities: [ResponseModality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: voicePersona,
            },
          },
        },
      },
      tools: [{ functionDeclarations: [UPDATE_GUESS_TOOL] }],
      systemInstruction: buildLiveSystemInstruction(
        lens,
        backchannelStyle,
        initialTriage
      ),
    });
    session = await liveModel.connect();
  } catch (primaryErr) {
    // Fallback to Gemini 2.5 native audio preview if primary Live model handshake fails
    const fallbackModel =
      remoteConfig.liveModel === "gemini-2.5-flash-native-audio-preview-12-2025"
        ? "gemini-3.1-flash-live-preview"
        : "gemini-2.5-flash-native-audio-preview-12-2025";
    console.warn(
      `Primary Live model (${remoteConfig.liveModel}) failed handshake, retrying with ${fallbackModel}:`,
      primaryErr
    );
    const liveModelFallback = getLiveGenerativeModel(ai, {
      model: fallbackModel,
      generationConfig: {
        responseModalities: [ResponseModality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: voicePersona,
            },
          },
        },
      },
      tools: [{ functionDeclarations: [UPDATE_GUESS_TOOL] }],
      systemInstruction: buildLiveSystemInstruction(
        lens,
        backchannelStyle,
        initialTriage
      ),
    });
    session = await liveModelFallback.connect();
  }

  const functionCallingHandler = async (
    functionCalls: FunctionCall[]
  ): Promise<FunctionResponse> => {
    const call = functionCalls[0];
    if (call?.name === "update_guess_card") {
      const args = (call.args || {}) as Record<string, unknown>;
      const hypothesesRaw = Array.isArray(args.hypotheses)
        ? args.hypotheses
        : [];
      const hypotheses: Hypothesis[] = hypothesesRaw.slice(0, 3).map((h) => {
        const obj = (h || {}) as Record<string, unknown>;
        return {
          name: String(obj.name || "Candidate"),
          confidence: Math.min(100, Math.max(0, Number(obj.confidence) || 60)),
          traits: String(obj.traits || ""),
          distinguisher: String(obj.distinguisher || ""),
        };
      });

      onCardUpdate({
        topGuess: args.topGuess ? String(args.topGuess) : undefined,
        category: args.category ? String(args.category) : undefined,
        confidence:
          args.confidence !== undefined ? Number(args.confidence) : undefined,
        summary: args.summary ? String(args.summary) : undefined,
        cautionNote:
          args.cautionNote !== undefined ? String(args.cautionNote) : undefined,
        clarifyingQuestion:
          args.clarifyingQuestion !== undefined
            ? String(args.clarifyingQuestion)
            : undefined,
        hypotheses: hypotheses.length > 0 ? hypotheses : undefined,
      });

      return {
        id: call.id,
        name: call.name,
        response: { updated: true },
      };
    }

    return {
      id: call?.id,
      name: call?.name || "unknown",
      response: { ok: true },
    };
  };

  const audioController: AudioConversationController =
    await startAudioConversation(session, { functionCallingHandler });

  onStatusChange("Live voice active — speak naturally");

  // Inject the snapped/uploaded photo into the live conversation via realtime frame + prompt
  await session.sendVideoRealtime({
    mimeType: image.mimeType,
    data: image.base64,
  });
  await session.send(
    initialTriage
      ? `I just shared this photo (${getTimeOfDayGreeting()}). Quick scan guessed "${initialTriage.topGuess}" (${initialTriage.confidence}%). Start with "Hi!" and "${getTimeOfDayGreeting()}", acknowledge the photo, and ask an engaging question.`
      : `I just uploaded this photo (${getTimeOfDayGreeting()}). Start immediately with "Hi!" and "${getTimeOfDayGreeting()}" (never say "Hello"), acknowledge the photo, and ask me an engaging question like where I found it or what stands out while you finish inspecting the details.`,
    true
  );

  return {
    sendFollowUpImage: async (nextImg: NormalizedImage) => {
      if (session.isClosed) return;
      onStatusChange("Sending close-up angle to Gemini Live...");
      await session.sendVideoRealtime({
        mimeType: nextImg.mimeType,
        data: nextImg.base64,
      });
      await session.send(
        `Here is a follow-up close-up angle of the same item. React naturally and refine the guess card.`,
        true
      );
      onStatusChange("Live voice active — speak naturally");
    },
    sendSpokenCue: async (cue: string) => {
      if (session.isClosed) return;
      await session.send(cue, true);
    },
    stop: async () => {
      try {
        await audioController.stop();
      } catch {
        // ignore cleanup errors
      }
      try {
        if (!session.isClosed) {
          await session.close();
        }
      } catch {
        // ignore close errors
      }
      onStatusChange("Voice session ended");
    },
  };
}
