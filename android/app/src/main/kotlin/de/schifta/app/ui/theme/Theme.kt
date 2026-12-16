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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/**
 * Schifta-Farbwelt wie iOS und Web (Stefan, 15.12.2026): weißer Grund, graue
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
    val yellow: Color,
    val danger: Color,
    /** Die eine Haupttaste: dunkel im Hellen, hell im Dunkeln. */
    val buttonBg: Color,
    val buttonFg: Color,
    /** Start-Taste: Blau. */
    val startBg: Color,
    val startFg: Color,
    val isDark: Boolean,
)

private val LinkBlue = Color(0xFF0A60E8)
private val LinkBlueLight = Color(0xFF6CA8FF)

val LightSchifta = SchiftaColors(
    paper = Color(0xFFFFFFFF),
    card = Color(0xFFF5F5F7),
    fill = Color(0xFFE9E9EE),
    ink = Color(0xFF1D1D1F),
    soft = Color(0xFF6E6E73),
    faint = Color(0xFF75757A),
    accent = LinkBlue,
    accentSoft = Color(0xFFE7F0FE),
    live = Color(0xFF0A60E8),
    pause = Color(0xFFB7ACA2),
    yellow = Color(0xFFF2C94C),
    danger = Color(0xFFC93A22),
    buttonBg = Color(0xFF1D1D1F),
    buttonFg = Color(0xFFFFFFFF),
    startBg = LinkBlue,
    startFg = Color(0xFFFFFFFF),
    isDark = false,
)

val DarkSchifta = SchiftaColors(
    paper = Color(0xFF141412),
    card = Color(0xFF1F1E1B),
    fill = Color(0xFF2A2824),
    ink = Color(0xFFF3F0E8),
    soft = Color(0xFFB9B4A9),
    faint = Color(0xFFA39D90),
    accent = LinkBlueLight,
    accentSoft = Color(0xFF1A2740),
    live = Color(0xFF6CA8FF),
    pause = Color(0xFFB7ACA2),
    yellow = Color(0xFFF2C94C),
    danger = Color(0xFFFF8A80),
    buttonBg = Color(0xFFF3F0E8),
    buttonFg = Color(0xFF141412),
    startBg = LinkBlue,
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
        error = c.danger, onError = c.paper, errorContainer = Color(0xFF4A2320), onErrorContainer = c.ink,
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

/** Schrift: nie unter 14 sp, nie dünn (kleinstes Gewicht Medium). sp folgt der Schriftgröße des Geräts. */
private fun style(size: Int, line: Int, weight: FontWeight) = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = weight,
    fontSize = size.sp,
    lineHeight = line.sp,
    letterSpacing = 0.sp,
)

private val SchiftaTypography = Typography(
    displayLarge = style(52, 56, FontWeight.ExtraBold),
    displayMedium = style(44, 48, FontWeight.ExtraBold),
    displaySmall = style(36, 40, FontWeight.ExtraBold),
    headlineLarge = style(32, 36, FontWeight.ExtraBold),
    headlineMedium = style(28, 32, FontWeight.ExtraBold),
    headlineSmall = style(24, 28, FontWeight.ExtraBold),
    titleLarge = style(21, 26, FontWeight.Bold),
    titleMedium = style(18, 24, FontWeight.Bold),
    titleSmall = style(16, 22, FontWeight.Bold),
    bodyLarge = style(17, 25, FontWeight.Medium),
    bodyMedium = style(16, 23, FontWeight.Medium),
    bodySmall = style(14, 20, FontWeight.Medium),
    labelLarge = style(16, 22, FontWeight.SemiBold),
    labelMedium = style(14, 20, FontWeight.SemiBold),
    labelSmall = style(14, 20, FontWeight.SemiBold),
)

@Composable
fun SchiftaTheme(content: @Composable () -> Unit) {
    // Hell/Dunkel kommt aus der Konfiguration: AppCompat setzt sie nach der Wahl in den Einstellungen.
    val colors = if (isSystemInDarkTheme()) DarkSchifta else LightSchifta
    CompositionLocalProvider(LocalSchifta provides colors) {
        MaterialTheme(colorScheme = scheme(colors), typography = SchiftaTypography, content = content)
    }
}
