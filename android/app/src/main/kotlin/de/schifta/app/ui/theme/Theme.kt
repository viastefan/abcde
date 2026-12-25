package de.schifta.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import de.schifta.app.R

/**
 * Stundello-Farbwelt wie iOS und Web (Stefan, 15.12.2026): weißer Grund, graue
 * Karten, Schwarz für Text, Blau für alles, was läuft oder startet.
 * Kein Material You (keine dynamischen Farben).
 */
@Immutable
data class SchiftaColors(
    val paper: Color,
    val card: Color,
    val fill: Color,
    val ink: Color,
    val soft: Color,
    val faint: Color,
    /** Akzent: Blau, im Dunkeln heller. */
    val accent: Color,
    val accentSoft: Color,
    /** Status „läuft / anwesend / erledigt". */
    val live: Color,
    /** Status „Pause". */
    val pause: Color,
    val danger: Color,
    /** Die eine Haupttaste: dunkel im Hellen, hell im Dunkeln. */
    val buttonBg: Color,
    val buttonFg: Color,
    /** Start-Taste: Blau. */
    val startBg: Color,
    val startFg: Color,
    val isDark: Boolean,
)

// Thema „Smaragd" (erst Frisches Mint, am 25.12.2026 mittags auf Smaragd geändert) (Stefan, 25.12.2026, überall gleich, auch Website): Akzent 0E9F6E, Schrift und dunkle
// Tasten 0B3A2B, Dunkelmodus 062019, helle Fläche DFF1E8, Karten weiß. Die Namen „LinkBlue" bleiben nur als Namen.
private val LinkBlue = Color(0xFF0B8A64)
private val LinkBlueLight = Color(0xFF3DD6A5)

val LightSchifta = SchiftaColors(
    paper = Color(0xFFF4FAF7),
    card = Color(0xFFFFFFFF),
    fill = Color(0xFFDFF1E8),
    ink = Color(0xFF0B3A2B),
    soft = Color(0xFF3F6B5E),
    faint = Color(0xFF58796F),
    accent = LinkBlue,
    accentSoft = Color(0xFFDFF1E8),
    live = Color(0xFF0E9F6E),
    pause = Color(0xFF86A69B),
    danger = Color(0xFFC93A22),
    buttonBg = Color(0xFF0B3A2B),
    buttonFg = Color(0xFFFFFFFF),
    startBg = Color(0xFF0B3A2B),
    startFg = Color(0xFFFFFFFF),
    isDark = false,
)

/** Dunkel ist tiefes Grün (062019), dieselben Werte wie iOS (Theme.swift). */
val DarkSchifta = SchiftaColors(
    paper = Color(0xFF062019),
    card = Color(0xFF0D3229),
    fill = Color(0xFF143D31),
    ink = Color(0xFFE9F5F0),
    soft = Color(0xFFA9C6BC),
    faint = Color(0xFF86A69B),
    accent = LinkBlueLight,
    accentSoft = Color(0xFF113529),
    live = Color(0xFF3DD6A5),
    pause = Color(0xFF86A69B),
    danger = Color(0xFFF28B82),
    buttonBg = Color(0xFFE9F5F0),
    buttonFg = Color(0xFF062019),
    startBg = Color(0xFF0E9F6E),
    startFg = Color(0xFF062019),
    isDark = true,
)

val LocalSchifta = staticCompositionLocalOf { LightSchifta }

/** Kurzform: `Schifta.colors.ink`. */
object Schifta {
    val colors: SchiftaColors
        @Composable get() = LocalSchifta.current
}

