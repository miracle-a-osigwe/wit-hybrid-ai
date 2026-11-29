package com.wit.hybridai.ai

import android.graphics.Bitmap
import android.util.Base64
import com.google.firebase.Firebase
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.FunctionCallPart
import com.google.firebase.ai.type.FunctionDeclaration
import com.google.firebase.ai.type.FunctionResponsePart
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.LiveSession
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.ResponseModality
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.SpeechConfig
import com.google.firebase.ai.type.Tool
import com.google.firebase.ai.type.Voice
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.liveGenerationConfig
import com.wit.hybridai.data.BackchannelStyle
import com.wit.hybridai.data.Hypothesis
import com.wit.hybridai.data.InferencePreference
import com.wit.hybridai.data.LensId
import com.wit.hybridai.data.RemoteConfigState
import com.wit.hybridai.data.VoicePersona
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import kotlin.math.min

data class VisualTriageResult(
    val topGuess: String,
    val category: String,
    val confidence: Int,
    val summary: String,
    val cautionNote: String,
    val hypotheses: List<Hypothesis>,
    val clarifyingQuestion: String,
    val inferenceSource: String,
    val modelUsed: String,
    val latencyMs: Long
)

data class CloudVerifyResult(
    val summary: String,
    val confidence: Int,
    val latencyMs: Long
)

@OptIn(PublicPreviewAPI::class)
object WitHybridEngine {

    fun scaleBitmap(bitmap: Bitmap, maxDim: Int = 1024): Bitmap {
        val scale = min(1f, maxDim.toFloat() / maxOf(bitmap.width, bitmap.height))
        if (scale >= 1f) return bitmap
        val w = (bitmap.width * scale).toInt().coerceAtLeast(1)
        val h = (bitmap.height * scale).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(bitmap, w, h, true)
    }

