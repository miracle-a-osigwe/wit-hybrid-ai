package com.wit.hybridai.ui

import android.graphics.BitmapFactory
import android.util.Base64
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Cloud
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Memory
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wit.hybridai.data.IdentificationRecord
import com.wit.hybridai.data.LensId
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
fun DashboardScreen(
    records: List<IdentificationRecord>,
    isOnline: Boolean,
    verifyingPending: Boolean,
    onVerifyPending: () -> Unit,
    onOpenInPlayground: (IdentificationRecord) -> Unit,
    onSpeakSummary: (String) -> Unit,
    onDeleteRecord: (String) -> Unit,
    onStartNewSnap: () -> Unit
) {
    var selectedLens by remember { mutableStateOf<String>("all") }
    val pendingCount = records.count { it.needsCloudVerification }
    val onDeviceCount = records.count { it.inferenceSource == "on_device" }
    val avgLatency = if (records.isNotEmpty()) records.map { it.latencyMs }.average().toInt() else 0

    val filtered = if (selectedLens == "all") {
        records
    } else {
        records.filter { it.lens == selectedLens }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(WitOatmeal),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = WitCream,
                border = BorderStroke(1.dp, WitSand)
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Text(
                        text = "Field Log · Synced Across Web & Android",
                        color = WitSage,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Hybrid Discovery Dashboard",
                        color = WitForest,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StatTile("Scans", "${records.size}", WitForest, Modifier.weight(1f))
                        StatTile("On-Device", "$onDeviceCount", WitSage, Modifier.weight(1f))
                        StatTile("Pending", "$pendingCount", WitTerracotta, Modifier.weight(1f))
                        StatTile("Avg ms", if (avgLatency > 0) "$avgLatency" else "—", WitForest, Modifier.weight(1f))
                    }
                }
            }
        }

        if (pendingCount > 0) {
            item {
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = WitTerracottaSoft,
                    border = BorderStroke(1.dp, WitTerracotta.copy(alpha = 0.35f))
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "$pendingCount offline scan(s) ready",
                                fontWeight = FontWeight.Bold,
                                color = WitForest,
                                fontSize = 14.sp
                            )
                            Text(
                                text = "Verify local drafts in Cloud with Search Grounding.",
                                color = WitMoss,
                                fontSize = 12.sp
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        Button(
                            onClick = onVerifyPending,
                            enabled = isOnline && !verifyingPending,
                            colors = ButtonDefaults.buttonColors(containerColor = WitTerracotta),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(if (verifyingPending) "..." else "Verify", fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                item {
                    FilterChip(
                        selected = selectedLens == "all",
                        onClick = { selectedLens = "all" },
                        label = { Text("All (${records.size})") },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = WitSage,
                            selectedLabelColor = WitCream
                        )
                    )
                }
                items(LensId.entries) { lens ->
                    FilterChip(
                        selected = selectedLens == lens.id,
                        onClick = { selectedLens = lens.id },
                        label = { Text(lens.label) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = WitSage,
                            selectedLabelColor = WitCream
                        )
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = WitCream,
                    border = BorderStroke(1.dp, WitSand)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = "No discoveries yet",
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp,
                            color = WitForest
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = "Open the Voice Playground to snap or upload anything and talk through it hands-free.",
                            fontSize = 13.sp,
                            color = WitMoss
                        )
                        Spacer(Modifier.height(14.dp))
                        Button(
                            onClick = onStartNewSnap,
                            colors = ButtonDefaults.buttonColors(containerColor = WitTerracotta),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Icon(Icons.Rounded.Mic, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("Open Playground")
                        }
                    }
                }
            }
        } else {
            items(filtered, key = { it.id }) { item ->
                DiscoveryCard(
                    record = item,
                    onDiscuss = { onOpenInPlayground(item) },
                    onSpeak = {
                        onSpeakSummary("${item.topGuess}. ${item.summary}")
                    },
                    onDelete = { onDeleteRecord(item.id) }
                )
            }
        }
    }
}

@Composable
private fun StatTile(label: String, value: String, color: androidx.compose.ui.graphics.Color, modifier: Modifier) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        color = WitOatmeal,
        border = BorderStroke(1.dp, WitSand)
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Text(label, fontSize = 11.sp, color = WitMoss, fontWeight = FontWeight.SemiBold)
            Text(value, fontSize = 18.sp, color = color, fontWeight = FontWeight.ExtraBold)
        }
    }
}

@Composable
private fun DiscoveryCard(
    record: IdentificationRecord,
    onDiscuss: () -> Unit,
    onSpeak: () -> Unit,
    onDelete: () -> Unit
) {
    val thumbBitmap = remember(record.imageDataUrl) {
        val b64 = record.imageDataUrl.substringAfter("base64,", "")
        if (b64.isBlank()) null
        else runCatching {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
        }.getOrNull()
    }

    Surface(
        shape = RoundedCornerShape(24.dp),
        color = WitCream,
        border = BorderStroke(1.dp, WitSand)
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(170.dp)
                    .background(WitOatmeal)
            ) {
                if (thumbBitmap != null) {
                    Image(
                        bitmap = thumbBitmap,
                        contentDescription = record.topGuess,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = if (record.inferenceSource == "on_device") WitSage else WitTerracotta
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                if (record.inferenceSource == "on_device") Icons.Rounded.Memory else Icons.Rounded.Cloud,
                                contentDescription = null,
                                tint = WitCream,
                                modifier = Modifier.size(13.dp)
                            )
                            Spacer(Modifier.width(4.dp))
                            Text(
                                if (record.inferenceSource == "on_device") "On-Device" else "Cloud",
                                color = WitCream,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                    Surface(shape = RoundedCornerShape(50), color = WitForest.copy(alpha = 0.85f)) {
                        Text(
                            "${record.confidence}% match",
                            color = WitCream,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                        )
                    }
                }
            }

            Column(modifier = Modifier.padding(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        LensId.fromId(record.lens).label,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = WitMoss
                    )
                    Text("${record.latencyMs} ms", fontSize = 11.sp, color = WitMoss)
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    record.topGuess,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = WitForest
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    record.summary,
                    fontSize = 13.sp,
                    color = WitMoss,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )

                if (record.cautionNote.isNotBlank()) {
                    Spacer(Modifier.height(8.dp))
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = WitTerracottaSoft
                    ) {
                        Row(
                            modifier = Modifier.padding(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                Icons.Rounded.WarningAmber,
                                contentDescription = null,
                                tint = WitTerracotta,
                                modifier = Modifier.size(15.dp)
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(
                                record.cautionNote,
                                fontSize = 11.sp,
                                color = WitTerracotta,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }

                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = onDiscuss,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, WitSage),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = WitSageSoft,
                            contentColor = WitSage
                        )
                    ) {
                        Icon(Icons.Rounded.Mic, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Discuss in Voice", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                    IconButton(onClick = onSpeak) {
                        Icon(Icons.Rounded.VolumeUp, contentDescription = "Speak", tint = WitForest)
                    }
                    IconButton(onClick = onDelete) {
                        Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = WitTerracotta)
                    }
                }
            }
        }
    }
}
