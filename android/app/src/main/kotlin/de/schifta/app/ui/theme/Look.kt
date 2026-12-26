package de.schifta.app.ui.theme

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** Weiße Karte mit Haarlinie: der eine Kartengrund der App, wie `cardGround` auf dem iPhone (26.12.2026). */
@Composable
fun Modifier.cardGround(shape: Shape = RoundedCornerShape(26.dp), color: Color = Schifta.colors.card): Modifier {
    val c = Schifta.colors
    val base = clip(shape).background(color)
    // Die Linie gibt es nur um weiße Karten auf dem hellen Grund, nicht um Flächen in einer Karte und nicht im Dunkeln.
    return if (c.edge.alpha > 0f && color == c.card) base.border(1.dp, c.edge, shape) else base
}

/** Farben der Schnellzugriff-Zeichen: ein farbiger Strich je Kachel, gedeckt. Sonst bleiben Zeichen in Tinte. */
enum class Spark(private val light: Color, private val dark: Color) {
    ORANGE(Color(0xFFD9622B), Color(0xFFE08A5E)),
    AMBER(Color(0xFFC58A2B), Color(0xFFD9AE66)),
    BLUE(Color(0xFF3F7EE7), Color(0xFF7FA9EE)),
    PINK(Color(0xFFCB3E8B), Color(0xFFDC7FB0)),
    VIOLET(Color(0xFF7A63D1), Color(0xFFA594E3)),
    TEAL(Color(0xFF2C8C99), Color(0xFF6BB8C2)),
    SLATE(Color(0xFF3F6FAE), Color(0xFF91ADD8)),
    ;

    val color: Color
        @Composable get() = if (Schifta.colors.isDark) dark else light
}

private val Night = Color(0xFF0A132A)

/** Farbton einer Seite, dieselben Werte wie `PageTone` auf dem iPhone. */
object PageTone {
    val messages = Color(0xFF3F7EE7)
    val hours = Color(0xFF3F7EE7)
    val money = Color(0xFF2C8C99)
    val points = Color(0xFFCB3E8B)
    val keys = Color(0xFFC58A2B)
    val contracts = Color(0xFF7A63D1)
    val ideas = Color(0xFFD9622B)
    val live = Color(0xFF2FA36B)
    val slate = Color(0xFF3F6FAE)
}

/** „Live" ist überall dasselbe Grün (Stefan, 26.12.2026, 13:15). */
val LiveGreen: Color
    @Composable get() = if (Schifta.colors.isDark) Color(0xFF30D158) else Color(0xFF34C759)

/** Der Live-Punkt: grün, dahinter ein zarter Schein, der langsam aufgeht. */
@Composable
fun LiveDot(modifier: Modifier = Modifier, size: Dp = 9.dp) {
    val green = LiveGreen
    val run = rememberInfiniteTransition(label = "live")
    val at by run.animateFloat(0f, 1f, infiniteRepeatable(tween(1_900, easing = LinearOutSlowInEasing)), label = "schein")
    Canvas(modifier.size(size)) {
        drawCircle(green.copy(alpha = 0.32f * (1f - at)), radius = this.size.minDimension / 2 * (1.15f + 0.95f * at))
        drawCircle(green)
    }
}

/** Kachel im Verlauf einer Farbe: von hell nach tief, oben links ein weiches Licht. Der Inhalt liegt weiß darauf. */
fun Modifier.toneTile(tone: Color, shape: Shape): Modifier = clip(shape).drawBehind {
    drawRect(Brush.linearGradient(listOf(lerp(tone, Color.White, 0.30f), tone, lerp(tone, Night, 0.38f)), Offset.Zero, Offset(size.width, size.height)))
    drawRect(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.34f), Color.Transparent), Offset(size.width * 0.22f, size.height * 0.1f), size.width * 0.75f))
}

/**
 * Weiße Fläche, in die Seite eingelassen, wie `SunkGround` auf dem iPhone (Stefan, 26.12.2026, 20:55: „statt gefärbter Boxen weiß,
 * embedded, überall, auch der Profil-Container oben"). Oben ein weicher Schatten nach innen, dazu ein Hauch der Farbe des Themas.
 * Schrift darauf ist Tinte, nie weiß.
 */
