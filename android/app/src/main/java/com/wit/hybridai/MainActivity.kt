package com.wit.hybridai

import android.content.Context
import android.graphics.BitmapFactory
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.util.Base64
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.firebase.auth.FirebaseUser
import com.wit.hybridai.ai.WitHybridEngine
import com.wit.hybridai.data.AppSettings
import com.wit.hybridai.data.IdentificationRecord
import com.wit.hybridai.data.LensId
import com.wit.hybridai.data.NavTab
import com.wit.hybridai.data.RemoteConfigState
import com.wit.hybridai.data.WitRepository
import com.wit.hybridai.ui.AccountScreen
import com.wit.hybridai.ui.DashboardScreen
import com.wit.hybridai.ui.PlaygroundScreen
import com.wit.hybridai.ui.SettingsScreen
import com.wit.hybridai.ui.theme.WitCream
import com.wit.hybridai.ui.theme.WitForest
import com.wit.hybridai.ui.theme.WitMoss
import com.wit.hybridai.ui.theme.WitOatmeal
import com.wit.hybridai.ui.theme.WitSage
import com.wit.hybridai.ui.theme.WitSageSoft
import com.wit.hybridai.ui.theme.WitTerracotta
import com.wit.hybridai.ui.theme.WitTerracottaSoft
import com.wit.hybridai.ui.theme.WitTheme
import kotlinx.coroutines.launch
import java.util.Locale

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            WitTheme {
                WitAppRoot()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WitAppRoot() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val repo = remember { WitRepository() }

    var activeTab by remember { mutableStateOf(NavTab.PLAYGROUND) }
    var user by remember { mutableStateOf<FirebaseUser?>(null) }
    var settings by remember { mutableStateOf(AppSettings()) }
    var remoteConfig by remember { mutableStateOf(RemoteConfigState()) }
    var records by remember { mutableStateOf<List<IdentificationRecord>>(emptyList()) }
    var selectedRecord by remember { mutableStateOf<IdentificationRecord?>(null) }
    var isOnline by remember { mutableStateOf(checkOnline(context)) }
    var liveActive by remember { mutableStateOf(false) }
    var verifyingPending by remember { mutableStateOf(false) }

    val tts = remember {
        var engine: TextToSpeech? = null
        engine = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                engine?.language = Locale.US
            }
        }
        engine
    }

    DisposableEffect(Unit) {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                isOnline = true
            }

            override fun onLost(network: Network) {
                isOnline = checkOnline(context)
            }
        }
        runCatching {
            cm.registerNetworkCallback(
                NetworkRequest.Builder().addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build(),
                cb
            )
        }
        onDispose {
            runCatching { cm.unregisterNetworkCallback(cb) }
            tts.stop()
            tts.shutdown()
        }
    }

    LaunchedEffect(Unit) {
        runCatching { user = repo.ensureSignedIn() }
        runCatching { remoteConfig = repo.refreshRemoteConfig() }
    }

    LaunchedEffect(user?.uid) {
        val uid = user?.uid ?: return@LaunchedEffect
        repo.observeFieldLog(uid).collect { list ->
            records = list
        }
    }

    val pendingCount = records.count { it.needsCloudVerification }

    Scaffold(
        containerColor = WitOatmeal,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = WitCream),
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Surface(shape = RoundedCornerShape(10.dp), color = WitSage) {
                            Text(
                                "WIT",
                                fontWeight = FontWeight.ExtraBold,
                                color = WitCream,
                                fontSize = 12.sp,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        Text("What Is This?", fontWeight = FontWeight.ExtraBold, color = WitForest, fontSize = 18.sp)
                        Spacer(Modifier.width(6.dp))
                        Surface(shape = RoundedCornerShape(50), color = WitSageSoft) {
                            Text(
                                "Hybrid",
                                color = WitSage,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                    }
                },
                actions = {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = if (liveActive) WitTerracottaSoft else if (isOnline) WitSageSoft else WitTerracottaSoft,
                        modifier = Modifier.padding(end = 12.dp)
                    ) {
                        Text(
                            text = when {
                                liveActive -> "Live Voice"
                                isOnline -> "Online · Hybrid"
                                else -> "Offline · Local"
                            },
                            color = if (liveActive || !isOnline) WitTerracotta else WitSage,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                        )
                    }
                }
            )
        },
        bottomBar = {
            // Thumb-accessible bottom navigation buttons on mobile
            NavigationBar(containerColor = WitCream) {
                NavTab.entries.forEach { tab ->
                    val icon = when (tab) {
                        NavTab.DASHBOARD -> Icons.Rounded.Dashboard
                        NavTab.PLAYGROUND -> Icons.Rounded.Mic
                        NavTab.SETTINGS -> Icons.Rounded.Settings
                        NavTab.ACCOUNT -> Icons.Rounded.Person
                    }
                    NavigationBarItem(
                        selected = activeTab == tab,
                        onClick = { activeTab = tab },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = if (tab == NavTab.PLAYGROUND) WitTerracotta else WitSage,
                            selectedTextColor = if (tab == NavTab.PLAYGROUND) WitTerracotta else WitSage,
                            indicatorColor = if (tab == NavTab.PLAYGROUND) WitTerracottaSoft else WitSageSoft,
                            unselectedIconColor = WitMoss,
                            unselectedTextColor = WitMoss
                        ),
                        icon = {
                            if (tab == NavTab.DASHBOARD && pendingCount > 0) {
                                BadgedBox(badge = { Badge(containerColor = WitTerracotta) { Text("$pendingCount") } }) {
                                    Icon(icon, contentDescription = tab.label)
                                }
                            } else {
                                Icon(icon, contentDescription = tab.label)
                            }
                        },
                        label = { Text(tab.label, fontSize = 11.sp, fontWeight = FontWeight.SemiBold) }
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            when (activeTab) {
                NavTab.PLAYGROUND -> PlaygroundScreen(
                    uid = user?.uid ?: "guest",
                    isOnline = isOnline,
                    settings = settings,
                    remoteConfig = remoteConfig,
                    activeRecord = selectedRecord,
                    onSaveRecord = { rec ->
                        if (user?.uid != null) {
                            repo.saveRecord(rec.copy(uid = user!!.uid))
                        }
                    },
                    onSpeakText = { text ->
                        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "wit_tts")
                    },
                    onLiveStateChange = { liveActive = it }
                )

                NavTab.DASHBOARD -> DashboardScreen(
                    records = records,
                    isOnline = isOnline,
                    verifyingPending = verifyingPending,
                    onVerifyPending = {
                        val uid = user?.uid ?: return@DashboardScreen
                        verifyingPending = true
                        scope.launch {
                            runCatching {
                                records.filter { it.needsCloudVerification }.forEach { item ->
                                    val b64 = item.imageDataUrl.substringAfter("base64,", "")
                                    val bytes = Base64.decode(b64, Base64.DEFAULT)
                                    val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return@forEach
                                    val verified = WitHybridEngine.runCloudDeepVerify(
                                        bitmap = bmp,
                                        lens = LensId.fromId(item.lens),
                                        currentGuess = item.topGuess,
                                        remoteConfig = remoteConfig
                                    )
                                    repo.saveRecord(
                                        item.copy(
                                            uid = uid,
                                            summary = verified.summary,
                                            confidence = maxOf(item.confidence, verified.confidence),
                                            cloudVerified = true,
                                            needsCloudVerification = false,
                                            inferenceSource = "in_cloud",
                                            modelUsed = remoteConfig.cloudModel,
                                            latencyMs = verified.latencyMs,
                                            updatedAt = System.currentTimeMillis()
                                        )
                                    )
                                }
                            }
                            verifyingPending = false
                        }
                    },
                    onOpenInPlayground = { rec ->
                        selectedRecord = rec
                        activeTab = NavTab.PLAYGROUND
                    },
                    onSpeakSummary = { text ->
                        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "wit_dash_tts")
                    },
                    onDeleteRecord = { id ->
                        val uid = user?.uid ?: return@DashboardScreen
                        scope.launch { runCatching { repo.deleteRecord(uid, id) } }
                    },
                    onStartNewSnap = {
                        selectedRecord = null
                        activeTab = NavTab.PLAYGROUND
                    }
                )

                NavTab.SETTINGS -> SettingsScreen(
                    settings = settings,
                    remoteConfig = remoteConfig,
                    onUpdateSettings = { settings = it },
                    onRefreshRemoteConfig = {
                        scope.launch {
                            remoteConfig = repo.refreshRemoteConfig()
                        }
                    }
                )

                NavTab.ACCOUNT -> AccountScreen(
                    user = user,
                    onLinkOrSignUp = { email, pass, done ->
                        scope.launch {
                            runCatching { user = repo.linkOrSignUpEmail(email, pass) }
                                .onSuccess { done(null) }
                                .onFailure { done(it.localizedMessage) }
                        }
                    },
                    onSignIn = { email, pass, done ->
                        scope.launch {
                            runCatching { user = repo.signInEmail(email, pass) }
                                .onSuccess { done(null) }
                                .onFailure { done(it.localizedMessage) }
                        }
                    },
                    onSignOut = {
                        scope.launch {
                            runCatching { user = repo.signOutToGuest() }
                        }
                    }
                )
            }
        }
    }
}

private fun checkOnline(context: Context): Boolean {
    val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val net = cm.activeNetwork ?: return false
    val caps = cm.getNetworkCapabilities(net) ?: return false
    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
}
