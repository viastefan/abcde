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
 * Stundello-Farbwelt wie auf dem iPhone.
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
    /** Die eine Haupttaste: gefüllt im Hellblau, weiße Schrift. */
    val buttonBg: Color,
    val buttonFg: Color,
    /** Start-Taste: Blau. */
    val startBg: Color,
    val startFg: Color,
    val isDark: Boolean,
    /** Haarlinie um weiße Karten auf dem hellen Grund. Im Dunkeln und auf Blättern gibt es sie nicht. */
    val edge: Color = Color.Transparent,
)

/** Farben auf einem Blatt von unten: hell ist der Grund weiß und Karten sind grau, dunkel steht alles eine Stufe heller. */
fun SchiftaColors.onSheet(): SchiftaColors =
    if (isDark) copy(paper = Color(0xFF121417), card = Color(0xFF1C1F23), fill = Color(0xFF262A2F))
    else copy(paper = Color(0xFFFFFFFF), card = Color(0xFFF5F5F5), fill = Color(0xFFF0F0F0), edge = Color.Transparent)

// Dieselben Farben wie auf dem iPhone (Theme.swift, 26.12.2026, 12:33): neutraler heller Grund, weiße Karten mit Haarlinie,
// fast schwarze Schrift, festes Hellblau für Tasten, Zahlen und Auswahl, ein Hauch Sand in den Figuren (23:04). Dunkel ist neutral, fast schwarz (23:09).
private val LinkBlue = Color(0xFF4B9BF0)
private val LinkBlueLight = Color(0xFF7DB9F7)

val LightSchifta = SchiftaColors(
    paper = Color(0xFFF7F7F7),
    card = Color(0xFFFFFFFF),
    fill = Color(0xFFF2F2F2),
    ink = Color(0xFF141414),
    soft = Color(0xFF666666),
    faint = Color(0xFF8A8A8A),
    accent = LinkBlue,
    accentSoft = Color(0xFFE6F1FD),
    live = LinkBlue,
    pause = Color(0xFF8A8A8A),
    danger = Color(0xFFC62020),
    buttonBg = LinkBlue,
    buttonFg = Color(0xFFFFFFFF),
    startBg = LinkBlue,
    startFg = Color(0xFFFFFFFF),
    isDark = false,
    edge = Color(0xFFF0F0F0),
)

val DarkSchifta = SchiftaColors(
    paper = Color(0xFF050607),
    card = Color(0xFF131518),
    fill = Color(0xFF1C1F23),
    ink = Color(0xFFF4F5F6),
    soft = Color(0xFFB4B7BD),
    faint = Color(0xFF8B8F96),
    accent = LinkBlueLight,
    accentSoft = Color(0xFF23303D),
    live = LinkBlueLight,
    pause = Color(0xFF8B8F96),
    danger = Color(0xFFF28B82),
    buttonBg = Color(0xFF4B93E2),
    buttonFg = Color(0xFFFFFFFF),
    startBg = Color(0xFF4B93E2),
    startFg = Color(0xFFFFFFFF),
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
    FontWeight.ExtraBold -> 640
    FontWeight.Bold -> 590
    FontWeight.SemiBold -> 540
    else -> 470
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
    // Dieselbe Skala wie auf dem iPhone: 29 Begrüßung, 26 Seite, 21 Karte, 20 Titel, 17 Text und Taste, 15 Eintrag, 14 Nebenzeile.
    displaySmall = style(29, 35, FontWeight.ExtraBold, -0.034),
    headlineLarge = style(26, 31, FontWeight.ExtraBold, -0.03),
    headlineMedium = style(21, 26, FontWeight.ExtraBold, -0.024),
    headlineSmall = style(21, 26, FontWeight.ExtraBold, -0.024),
    titleLarge = style(20, 25, FontWeight.Bold, -0.02),
    titleMedium = style(17, 22, FontWeight.SemiBold, -0.016),
    titleSmall = style(15, 20, FontWeight.SemiBold, -0.012),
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
