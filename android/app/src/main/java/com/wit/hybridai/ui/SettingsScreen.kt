package com.wit.hybridai.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wit.hybridai.data.AppSettings
import com.wit.hybridai.data.BackchannelStyle
import com.wit.hybridai.data.InferencePreference
import com.wit.hybridai.data.LensId
import com.wit.hybridai.data.RemoteConfigState
import com.wit.hybridai.data.VoicePersona
import com.wit.hybridai.ui.theme.WitCream
import com.wit.hybridai.ui.theme.WitForest
import com.wit.hybridai.ui.theme.WitMoss
import com.wit.hybridai.ui.theme.WitOatmeal
import com.wit.hybridai.ui.theme.WitSage
import com.wit.hybridai.ui.theme.WitSageSoft
import com.wit.hybridai.ui.theme.WitSand
import com.wit.hybridai.ui.theme.WitTerracotta
import com.wit.hybridai.ui.theme.WitTerracottaSoft

@Composable
fun SettingsScreen(
    settings: AppSettings,
    remoteConfig: RemoteConfigState,
    onUpdateSettings: (AppSettings) -> Unit,
    onRefreshRemoteConfig: () -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(WitOatmeal),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = WitCream,
                border = BorderStroke(1.dp, WitSand)
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Text("ENGINE & VOICE", color = WitSage, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Text("Settings", color = WitForest, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
                    Text(
                        "Configure Firebase AI Logic hybrid routing and your Gemini Live voice companion.",
                        color = WitMoss,
                        fontSize = 13.sp
                    )
                }
            }
        }

        item {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = WitCream,
                border = BorderStroke(1.dp, WitSand)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text("Hybrid Visual Inference Mode", fontWeight = FontWeight.Bold, color = WitForest)
                    InferencePreference.entries.forEach { mode ->
                        val active = settings.inferencePreference == mode
                        Surface(
                            onClick = { onUpdateSettings(settings.copy(inferencePreference = mode)) },
                            shape = RoundedCornerShape(16.dp),
                            color = if (active) WitSageSoft else WitOatmeal,
                            border = BorderStroke(1.dp, if (active) WitSage else WitSand),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text(mode.title, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = WitForest)
                                Text(mode.desc, fontSize = 12.sp, color = WitMoss)
                            }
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
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text("Gemini Live Voice Persona", fontWeight = FontWeight.Bold, color = WitForest)
                    VoicePersona.entries.forEach { persona ->
                        val active = settings.voicePersona == persona
                        Surface(
                            onClick = { onUpdateSettings(settings.copy(voicePersona = persona)) },
                            shape = RoundedCornerShape(14.dp),
                            color = if (active) WitTerracottaSoft else WitOatmeal,
                            border = BorderStroke(1.dp, if (active) WitTerracotta else WitSand),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(persona.voiceName, fontWeight = FontWeight.Bold, color = WitForest, fontSize = 13.sp)
                                Text(persona.desc, color = WitMoss, fontSize = 12.sp)
                            }
                        }
                    }

                    Spacer(Modifier.height(6.dp))
                    Text("Active Listening Backchannels", fontWeight = FontWeight.Bold, color = WitForest)
                    BackchannelStyle.entries.forEach { style ->
                        val active = settings.backchannelStyle == style
                        Surface(
                            onClick = { onUpdateSettings(settings.copy(backchannelStyle = style)) },
                            shape = RoundedCornerShape(14.dp),
                            color = if (active) WitSageSoft else WitOatmeal,
                            border = BorderStroke(1.dp, if (active) WitSage else WitSand),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                style.label,
                                modifier = Modifier.padding(12.dp),
                                fontWeight = FontWeight.SemiBold,
                                color = WitForest,
                                fontSize = 13.sp
                            )
                        }
                    }

                    Spacer(Modifier.height(6.dp))
                    Text("Default Context Lens", fontWeight = FontWeight.Bold, color = WitForest)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        LensId.entries.forEach { lens ->
                            val active = settings.defaultLens == lens
                            Surface(
                                onClick = { onUpdateSettings(settings.copy(defaultLens = lens)) },
                                shape = RoundedCornerShape(50),
                                color = if (active) WitSage else WitOatmeal,
                                border = BorderStroke(1.dp, if (active) WitSage else WitSand)
                            ) {
                                Text(
                                    lens.label,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                    color = if (active) WitCream else WitMoss,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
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
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text("Firebase Runtime Diagnostics", fontWeight = FontWeight.Bold, color = WitForest)
                    Text("Cloud Fallback Model: ${remoteConfig.cloudModel}", fontSize = 12.sp, color = WitSage, fontWeight = FontWeight.Bold)
                    Text("Live Voice Model: ${remoteConfig.liveModel}", fontSize = 12.sp, color = WitTerracotta, fontWeight = FontWeight.Bold)
                    Text("App Check: Debug / Play Integrity Provider Installed", fontSize = 12.sp, color = WitMoss)
                    Button(
                        onClick = onRefreshRemoteConfig,
                        colors = ButtonDefaults.buttonColors(containerColor = WitSage),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Text("Refresh Remote Config", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}
