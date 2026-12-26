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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.sin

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
    SLATE(Color(0xFF5D7A98), Color(0xFF9DB4CC)),
    ;

    val color: Color
        @Composable get() = if (Schifta.colors.isDark) dark else light
}

private val Brand = listOf(Color(0xFF0A132A), Color(0xFF2C4A6E), Color(0xFF5D7A98))

/**
 * Geputzte Fliesen im Markenverlauf, wie `TileGlow` auf dem iPhone: jede glänzt ein wenig anders, links laufen sie weich aus,
 * und ein Lichtstreif wandert langsam darüber. Sind Bewegungen am Gerät aus, steht er.
 */
@Composable
fun TileGlow(modifier: Modifier = Modifier, side: Dp = 30.dp) {
    val run = rememberInfiniteTransition(label = "fliesen")
    val at by run.animateFloat(0.35f, 1.15f, infiniteRepeatable(tween(6_000), RepeatMode.Reverse), label = "licht")
    Canvas(modifier) {
        drawRect(Brush.linearGradient(Brand, Offset.Zero, Offset(size.width, size.height)))
        val gap = 2.5.dp.toPx()
        val s = side.toPx()
        val step = s + gap
        val cols = (size.width / step).toInt() + 2
        val rows = (size.height / step).toInt() + 2
        // Rechts beginnt das Raster bündig, damit oben rechts keine schmalen Reste stehen.
        val x0 = size.width - (cols - 1) * step + gap / 2
        val r = CornerRadius(6.dp.toPx())
        for (row in 0 until rows) for (col in 0 until cols) {
            val o = Offset(x0 + col * step, row * step - s * 0.35f)
            val midX = o.x + s / 2
            val fade = ((midX / size.width.coerceAtLeast(1f) - 0.18f) / 0.62f).coerceIn(0f, 1f)
            if (fade <= 0f) continue
            val v = abs(sin((col * 37 + row * 91) * 12.9898) * 43758.5453)
            val glaze = 0.035f + (v - floor(v)).toFloat() * 0.075f
            // Der Lichtstreif läuft schräg: je Zeile etwas versetzt.
            val beam = size.width * at - (o.y + s / 2 - size.height / 2) * 0.45f
            val light = (1f - abs(midX - beam) / (size.width * 0.27f)).coerceIn(0f, 1f)
            val power = (1f + light * 2.4f) * fade
            drawRoundRect(
                Brush.linearGradient(listOf(Color.White.copy(alpha = (glaze * power * 1.5f).coerceAtMost(0.5f)), Color.White.copy(alpha = (glaze * power * 0.5f).coerceAtMost(0.3f))), o, Offset(o.x + s, o.y + s)),
                topLeft = o, size = Size(s, s), cornerRadius = r,
            )
            drawRoundRect(
                Brush.linearGradient(listOf(Color.White.copy(alpha = (0.13f * power).coerceAtMost(0.4f)), Color.Transparent), o, Offset(midX, o.y + s)),
                topLeft = o, size = Size(s, s), cornerRadius = r, style = Stroke(0.8.dp.toPx()),
            )
        }
    }
}

/** Der Markenverlauf der Tageskarte: ein Licht wandert ganz langsam. */
@Composable
fun DoneGlow(modifier: Modifier = Modifier) {
    val run = rememberInfiniteTransition(label = "tag")
    val at by run.animateFloat(0f, 1f, infiniteRepeatable(tween(7_000), RepeatMode.Reverse), label = "licht")
    Canvas(modifier) {
        drawRect(Brush.linearGradient(Brand, Offset.Zero, Offset(size.width, size.height)))
        val center = Offset(size.width * (0.45f + 0.5f * at), size.height * (1.15f - 0.25f * at))
        drawRect(Brush.radialGradient(listOf(Color(0x807AC3FF), Color(0x007AC3FF)), center, size.width * 0.42f))
    }
}

/** Der Haken ist groß in den Verlauf eingelassen, statt als Münze darauf zu liegen. Er zeichnet sich einmal. */
@Composable
fun SunkCheck(modifier: Modifier = Modifier) {
    val pen = remember { Animatable(0f) }
    LaunchedEffect(Unit) { pen.animateTo(1f, tween(800, delayMillis = 250, easing = LinearOutSlowInEasing)) }
    Canvas(modifier.graphicsLayer { alpha = 0.62f }) {
        val whole = Path().apply {
            moveTo(size.width * 0.14f, size.height * 0.54f)
            lineTo(size.width * 0.40f, size.height * 0.84f)
            lineTo(size.width * 0.86f, size.height * 0.18f)
        }
        val measure = PathMeasure().apply { setPath(whole, false) }
        val line = Path().also { measure.getSegment(0f, measure.length * pen.value, it, true) }
        if (pen.value <= 0f) return@Canvas
        val stroke = Stroke(22.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
        val d = 1.2.dp.toPx()
        translate(0f, d) { drawPath(line, Color.White.copy(alpha = 0.22f), style = stroke) }
        translate(0f, -d) { drawPath(line, Color(0xFF0A132A).copy(alpha = 0.30f), style = stroke) }
        drawPath(line, Brush.linearGradient(listOf(Color(0xFF3E6087), Color(0xFF7FA3CB)), Offset(0f, size.height), Offset(size.width, 0f)), style = stroke)
    }
}