    fun bitmapToDataUrl(bitmap: Bitmap, maxDim: Int = 420, quality: Int = 72): String {
        val scaled = scaleBitmap(bitmap, maxDim)
        val baos = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, quality, baos)
        val b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
        return "data:image/jpeg;base64,$b64"
    }

    private fun mapMode(pref: InferencePreference): InferenceMode = when (pref) {
        InferencePreference.ONLY_ON_DEVICE -> InferenceMode.ONLY_ON_DEVICE
        InferencePreference.PREFER_IN_CLOUD -> InferenceMode.PREFER_IN_CLOUD
        InferencePreference.PREFER_ON_DEVICE -> InferenceMode.PREFER_ON_DEVICE
    }

    suspend fun runHybridVisualTriage(
        bitmap: Bitmap,
        lens: LensId,
        preference: InferencePreference,
        remoteConfig: RemoteConfigState,
        spokenClue: String? = null
    ): VisualTriageResult {
        val scaled = scaleBitmap(bitmap, 1024)
        val started = System.currentTimeMillis()

        val prompt = buildString {
            appendLine("You are WIT (What Is This?), a strictly voice-first visual field companion.")
            appendLine("Active Lens: ${lens.label} — ${lens.promptFocus}")
            if (!spokenClue.isNullOrBlank()) {
                appendLine("User spoken clue: \"$spokenClue\"")
            }
            appendLine(
                """
                Return valid JSON only with keys:
                topGuess (string), category (string), confidence (int 0-100),
                summary (2 concise spoken-friendly sentences),
                cautionNote (string, empty if safe),
                clarifyingQuestion (1 short spoken question to narrow down),
                hypotheses (array of up to 3 objects with name, confidence int, traits, distinguisher).
                """.trimIndent()
            )
        }

        val inputContent = content {
            image(scaled)
            text(prompt)
        }

        val model = Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
            modelName = remoteConfig.cloudModel,
            generationConfig = generationConfig {
                temperature = 0.25f
                responseMimeType = "application/json"
            },
            onDeviceConfig = OnDeviceConfig(
                mode = mapMode(preference),
                maxOutputTokens = 512
            )
        )

        val response = try {
            withTimeout(15_000L) {
                model.generateContent(inputContent)
            }
        } catch (err: Throwable) {
            if (preference == InferencePreference.PREFER_ON_DEVICE) {
                val cloudFallbackModel = Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
                    modelName = remoteConfig.cloudModel,
                    generationConfig = generationConfig {
                        temperature = 0.25f
                        responseMimeType = "application/json"
                    }
                )
                withTimeout(15_000L) {
                    cloudFallbackModel.generateContent(inputContent)
                }
            } else {
                throw err
            }
        }

        val latency = System.currentTimeMillis() - started
        val source = if (response.inferenceSource == InferenceSource.ON_DEVICE) {
            "on_device"
        } else {
            "in_cloud"
        }
        val modelUsed = if (source == "on_device") {
            "gemini-nano (on-device)"
        } else {
            remoteConfig.cloudModel
        }

        return parseTriageJson(response.text.orEmpty(), source, modelUsed, latency)
    }

    suspend fun runCloudDeepVerify(
        bitmap: Bitmap,
        lens: LensId,
        currentGuess: String,
        remoteConfig: RemoteConfigState
    ): CloudVerifyResult {
        val scaled = scaleBitmap(bitmap, 1024)
        val started = System.currentTimeMillis()
        val tools = if (remoteConfig.enableSearchGrounding) {
            listOf(Tool.googleSearch())
        } else {
            emptyList()
        }

        val model = Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
            modelName = remoteConfig.cloudModel,
            generationConfig = generationConfig { temperature = 0.2f },
            tools = tools
        )

        val prompt =
            "Verify and refine this identification for Lens \"${lens.label}\". Current top guess: \"$currentGuess\". Provide an exact identification, key field specs, and any safety/toxicity/recall warning in 3 concise spoken-friendly sentences."

        val response = model.generateContent(
            content {
                image(scaled)
                text(prompt)
            }
        )

        val latency = System.currentTimeMillis() - started
        return CloudVerifyResult(
            summary = response.text?.trim().orEmpty().ifEmpty { "Verified via Cloud Gemini." },
            confidence = 92,
            latencyMs = latency
        )
    }

    fun getTimeOfDayGreeting(): String {
        val hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
        return when {
            hour < 12 -> "Good morning"
            hour < 17 -> "Good afternoon"
            else -> "Good evening"
        }
    }

    suspend fun connectLiveVoiceSession(
        bitmap: Bitmap,
        lens: LensId,
        voicePersona: VoicePersona,
        backchannelStyle: BackchannelStyle,
        remoteConfig: RemoteConfigState,
        initialTriage: VisualTriageResult?,
        onCardUpdate: (
            topGuess: String?,
            category: String?,
            confidence: Int?,
            summary: String?,
            cautionNote: String?,
            clarifyingQuestion: String?,
            hypotheses: List<Hypothesis>?
        ) -> Unit
    ): LiveSession {
        val updateCardDeclaration = FunctionDeclaration(
            name = "update_guess_card",
            description = "Update the visible ranked hypotheses whenever spoken clues or a new photo angle changes your identification.",
            parameters = mapOf(
                "topGuess" to Schema.string("Updated best identification"),
                "category" to Schema.string("Short category label"),
                "confidence" to Schema.integer("Updated confidence percentage 0-100"),
                "summary" to Schema.string("Updated concise spoken summary"),
                "cautionNote" to Schema.string("Safety or toxicity warning if any, else empty string"),
                "clarifyingQuestion" to Schema.string("Next narrowing question, or empty if confident"),
                "hypotheses" to Schema.array(
                    Schema.obj(
                        mapOf(
                            "name" to Schema.string("Candidate name"),
                            "confidence" to Schema.integer("0-100 confidence"),
                            "traits" to Schema.string("Visual traits"),
                            "distinguisher" to Schema.string("Key differentiator")
                        )
                    )
                )
            )
        )

        val backchannelGuidance = when (backchannelStyle) {
            BackchannelStyle.FREQUENT ->
                "Give warm, brief human listening reactions naturally as the user speaks or pauses (such as 'mm-hmm', 'gotcha', 'okay, I see', 'right, checking that now')."
            BackchannelStyle.NATURAL ->
                "Respond like a real human field partner standing next to the user: use occasional natural acknowledgments ('mm-hmm', 'gotcha', 'good eye') and keep turns conversational."
            BackchannelStyle.CONCISE ->
                "Keep acknowledgments brief and jump straight to narrowing down the exact item."
        }

        val dayGreeting = getTimeOfDayGreeting()
        val triageContext = if (initialTriage != null) {
            "Initial visual scan guessed \"${initialTriage.topGuess}\" (${initialTriage.confidence}%). Suggested question: \"${initialTriage.clarifyingQuestion}\"."
        } else {
            "Visual triage is analyzing the photo in parallel—engage the user warmly right away while details finish locking in."
        }

        val instruction = content {
            text(
                """
                You are WIT ("What Is This?"), a strictly voice-first visual field companion (${lens.label} lens: ${lens.promptFocus}).
                CRITICAL VOICE & LOCAL CONTEXT RULES:
                1. Opening rule: ALWAYS start with "Hi!" (NEVER say "Hello"), naturally include the time of day ("$dayGreeting"), acknowledge the photo they just shared, and ask an engaging opening question (e.g., where they found it or what stood out) right away.
                2. Zero typing: keep spoken replies punchy (1-3 natural sentences), warm, and interactive.
                3. $backchannelGuidance
                4. Match the user's voice and local context: mirror their spoken cadence, phrasing style, local idioms, language, and regional context (units, local names, everyday references) naturally like a local friend beside them—never exaggerated or robotic.
                5. Ask ONE quick visual or tactile question at a time to narrow down the exact item, or invite the user to snap a closer angle.
                6. Whenever spoken clues or a second photo changes your guesses or confidence, call update_guess_card immediately.
                $triageContext
                """.trimIndent()
            )
        }

        val session = try {
            val liveModel = Firebase.ai(backend = GenerativeBackend.googleAI()).liveModel(
                modelName = remoteConfig.liveModel,
                generationConfig = liveGenerationConfig {
                    responseModality = ResponseModality.AUDIO
                    speechConfig = SpeechConfig(voice = Voice(voicePersona.voiceName))
                },
                tools = listOf(Tool.functionDeclarations(listOf(updateCardDeclaration))),
                systemInstruction = instruction
            )
            liveModel.connect()
        } catch (_: Exception) {
            val fallbackLiveModel = if (remoteConfig.liveModel == "gemini-2.5-flash-native-audio-preview-12-2025") {
                "gemini-3.1-flash-live-preview"
            } else {
                "gemini-2.5-flash-native-audio-preview-12-2025"
            }
            val liveModel = Firebase.ai(backend = GenerativeBackend.googleAI()).liveModel(
                modelName = fallbackLiveModel,
                generationConfig = liveGenerationConfig {
                    responseModality = ResponseModality.AUDIO
                    speechConfig = SpeechConfig(voice = Voice(voicePersona.voiceName))
                },
                tools = listOf(Tool.functionDeclarations(listOf(updateCardDeclaration))),
                systemInstruction = instruction
            )
            liveModel.connect()
        }

        session.startAudioConversation { call: FunctionCallPart ->
            handleLiveToolCall(call, onCardUpdate)
        }

        val scaled = scaleBitmap(bitmap, 1024)
        session.send(
            content {
                image(scaled)
                text(
                    if (initialTriage != null) {
                        "I just shared this photo ($dayGreeting). Quick triage guessed \"${initialTriage.topGuess}\" (${initialTriage.confidence}%). Start with \"Hi!\" and \"$dayGreeting\", acknowledge the photo, and ask your clarifying question out loud."
                    } else {
                        "I just uploaded this photo ($dayGreeting). Start immediately with \"Hi!\" and \"$dayGreeting\" (never say \"Hello\"), acknowledge the photo, and ask an engaging question like where I found it while you inspect the details."
                    }
                )
            }
        )

        return session
    }

    private fun handleLiveToolCall(
        call: FunctionCallPart,
        onCardUpdate: (
            topGuess: String?,
            category: String?,
            confidence: Int?,
            summary: String?,
            cautionNote: String?,
            clarifyingQuestion: String?,
            hypotheses: List<Hypothesis>?
        ) -> Unit
    ): FunctionResponsePart {
        if (call.name == "update_guess_card") {
            val args = call.args
            val topGuess = args["topGuess"]?.jsonPrimitive?.content
            val category = args["category"]?.jsonPrimitive?.content
            val confidence = args["confidence"]?.jsonPrimitive?.intOrNull
            val summary = args["summary"]?.jsonPrimitive?.content
            val cautionNote = args["cautionNote"]?.jsonPrimitive?.content
            val clarifyingQuestion = args["clarifyingQuestion"]?.jsonPrimitive?.content
            val hypotheses = (args["hypotheses"] as? JsonArray)?.take(3)?.mapNotNull { el ->
                val obj = runCatching { el.jsonObject }.getOrNull() ?: return@mapNotNull null
                Hypothesis(
                    name = obj["name"]?.jsonPrimitive?.content ?: "Candidate",
                    confidence = (obj["confidence"]?.jsonPrimitive?.intOrNull ?: 60).coerceIn(0, 100),
                    traits = obj["traits"]?.jsonPrimitive?.content ?: "",
                    distinguisher = obj["distinguisher"]?.jsonPrimitive?.content ?: ""
                )
            }
            onCardUpdate(
                topGuess,
                category,
                confidence,
                summary,
                cautionNote,
                clarifyingQuestion,
                hypotheses
            )
            return FunctionResponsePart(
                call.name,
                JsonObject(mapOf("updated" to JsonPrimitive(true)))
            )
        }
        return FunctionResponsePart(
            call.name,
            JsonObject(mapOf("ok" to JsonPrimitive(true)))
        )
    }

    private fun parseTriageJson(
        rawText: String,
        source: String,
        modelUsed: String,
        latencyMs: Long
    ): VisualTriageResult {
        val cleaned = rawText
            .removePrefix("```json")
            .removePrefix("```")
            .removeSuffix("```")
            .trim()

        return try {
            val json = JSONObject(cleaned)
            val arr = json.optJSONArray("hypotheses")
            val list = buildList {
                if (arr != null) {
                    for (i in 0 until min(3, arr.length())) {
                        val obj = arr.optJSONObject(i) ?: continue
                        add(
                            Hypothesis(
                                name = obj.optString("name", "Candidate"),
                                confidence = obj.optInt("confidence", 55).coerceIn(0, 100),
                                traits = obj.optString("traits", ""),
                                distinguisher = obj.optString("distinguisher", "")
                            )
                        )
                    }
                }
            }
            val topGuess = json.optString("topGuess", list.firstOrNull()?.name ?: "Mystery Object")
            val confidence = json.optInt("confidence", list.firstOrNull()?.confidence ?: 65).coerceIn(0, 100)
            VisualTriageResult(
                topGuess = topGuess,
                category = json.optString("category", "Field Observation"),
                confidence = confidence,
                summary = json.optString("summary", "Visual scan ready—tell me what detail stands out or snap closer."),
                cautionNote = json.optString("cautionNote", ""),
                hypotheses = list.ifEmpty {
                    listOf(Hypothesis(topGuess, confidence, "", "Primary match"))
                },
                clarifyingQuestion = json.optString(
                    "clarifyingQuestion",
                    "Can you describe any markings, texture, or size?"
                ),
                inferenceSource = source,
                modelUsed = modelUsed,
                latencyMs = latencyMs
            )
        } catch (_: Exception) {
            VisualTriageResult(
                topGuess = "Initial Visual Match",
                category = "Field Observation",
                confidence = 62,
                summary = cleaned.take(260).ifEmpty { "Visual scan completed." },
                cautionNote = "",
                hypotheses = listOf(Hypothesis("Initial Visual Match", 62, cleaned.take(120), "Observed")),
                clarifyingQuestion = "Tell me where you found it or show a closer angle.",
                inferenceSource = source,
                modelUsed = modelUsed,
                latencyMs = latencyMs
            )
        }
    }
}