/** Jede Material-Rolle ist belegt — kein Standard-Lila, kein Türkis, kein Grün scheint durch. */
private fun scheme(c: SchiftaColors) = if (c.isDark) {
    darkColorScheme(
        primary = c.accent, onPrimary = c.paper, primaryContainer = c.accentSoft, onPrimaryContainer = c.ink,
        inversePrimary = LinkBlue,
        secondary = c.soft, onSecondary = c.paper, secondaryContainer = c.fill, onSecondaryContainer = c.ink,
        tertiary = c.live, onTertiary = c.paper, tertiaryContainer = c.accentSoft, onTertiaryContainer = c.ink,
        background = c.paper, onBackground = c.ink, surface = c.paper, onSurface = c.ink,
        surfaceVariant = c.fill, onSurfaceVariant = c.soft, surfaceTint = c.paper,
        inverseSurface = c.ink, inverseOnSurface = c.paper,
        error = c.danger, onError = c.paper, errorContainer = Color(0xFF3A1A1C), onErrorContainer = c.ink,
        outline = c.faint, outlineVariant = c.fill, scrim = Color(0xFF000000),
        surfaceBright = c.fill, surfaceDim = c.paper,
        surfaceContainer = c.card, surfaceContainerHigh = c.fill, surfaceContainerHighest = c.fill,
        surfaceContainerLow = c.card, surfaceContainerLowest = c.paper,
    )
} else {
    lightColorScheme(
        primary = c.accent, onPrimary = Color.White, primaryContainer = c.accentSoft, onPrimaryContainer = c.ink,
        inversePrimary = LinkBlueLight,
        secondary = c.soft, onSecondary = c.paper, secondaryContainer = c.fill, onSecondaryContainer = c.ink,
        tertiary = c.live, onTertiary = Color.White, tertiaryContainer = c.accentSoft, onTertiaryContainer = c.ink,
        background = c.paper, onBackground = c.ink, surface = c.paper, onSurface = c.ink,
        surfaceVariant = c.fill, onSurfaceVariant = c.soft, surfaceTint = c.paper,
        inverseSurface = c.ink, inverseOnSurface = c.paper,
        error = c.danger, onError = Color.White, errorContainer = Color(0xFFF9DEDC), onErrorContainer = c.ink,
        outline = c.faint, outlineVariant = c.fill, scrim = Color(0xFF000000),
        surfaceBright = c.card, surfaceDim = c.fill,
        surfaceContainer = c.card, surfaceContainerHigh = c.fill, surfaceContainerHighest = c.fill,
        surfaceContainerLow = c.card, surfaceContainerLowest = c.card,
    )
}

/** Inter wie im Web, eine Datei für alle Stärken (SIL Open Font License, tools/INTER-LICENSE.txt). */
@OptIn(ExperimentalTextApi::class)
private val Inter = FontFamily(
    listOf(FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold, FontWeight.ExtraBold).map { w ->
        // Stefan, 22.12.2026: „minimalst dünner, seriöser". Die kräftigen Stufen zeichnen einen Hauch leichter.
        Font(R.font.inter, weight = w, variationSettings = FontVariation.Settings(FontVariation.weight(calm(w))))
    },
)

private fun calm(w: FontWeight): Int = when (w) {
    FontWeight.ExtraBold -> 750
    FontWeight.Bold -> 665
    FontWeight.SemiBold -> 580
    else -> w.weight
}

/** Schrift: nie unter 14 sp, nie dünn (kleinstes Gewicht Medium), Überschriften eng. sp folgt der Schriftgröße des Geräts. */
private fun style(size: Int, line: Int, weight: FontWeight, tight: Double = -0.011) = TextStyle(
    fontFamily = Inter,
    fontWeight = weight,
    fontSize = size.sp,
    lineHeight = line.sp,
    letterSpacing = tight.em,
)

private val SchiftaTypography = Typography(
    displayLarge = style(54, 58, FontWeight.ExtraBold, -0.045),
    displayMedium = style(44, 46, FontWeight.ExtraBold, -0.042),
    displaySmall = style(36, 39, FontWeight.ExtraBold, -0.038),
    headlineLarge = style(32, 35, FontWeight.ExtraBold, -0.034),
    headlineMedium = style(28, 31, FontWeight.ExtraBold, -0.032),
    headlineSmall = style(24, 28, FontWeight.ExtraBold, -0.028),
    titleLarge = style(21, 26, FontWeight.Bold, -0.022),
    titleMedium = style(17, 23, FontWeight.Bold, -0.018),
    titleSmall = style(16, 22, FontWeight.Bold, -0.015),
    bodyLarge = style(17, 24, FontWeight.Medium),
    bodyMedium = style(15, 21, FontWeight.Medium),
    bodySmall = style(14, 20, FontWeight.Medium),
    labelLarge = style(17, 22, FontWeight.SemiBold, -0.015),
    labelMedium = style(14, 18, FontWeight.SemiBold),
    labelSmall = style(14, 18, FontWeight.SemiBold),
)

@Composable
fun SchiftaTheme(content: @Composable () -> Unit) {
    // Hell/Dunkel kommt aus der Konfiguration: AppCompat setzt sie nach der Wahl in den Einstellungen.
    val colors = if (isSystemInDarkTheme()) DarkSchifta else LightSchifta
    CompositionLocalProvider(LocalSchifta provides colors) {
        MaterialTheme(colorScheme = scheme(colors), typography = SchiftaTypography, content = content)
    }
}
