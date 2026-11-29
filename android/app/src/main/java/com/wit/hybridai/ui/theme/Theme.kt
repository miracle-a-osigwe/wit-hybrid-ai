package com.wit.hybridai.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val WitOatmeal = Color(0xFFF7F4EE)
val WitCream = Color(0xFFFFFDF9)
val WitSand = Color(0xFFE6DFD3)
val WitSage = Color(0xFF5B7355)
val WitSageDark = Color(0xFF465B41)
val WitSageSoft = Color(0xFFEBF1E8)
val WitForest = Color(0xFF243023)
val WitMoss = Color(0xFF5F6B5D)
val WitTerracotta = Color(0xFFC86446)
val WitTerracottaDark = Color(0xFFAE5236)
val WitTerracottaSoft = Color(0xFFF8EAE4)

private val WitColorScheme = lightColorScheme(
    primary = WitSage,
    onPrimary = WitCream,
    primaryContainer = WitSageSoft,
    onPrimaryContainer = WitForest,
    secondary = WitTerracotta,
    onSecondary = WitCream,
    secondaryContainer = WitTerracottaSoft,
    onSecondaryContainer = WitTerracottaDark,
    background = WitOatmeal,
    onBackground = WitForest,
    surface = WitCream,
    onSurface = WitForest,
    surfaceVariant = WitOatmeal,
    onSurfaceVariant = WitMoss,
    outline = WitSand,
)

@Composable
fun WitTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = WitColorScheme,
        content = content
    )
}
