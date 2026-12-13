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
 * Schifta-Farbwelt (Quelle: `src/app/globals.css`). Warme Neutraltöne,
 * Primär-Blau, Kornblume, Live-Azur, Gelb als kleiner Akzent.
 * Kein Grün, kein Orange. Kein Material You (keine dynamischen Farben).
 */
@Immutable
data class SchiftaColors(
    val paper: Color,
    val card: Color,
    val fill: Color,
    val ink: Color,
    val soft: Color,
    val faint: Color,
    /** Akzent: Primär-Blau im Hellen, Kornblume im Dunkeln. */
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
    /** Start-Taste: Schifta-Blau im Hellen (nie schwarz), Bone im Dunkeln. */
    val startBg: Color,
    val startFg: Color,
    val isDark: Boolean,
)

private val Blue = Color(0xFF2545D3)
private val Cornflower = Color(0xFF8AAFF6)

val LightSchifta = SchiftaColors(
    paper = Color(0xFFF4F3EE),
    card = Color(0xFFFFFFFF),
    fill = Color(0xFFEBE8DD),
    ink = Color(0xFF171410),
    soft = Color(0xFF4E4C45),
    faint = Color(0xFF6F6C61),
    accent = Blue,
    accentSoft = Color(0xFFDFE5F0),
    live = Color(0xFF1A8CFF),
    pause = Cornflower,
    yellow = Color(0xFFF2C94C),
    danger = Color(0xFFC81E1E),
    buttonBg = Color(0xFF171410),
    buttonFg = Color(0xFFF4F3EE),
    startBg = Blue,
    startFg = Color(0xFFFFFFFF),
    isDark = false,
)

val DarkSchifta = SchiftaColors(
    paper = Color(0xFF1A1917),
    card = Color(0xFF24221F),
    fill = Color(0xFF2E2B27),
    ink = Color(0xFFF3F0E8),
    soft = Color(0xFFC9C3B6),
    faint = Color(0xFFA39D90),
    accent = Cornflower,
    accentSoft = Color(0xFF2B3142),
    live = Color(0xFF5EB0FF),
    pause = Cornflower,
    yellow = Color(0xFFF2C94C),
    danger = Color(0xFFFF8A80),
    buttonBg = Color(0xFFF3F0E8),
    buttonFg = Color(0xFF1A1917),
    startBg = Color(0xFFF3F0E8),
    startFg = Color(0xFF1A1917),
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
        inversePrimary = Blue,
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
        inversePrimary = Cornflower,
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