@Composable
fun SunkGround(modifier: Modifier = Modifier, tone: Color? = null, radius: Dp = 26.dp) {
    val dark = Schifta.colors.isDark
    val hue = tone ?: PageTone.slate
    Canvas(modifier) {
        val r = radius.toPx()
        drawRoundRect(if (dark) Color(0xFF0C1424) else Color(0xFFFCFCFD), cornerRadius = CornerRadius(r))
        drawRoundRect(
            Brush.radialGradient(listOf(hue.copy(alpha = if (dark) 0.20f else 0.10f), hue.copy(alpha = 0f)), Offset(size.width * 0.96f, size.height * 0.1f), 240.dp.toPx()),
            cornerRadius = CornerRadius(r),
        )
        // Der Schatten nach innen: sechs immer engere Ringe, oben breiter als an den Seiten, unten keiner.
        val whole = Path().apply { addRoundRect(RoundRect(0f, 0f, size.width, size.height, CornerRadius(r))) }
        for (k in 1..6) {
            val d = k * 1.1.dp.toPx()
            val inner = Path().apply { addRoundRect(RoundRect(d * 0.45f, d, size.width - d * 0.45f, size.height + r, CornerRadius(r))) }
            drawPath(Path.combine(PathOperation.Difference, whole, inner), Color.Black.copy(alpha = if (dark) 0.10f else 0.020f))
        }
        drawRoundRect(
            Brush.verticalGradient(listOf(Color.Black.copy(alpha = if (dark) 0.4f else 0.09f), Color.Black.copy(alpha = if (dark) 0.1f else 0.03f))),
            topLeft = Offset(0.5.dp.toPx(), 0.5.dp.toPx()), size = Size(size.width - 1.dp.toPx(), size.height - 1.dp.toPx()), cornerRadius = CornerRadius(r), style = Stroke(1.dp.toPx()),
        )
    }
}

/** Zeichen in seiner Farbe in die weiße Fläche geprägt: unten eine helle Kante, darauf nur ein Hauch der Farbe. */
@Composable
fun SunkMark(icon: Int, tone: Color, modifier: Modifier = Modifier) {
    val dark = Schifta.colors.isDark
    Box(modifier) {
        Icon(painterResource(icon), contentDescription = null, tint = if (dark) Color.White.copy(alpha = 0.10f) else Color.White, modifier = Modifier.fillMaxSize().offset(y = 1.2.dp))
        Icon(painterResource(icon), contentDescription = null, tint = tone.copy(alpha = if (dark) 0.34f else 0.24f), modifier = Modifier.fillMaxSize())
    }
}

/** Der Haken ist in die weiße Fläche geprägt, statt als Münze darauf zu liegen. Er zeichnet sich einmal. */
@Composable
fun SunkCheck(modifier: Modifier = Modifier) {
    val dark = Schifta.colors.isDark
    val pen = remember { Animatable(0f) }
    LaunchedEffect(Unit) { pen.animateTo(1f, tween(800, delayMillis = 250, easing = LinearOutSlowInEasing)) }
    Canvas(modifier) {
        val whole = Path().apply {
            moveTo(size.width * 0.14f, size.height * 0.54f)
            lineTo(size.width * 0.40f, size.height * 0.84f)
            lineTo(size.width * 0.86f, size.height * 0.18f)
        }
        val measure = PathMeasure().apply { setPath(whole, false) }
        val line = Path().also { measure.getSegment(0f, measure.length * pen.value, it, true) }
        if (pen.value <= 0f) return@Canvas
        val stroke = Stroke(15.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
        val d = 1.2.dp.toPx()
        translate(0f, d) { drawPath(line, if (dark) Color(0xFF22304C) else Color.White, style = stroke) }
        translate(0f, -d) { drawPath(line, if (dark) Color(0xFF050A14) else Color(0xFFB4C3D8), style = stroke) }
        drawPath(line, Brush.linearGradient(if (dark) listOf(Color(0xFF1D2C48), Color(0xFF2B3E61)) else listOf(Color(0xFFC9D6E8), Color(0xFFDDE6F1)), Offset(0f, size.height), Offset(size.width, 0f)), style = stroke)
    }
}
