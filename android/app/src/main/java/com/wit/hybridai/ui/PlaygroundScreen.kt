package com.wit.hybridai.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.speech.RecognizerIntent
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Cloud
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Memory
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.google.firebase.ai.type.LiveSession
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.content
import com.wit.hybridai.ai.VisualTriageResult
import com.wit.hybridai.ai.WitHybridEngine
import com.wit.hybridai.data.AppSettings
import com.wit.hybridai.data.Hypothesis
import com.wit.hybridai.data.IdentificationRecord
import com.wit.hybridai.data.InferencePreference
import com.wit.hybridai.data.LensId
import com.wit.hybridai.data.RemoteConfigState
import com.wit.hybridai.ui.theme.WitCream
import com.wit.hybridai.ui.theme.WitForest
import com.wit.hybridai.ui.theme.WitMoss
import com.wit.hybridai.ui.theme.WitOatmeal
import com.wit.hybridai.ui.theme.WitSage
import com.wit.hybridai.ui.theme.WitSageSoft
import com.wit.hybridai.ui.theme.WitSand
import com.wit.hybridai.ui.theme.WitTerracotta
import com.wit.hybridai.ui.theme.WitTerracottaSoft
import kotlinx.coroutines.launch
import java.util.UUID

@OptIn(PublicPreviewAPI::class)
@Composable
fun PlaygroundScreen(
    uid: String,
    isOnline: Boolean,
    settings: AppSettings,
    remoteConfig: RemoteConfigState,
    activeRecord: IdentificationRecord?,
    onSaveRecord: suspend (IdentificationRecord) -> Unit,
    onSpeakText: (String) -> Unit,
    onLiveStateChange: (Boolean) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var lens by remember { mutableStateOf(settings.defaultLens) }
    var currentBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var recordId by remember { mutableStateOf(UUID.randomUUID().toString()) }
    var createdAt by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var triage by remember { mutableStateOf<VisualTriageResult?>(null) }

    var scanning by remember { mutableStateOf(false) }
    var scanToken by remember { mutableLongStateOf(0L) }
    var liveUpdatedScanToken by remember { mutableLongStateOf(0L) }
    var verifyingCloud by remember { mutableStateOf(false) }
    var liveSession by remember { mutableStateOf<LiveSession?>(null) }
    var liveActive by remember { mutableStateOf(false) }
    var voiceStatus by remember { mutableStateOf("Snap or upload a photo to talk") }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    var showCamera by remember { mutableStateOf(false) }
    var cameraFollowUp by remember { mutableStateOf(false) }
    var uploadFollowUp by remember { mutableStateOf(false) }

    LaunchedEffect(activeRecord?.id) {
        val rec = activeRecord ?: return@LaunchedEffect
        recordId = rec.id
        createdAt = rec.createdAt
        lens = LensId.fromId(rec.lens)
        val b64 = rec.imageDataUrl.substringAfter("base64,", "")
        if (b64.isNotBlank()) {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            currentBitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        }
        triage = VisualTriageResult(
            topGuess = rec.topGuess,
            category = rec.category,
            confidence = rec.confidence,
            summary = rec.summary,
            cautionNote = rec.cautionNote,
            hypotheses = rec.hypotheses,
            clarifyingQuestion = rec.clarifyingQuestion,
            inferenceSource = rec.inferenceSource,
            modelUsed = rec.modelUsed,
            latencyMs = rec.latencyMs
        )
    }

    DisposableEffect(Unit) {
        onDispose {
            scope.launch {
                runCatching { liveSession?.close() }
                onLiveStateChange(false)
            }
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        if (grants[Manifest.permission.CAMERA] == true) {
            showCamera = true
        } else {
            errorMessage = "Camera permission is needed to snap photos."
        }
    }

    val audioPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (!granted) {
            errorMessage = "Microphone permission is required for Gemini Live voice."
        }
    }

    fun persist(result: VisualTriageResult, bmp: Bitmap, id: String, created: Long) {
        scope.launch {
            onSaveRecord(
                IdentificationRecord(
                    id = id,
                    uid = uid,
                    lens = lens.id,
                    imageDataUrl = WitHybridEngine.bitmapToDataUrl(bmp),
                    topGuess = result.topGuess,
                    category = result.category,
                    confidence = result.confidence,
                    summary = result.summary,
                    cautionNote = result.cautionNote,
                    hypotheses = result.hypotheses,
                    clarifyingQuestion = result.clarifyingQuestion,
                    inferenceSource = result.inferenceSource,
                    modelUsed = result.modelUsed,
                    latencyMs = result.latencyMs,
                    cloudVerified = result.inferenceSource == "in_cloud",
                    needsCloudVerification = result.inferenceSource == "on_device",
                    createdAt = created,
                    updatedAt = System.currentTimeMillis()
                )
            )
        }
    }

    fun startLiveVoice(
        bmp: Bitmap,
        initial: VisualTriageResult?,
        id: String,
        created: Long,
        token: Long = scanToken
    ) {
        val greetingCue = "Hi! ${WitHybridEngine.getTimeOfDayGreeting()} — I've got your photo. While I take a close look, where did you spot this?"
        val offlineOrLocal = !isOnline || settings.inferencePreference == InferencePreference.ONLY_ON_DEVICE
        if (offlineOrLocal) {
            voiceStatus = "Offline Voice Mode (Device TTS)"
            if (initial != null) {
                onSpeakText("${initial.topGuess}, ${initial.confidence} percent. ${initial.summary} ${initial.clarifyingQuestion}")
            } else {
                onSpeakText(greetingCue)
            }
            return
        }

        val hasMic = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasMic) {
            audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
            if (initial != null) {
                onSpeakText("${initial.topGuess}. ${initial.summary}")
            } else {
                onSpeakText(greetingCue)
            }
            return
        }

        scope.launch {
            runCatching {
                liveSession?.close()
                voiceStatus = "Connecting Gemini Live voice..."
                val session = WitHybridEngine.connectLiveVoiceSession(
                    bitmap = bmp,
                    lens = lens,
                    voicePersona = settings.voicePersona,
                    backchannelStyle = settings.backchannelStyle,
                    remoteConfig = remoteConfig,
                    initialTriage = initial,
                    onCardUpdate = { topGuess, category, conf, summary, caution, question, hyps ->
                        liveUpdatedScanToken = token
                        if (scanToken == token) {
                            scanning = false
                        }
                        val prev = triage ?: VisualTriageResult(
                            topGuess = "Inspecting Item",
                            category = "Field Observation",
                            confidence = 65,
                            summary = "Observing your photo in real time.",
                            cautionNote = "",
                            hypotheses = emptyList(),
                            clarifyingQuestion = "Where did you spot this?",
                            inferenceSource = "in_cloud",
                            modelUsed = remoteConfig.liveModel,
                            latencyMs = 0L
                        )
                        val updated = prev.copy(
                            topGuess = topGuess ?: prev.topGuess,
                            category = category ?: prev.category,
                            confidence = conf ?: prev.confidence,
                            summary = summary ?: prev.summary,
                            cautionNote = caution ?: prev.cautionNote,
                            clarifyingQuestion = question ?: prev.clarifyingQuestion,
                            hypotheses = hyps?.ifEmpty { prev.hypotheses } ?: prev.hypotheses
                        )
                        triage = updated
                        persist(updated, bmp, id, created)
                    }
                )
                liveSession = session
                liveActive = true
                onLiveStateChange(true)
                voiceStatus = "Live voice active — speak naturally"
                val latest = triage
                if (initial == null && latest != null) {
                    runCatching {
                        session.send(
                            content {
                                text(
                                    "Quick visual triage finished: top guess is \"${latest.topGuess}\" (${latest.confidence}%). " +
                                        "Summary: ${latest.summary}. Weave this naturally into your next reply and ask: \"${latest.clarifyingQuestion}\"."
                                )
                            }
                        )
                    }
                }
            }.onFailure { err ->
                errorMessage = err.localizedMessage ?: "Live voice handshake error"
                voiceStatus = "Voice standby — tap mic to retry"
                if (initial != null) {
                    onSpeakText("${initial.topGuess}. ${initial.summary} ${initial.clarifyingQuestion}")
                }
            }
        }
    }

    fun processPrimaryBitmap(bmp: Bitmap) {
        val token = scanToken + 1L
        scanToken = token
        errorMessage = null
        scanning = true
        triage = null
        currentBitmap = bmp
        val newId = UUID.randomUUID().toString()
        val now = System.currentTimeMillis()
        recordId = newId
        createdAt = now

        // Engage the user immediately via voice while Stage 1 triage runs in parallel
        startLiveVoice(bmp, null, newId, now, token)

        scope.launch {
            try {
                val res = WitHybridEngine.runHybridVisualTriage(
                    bitmap = bmp,
                    lens = lens,
                    preference = settings.inferencePreference,
                    remoteConfig = remoteConfig
                )
                if (scanToken != token) return@launch
                if (liveUpdatedScanToken != token) {
                    triage = res
                }
                scanning = false
                persist(res, bmp, newId, now)

                val session = liveSession
                if (liveActive && session != null) {
                    runCatching {
                        session.send(
                            content {
                                text(
                                    "Quick visual triage finished: top guess is \"${res.topGuess}\" (${res.confidence}%). " +
                                        "Summary: ${res.summary}. Weave this naturally into your next reply and ask: \"${res.clarifyingQuestion}\"."
                                )
                            }
                        )
                    }
                } else if (!isOnline || settings.inferencePreference == InferencePreference.ONLY_ON_DEVICE) {
                    onSpeakText("${res.topGuess}, ${res.confidence} percent. ${res.summary} ${res.clarifyingQuestion}")
                }
            } catch (err: Throwable) {
                if (scanToken == token && !liveActive && liveUpdatedScanToken != token) {
                    errorMessage = err.localizedMessage ?: "Failed to analyze photo."
                }
            } finally {
                if (scanToken == token) {
                    scanning = false
                }
            }
        }
    }

    fun processFollowUpBitmap(bmp: Bitmap) {
        errorMessage = null
        currentBitmap = bmp
        val session = liveSession
        if (liveActive && session != null) {
            scope.launch {
                runCatching {
                    voiceStatus = "Sending closer angle..."
                    val scaled = WitHybridEngine.scaleBitmap(bmp, 1024)
                    session.send(
                        content {
                            image(scaled)
                            text("Here is a closer follow-up angle of the same object. Refine your guess card and react naturally.")
                        }
                    )
                    voiceStatus = "Live voice active — speak naturally"
                }.onFailure { err ->
                    errorMessage = err.localizedMessage
                }
            }
        } else {
            scanning = true
            scope.launch {
                runCatching {
                    val res = WitHybridEngine.runHybridVisualTriage(
                        bitmap = bmp,
                        lens = lens,
                        preference = settings.inferencePreference,
                        remoteConfig = remoteConfig,
                        spokenClue = triage?.let { "Refining previous guess: ${it.topGuess}" }
                    )
                    triage = res
                    persist(res, bmp, recordId, createdAt)
                    onSpeakText("Updated guess: ${res.topGuess}. ${res.summary}")
                }.onFailure { err ->
                    errorMessage = err.localizedMessage
                }
                scanning = false
            }
        }
    }

    val photoPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri: Uri? ->
        if (uri != null) {
            val bmp = runCatching {
                context.contentResolver.openInputStream(uri)?.use { stream ->
                    BitmapFactory.decodeStream(stream)
                }
            }.getOrNull()
            if (bmp != null) {
                if (uploadFollowUp) processFollowUpBitmap(bmp) else processPrimaryBitmap(bmp)
            }
        }
    }

    val offlineVoiceLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { res ->
        val spoken = res.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
        val bmp = currentBitmap
        if (!spoken.isNullOrBlank() && bmp != null) {
            voiceStatus = "Heard: \"$spoken\""
            scanning = true
            scope.launch {
                runCatching {
                    val updated = WitHybridEngine.runHybridVisualTriage(
                        bitmap = bmp,
                        lens = lens,
                        preference = settings.inferencePreference,
                        remoteConfig = remoteConfig,
                        spokenClue = spoken
                    )
                    triage = updated
                    persist(updated, bmp, recordId, createdAt)
                    onSpeakText("${updated.topGuess}. ${updated.summary}")
                }.onFailure { err ->
                    errorMessage = err.localizedMessage
                }
                scanning = false
            }
        }
    }

    fun openCamera(followUp: Boolean) {
        cameraFollowUp = followUp
        val hasCam = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
        if (hasCam) {
            showCamera = true
        } else {
            permissionLauncher.launch(
                arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
            )
        }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(WitOatmeal),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(LensId.entries) { item ->
                    FilterChip(
                        selected = lens == item,
                        onClick = { lens = item },
                        label = { Text(item.label, fontWeight = FontWeight.Bold) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = WitSage,
                            selectedLabelColor = WitCream
                        )
                    )
                }
            }
        }

        if (errorMessage != null) {
            item {
                WitErrorCard(
                    rawError = errorMessage!!,
                    onDismiss = { errorMessage = null },
                    onRetry = currentBitmap?.let { bmp ->
                        {
                            errorMessage = null
                            startLiveVoice(bmp, triage, recordId, createdAt)
                        }
                    }
                )
            }
        }

        item {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = WitCream,
                border = BorderStroke(1.dp, WitSand)
            ) {
                Column {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(210.dp)
                            .background(WitOatmeal),
                        contentAlignment = Alignment.Center
                    ) {
                        val bmp = currentBitmap
                        if (bmp != null) {
                            Image(
                                bitmap = bmp.asImageBitmap(),
                                contentDescription = "Captured object",
                                contentScale = ContentScale.Fit,
                                modifier = Modifier.fillMaxSize()
                            )
                        } else {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Icon(Icons.Rounded.CameraAlt, contentDescription = null, tint = WitSage, modifier = Modifier.size(36.dp))
                                Spacer(Modifier.height(8.dp))
                                Text("Snap or upload anything", fontWeight = FontWeight.Bold, color = WitForest)
                                Text("Zero typing — strictly voice-first", fontSize = 12.sp, color = WitMoss)
                            }
                        }

                        if (scanning) {
                            if (liveActive) {
                                Surface(
                                    modifier = Modifier
                                        .align(Alignment.BottomEnd)
                                        .padding(10.dp),
                                    shape = CircleShape,
                                    color = WitForest.copy(alpha = 0.85f)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        CircularProgressIndicator(
                                            color = WitCream,
                                            strokeWidth = 2.dp,
                                            modifier = Modifier.size(14.dp)
                                        )
                                        Text(
                                            "Running Hybrid Triage...",
                                            color = WitCream,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 11.sp
                                        )
                                    }
                                }
                            } else {
                                Box(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .background(WitForest.copy(alpha = 0.55f)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        CircularProgressIndicator(color = WitCream)
                                        Spacer(Modifier.height(8.dp))
                                        Text("Running Hybrid Triage...", color = WitCream, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                    }
                                }
                            }
                        }
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Button(
                            onClick = { openCamera(followUp = false) },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(containerColor = WitTerracotta),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Icon(Icons.Rounded.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Snap & Send", fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(
                            onClick = {
                                uploadFollowUp = false
                                photoPicker.launch(
                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                )
                            },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(1.dp, WitSand)
                        ) {
                            Icon(Icons.Rounded.Image, contentDescription = null, tint = WitSage, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Upload", color = WitForest, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        item {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = WitCream,
                border = BorderStroke(1.dp, WitSand)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("GEMINI LIVE VOICE ENGINE", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = WitTerracotta)
                            Text(voiceStatus, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = WitForest)
                            Text(
                                "Voice: ${settings.voicePersona.voiceName} · ${settings.backchannelStyle.label}",
                                fontSize = 12.sp,
                                color = WitMoss
                            )
                        }
                        Surface(
                            shape = CircleShape,
                            color = if (liveActive) WitTerracotta else WitSage,
                            modifier = Modifier.size(56.dp),
                            onClick = {
                                val bmp = currentBitmap
                                if (bmp == null) {
                                    errorMessage = "Snap or upload an image first."
                                    return@Surface
                                }
                                val offlineOrLocal = !isOnline || settings.inferencePreference == InferencePreference.ONLY_ON_DEVICE
                                if (offlineOrLocal) {
                                    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                                        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                                        putExtra(RecognizerIntent.EXTRA_PROMPT, "Describe what you see...")
                                    }
                                    runCatching { offlineVoiceLauncher.launch(intent) }
                                } else if (liveActive) {
                                    scope.launch {
                                        runCatching { liveSession?.close() }
                                        liveSession = null
                                        liveActive = false
                                        onLiveStateChange(false)
                                        voiceStatus = "Live voice paused — tap mic to resume"
                                    }
                                } else {
                                    startLiveVoice(bmp, triage, recordId, createdAt)
                                }
                            }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    if (liveActive) Icons.Rounded.MicOff else Icons.Rounded.Mic,
                                    contentDescription = "Voice toggle",
                                    tint = WitCream
                                )
                            }
                        }
                    }

                    if (currentBitmap != null) {
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = { openCamera(followUp = true) },
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, WitSage),
                                colors = ButtonDefaults.outlinedButtonColors(containerColor = WitSageSoft)
                            ) {
                                Text("Show Closer Angle", fontSize = 12.sp, color = WitSage, fontWeight = FontWeight.Bold)
                            }
                            OutlinedButton(
                                onClick = {
                                    uploadFollowUp = true
                                    photoPicker.launch(
                                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                    )
                                },
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, WitSand)
                            ) {
                                Text("2nd Upload", fontSize = 12.sp, color = WitForest, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }

        val currentTriage = triage
        if (currentTriage != null) {
            item {
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = WitCream,
                    border = BorderStroke(1.dp, WitSand)
                ) {
                    Column(modifier = Modifier.padding(18.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Surface(
                                shape = RoundedCornerShape(50),
                                color = if (currentTriage.inferenceSource == "on_device") WitSage else WitTerracotta
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        if (currentTriage.inferenceSource == "on_device") Icons.Rounded.Memory else Icons.Rounded.Cloud,
                                        contentDescription = null,
                                        tint = WitCream,
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Spacer(Modifier.width(4.dp))
                                    Text(
                                        if (currentTriage.inferenceSource == "on_device") {
                                            "On-Device Nano · ${currentTriage.latencyMs}ms"
                                        } else {
                                            "Cloud (${currentTriage.modelUsed}) · ${currentTriage.latencyMs}ms"
                                        },
                                        color = WitCream,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                            OutlinedButton(
                                onClick = { onSpeakText("${currentTriage.topGuess}. ${currentTriage.summary}") },
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Icon(Icons.Rounded.VolumeUp, contentDescription = null, modifier = Modifier.size(15.dp), tint = WitSage)
                                Spacer(Modifier.width(4.dp))
                                Text("Replay", fontSize = 11.sp, color = WitForest)
                            }
                        }

                        Spacer(Modifier.height(10.dp))
                        Text(currentTriage.category.uppercase(), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = WitMoss)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Bottom
                        ) {
                            Text(
                                currentTriage.topGuess,
                                fontSize = 22.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = WitForest,
                                modifier = Modifier.weight(1f)
                            )
                            Text(
                                "${currentTriage.confidence}%",
                                fontSize = 22.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = WitSage
                            )
                        }

                        Spacer(Modifier.height(8.dp))
                        Text(currentTriage.summary, fontSize = 14.sp, color = WitForest)

                        if (currentTriage.cautionNote.isNotBlank()) {
                            Spacer(Modifier.height(10.dp))
                            Surface(shape = RoundedCornerShape(14.dp), color = WitTerracottaSoft) {
                                Row(modifier = Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Rounded.WarningAmber, contentDescription = null, tint = WitTerracotta, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text(currentTriage.cautionNote, fontSize = 12.sp, color = WitTerracotta, fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }

                        if (currentTriage.clarifyingQuestion.isNotBlank()) {
                            Spacer(Modifier.height(10.dp))
                            Surface(shape = RoundedCornerShape(14.dp), color = WitOatmeal) {
                                Column(modifier = Modifier.fillMaxWidth().padding(10.dp)) {
                                    Text("ASKED OUT LOUD", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = WitSage)
                                    Text("“${currentTriage.clarifyingQuestion}”", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = WitForest)
                                }
                            }
                        }

                        Spacer(Modifier.height(12.dp))
                        Button(
                            onClick = {
                                val bmp = currentBitmap ?: return@Button
                                verifyingCloud = true
                                scope.launch {
                                    runCatching {
                                        val verified = WitHybridEngine.runCloudDeepVerify(
                                            bitmap = bmp,
                                            lens = lens,
                                            currentGuess = currentTriage.topGuess,
                                            remoteConfig = remoteConfig
                                        )
                                        val next = currentTriage.copy(
                                            summary = verified.summary,
                                            confidence = maxOf(currentTriage.confidence, verified.confidence),
                                            inferenceSource = "in_cloud",
                                            modelUsed = remoteConfig.cloudModel,
                                            latencyMs = verified.latencyMs
                                        )
                                        triage = next
                                        persist(next, bmp, recordId, createdAt)
                                        val session = liveSession
                                        if (liveActive && session != null) {
                                            session.send(
                                                content {
                                                    text("Cloud Search Grounding confirmed: ${verified.summary}. Summarize this briefly in voice.")
                                                }
                                            )
                                        } else {
                                            onSpeakText(verified.summary)
                                        }
                                    }.onFailure { err ->
                                        errorMessage = err.localizedMessage
                                    }
                                    verifyingCloud = false
                                }
                            },
                            enabled = isOnline && !verifyingCloud,
                            colors = ButtonDefaults.buttonColors(containerColor = WitSage),
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Rounded.CheckCircle, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                if (verifyingCloud) "Verifying with Google Search..." else "Lock & Verify in Cloud (Search Grounding)",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }

            item {
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = WitCream,
                    border = BorderStroke(1.dp, WitSand)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Top Ranked Hypotheses", fontWeight = FontWeight.ExtraBold, color = WitForest)
                        currentTriage.hypotheses.forEachIndexed { idx, hyp ->
                            HypothesisRow(idx, hyp)
                        }
                    }
                }
            }
        }
    }

    if (showCamera) {
        CameraCaptureDialog(
            onDismiss = { showCamera = false },
            onCaptured = { bmp ->
                if (cameraFollowUp) processFollowUpBitmap(bmp) else processPrimaryBitmap(bmp)
            }
        )
    }
}

@Composable
private fun WitErrorCard(
    rawError: String,
    onDismiss: () -> Unit,
    onRetry: (() -> Unit)?
) {
    var showDetails by remember { mutableStateOf(false) }
    val lower = rawError.lowercase()
    val (title, friendly) = when {
        "permission" in lower || "403" in lower || "access" in lower ->
            "AI Service Access Blocked" to "Could not authorize this AI request. Wait a moment if APIs were just enabled, or check App Check settings."
        "response" in lower || "handshake" in lower || "websocket" in lower || "session" in lower ->
            "Live Voice Stream Interrupted" to "The Gemini Live voice connection dropped. Your visual guess cards are still saved—tap Retry Voice."
        "camera" in lower || "microphone" in lower || "audio" in lower ->
            "Camera or Mic Permission Needed" to "Allow Camera & Microphone access in Android Settings to use Snap & Live Voice."
        "network" in lower || "offline" in lower || "unable to resolve" in lower ->
            "Connection Unavailable" to "Check your internet connection or switch to Private / Offline Mode in Settings."
        else ->
            "Something Went Wrong" to "WIT hit an unexpected snag. Tap Retry or snap another photo."
    }

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = WitTerracottaSoft,
        border = BorderStroke(1.dp, WitTerracotta.copy(alpha = 0.4f))
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.WarningAmber, contentDescription = null, tint = WitTerracotta, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(title, fontWeight = FontWeight.ExtraBold, color = WitForest, fontSize = 14.sp)
            }
            Spacer(Modifier.height(4.dp))
            Text(friendly, fontSize = 12.sp, color = WitForest)
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (onRetry != null) {
                    Button(
                        onClick = onRetry,
                        colors = ButtonDefaults.buttonColors(containerColor = WitTerracotta),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text("Retry Voice", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }
                OutlinedButton(
                    onClick = { showDetails = !showDetails },
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, WitTerracotta.copy(alpha = 0.35f))
                ) {
                    Text(if (showDetails) "Hide Details" else "Details", fontSize = 11.sp, color = WitForest)
                }
                OutlinedButton(
                    onClick = onDismiss,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, WitSand)
                ) {
                    Text("Dismiss", fontSize = 11.sp, color = WitMoss)
                }
            }
            if (showDetails) {
                Spacer(Modifier.height(8.dp))
                Surface(shape = RoundedCornerShape(10.dp), color = WitForest) {
                    Text(
                        rawError,
                        color = WitCream,
                        fontSize = 11.sp,
                        modifier = Modifier.fillMaxWidth().padding(10.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun HypothesisRow(index: Int, hyp: Hypothesis) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = WitOatmeal,
        border = BorderStroke(1.dp, WitSand)
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("#${index + 1} · ${hyp.name}", fontWeight = FontWeight.Bold, color = WitForest, fontSize = 14.sp)
                Text("${hyp.confidence}%", fontWeight = FontWeight.ExtraBold, color = WitSage, fontSize = 13.sp)
            }
            Spacer(Modifier.height(6.dp))
            LinearProgressIndicator(
                progress = { hyp.confidence / 100f },
                color = if (index == 0) WitSage else WitTerracotta,
                trackColor = WitSand,
                modifier = Modifier.fillMaxWidth().height(7.dp)
            )
            if (hyp.traits.isNotBlank() || hyp.distinguisher.isNotBlank()) {
                Spacer(Modifier.height(6.dp))
                Text(
                    buildString {
                        append(hyp.traits)
                        if (hyp.distinguisher.isNotBlank()) {
                            if (isNotEmpty()) append(" · ")
                            append("Cue: ${hyp.distinguisher}")
                        }
                    },
                    fontSize = 12.sp,
                    color = WitMoss
                )
            }
        }
    }
}
