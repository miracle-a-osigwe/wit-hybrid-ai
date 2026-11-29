package com.wit.hybridai.data

enum class NavTab(val label: String) {
    DASHBOARD("Dashboard"),
    PLAYGROUND("Playground"),
    SETTINGS("Settings"),
    ACCOUNT("Account")
}

enum class LensId(
    val id: String,
    val label: String,
    val tagline: String,
    val promptFocus: String
) {
    QUICK(
        "quick",
        "Quick ID",
        "Everyday objects & mysteries",
        "Identify the object concisely, explain what it is used for, and highlight distinguishing visual cues."
    ),
    FIXIT(
        "fixit",
        "Fix-It",
        "Cables, parts & hardware",
        "Identify the hardware part, connector standard, sizing clues, compatibility, and safety or repair checks."
    ),
    NATURE(
        "nature",
        "Nature",
        "Plants, fungi & trail finds",
        "Identify species or specimen, list dangerous or toxic lookalikes explicitly in cautionNote, and suggest key field traits."
    ),
    LABEL(
        "label",
        "Label",
        "Labels, signs & artifacts",
        "Translate and explain markings, care symbols, ingredients/allergens, or cultural origin."
    );

    companion object {
        fun fromId(id: String?): LensId = entries.firstOrNull { it.id == id } ?: QUICK
    }
}

enum class InferencePreference(val title: String, val desc: String) {
    PREFER_ON_DEVICE(
        "Auto Hybrid",
        "Tries Gemini Nano on-device first; falls back automatically to Cloud on devices without AICore."
    ),
    ONLY_ON_DEVICE(
        "Private / Offline Only",
        "Strictly local execution + device TTS/STT. Never uploads images."
    ),
    PREFER_IN_CLOUD(
        "Cloud Priority",
        "Uses Cloud Gemini first; falls back locally when offline."
    )
}

enum class VoicePersona(val voiceName: String, val desc: String) {
    AOEDE("Aoede", "Warm conversational guide"),
    CHARON("Charon", "Calm, grounded technical tone"),
    FENRIR("Fenrir", "Energetic field partner"),
    KORE("Kore", "Crisp & articulate"),
    PUCK("Puck", "Upbeat & quick-witted")
}

enum class BackchannelStyle(val id: String, val label: String) {
    FREQUENT("frequent", "Lively Partner"),
    NATURAL("natural", "Natural Balanced"),
    CONCISE("concise", "Direct Field Mode")
}

data class Hypothesis(
    val name: String = "",
    val confidence: Int = 0,
    val traits: String = "",
    val distinguisher: String = ""
)

data class IdentificationRecord(
    val id: String = "",
    val uid: String = "",
    val lens: String = "quick",
    val imageDataUrl: String = "",
    val topGuess: String = "",
    val category: String = "",
    val confidence: Int = 0,
    val summary: String = "",
    val cautionNote: String = "",
    val hypotheses: List<Hypothesis> = emptyList(),
    val clarifyingQuestion: String = "",
    val inferenceSource: String = "in_cloud",
    val modelUsed: String = "",
    val latencyMs: Long = 0,
    val cloudVerified: Boolean = false,
    val needsCloudVerification: Boolean = false,
    val createdAt: Long = 0,
    val updatedAt: Long = 0
)

data class AppSettings(
    val inferencePreference: InferencePreference = InferencePreference.PREFER_ON_DEVICE,
    val defaultLens: LensId = LensId.QUICK,
    val voicePersona: VoicePersona = VoicePersona.AOEDE,
    val backchannelStyle: BackchannelStyle = BackchannelStyle.NATURAL
)

data class RemoteConfigState(
    val cloudModel: String = "gemini-3.8-flash",
    val liveModel: String = "gemini-3.1-flash-live-preview",
    val enableSearchGrounding: Boolean = true,
    val confidenceThreshold: Int = 75
)
