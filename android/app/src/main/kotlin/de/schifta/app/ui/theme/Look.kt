package de.schifta.app.ui.theme

import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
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
    SLATE(Color(0xFF4B9BF0), Color(0xFF6BAEF5)),
    ;

    val color: Color
        @Composable get() = if (Schifta.colors.isDark) dark else light
}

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
    val slate = Color(0xFF4B9BF0)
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

/**
 * Grund der großen Kopfkarten: schlicht weiß mit der feinen Kante aller Karten, wie `SunkGround` auf dem iPhone. Kein Schatten, kein
 * Verlauf (Stefan, 26.12.2026, 22:12: „nicht embedded, einfach weiß, ohne Schatten"). Schrift darauf ist Tinte.
 */
@Composable
fun SunkGround(modifier: Modifier = Modifier, radius: Dp = 26.dp) {
    Box(modifier.cardGround(RoundedCornerShape(radius)))
}

/**
 * Ein großes Zeichen, weiß in die Fläche geprägt wie das Logo beim Laden: helle Kante unten, fast Weiß darin, oben ein weicher Schatten.
 * Nie farbig (Stefan, 26.12.2026, 22:23). Gleich wie `SunkIcon` auf dem iPhone.
 */
@Composable
fun SunkIcon(icon: Int, size: Dp, modifier: Modifier = Modifier) {
    val art = painterResource(icon)
    val dark = Schifta.colors.isDark
    Canvas(modifier.size(size)) {
        val box = this.size
        pressed(dark) { tone -> with(art) { draw(box, colorFilter = ColorFilter.tint(tone)) } }
    }
}

/** Dasselbe Zeichen oben rechts, zu einem Viertel über den Rand hinaus; die Karte schneidet es ab (26.12.2026, 22:58). */
@Composable
fun SunkMark(icon: Int, size: Dp, modifier: Modifier = Modifier) = SunkIcon(icon, size, modifier.offset(x = size * 0.25f, y = size * -0.25f))

/** Zeichnet eine Form geprägt: Grundton des Schattens, darüber dieselbe Form in Stufen nach unten versetzt und immer heller. */
private fun DrawScope.pressed(dark: Boolean, art: DrawScope.(Color) -> Unit) {
    val d = (size.minDimension / 46f).coerceAtLeast(1.dp.toPx())
    translate(0f, d * 0.8f) { art(if (dark) Color(0xFF2A2D32) else Color.White) }
    val box = Rect(Offset(-size.width * 0.2f, -size.height * 0.2f), Size(size.width * 1.4f, size.height * 1.4f))
    drawIntoCanvas { canvas ->
        canvas.saveLayer(box, Paint())
        art(if (dark) Color(0xFF08090B) else Color(0xFFCBCCCF))
        val steps = if (dark) listOf(Color(0xFF0B0D0F), Color(0xFF0F1114), Color(0xFF121417), Color(0xFF16181C)) else listOf(Color(0xFFDCDDDF), Color(0xFFE8E9EA), Color(0xFFF2F2F3), Color(0xFFFAFAFA))
        steps.forEachIndexed { i, tone ->
            canvas.saveLayer(box, Paint().apply { blendMode = BlendMode.SrcAtop })
            translate(d * 0.12f * (i + 1), d * 0.55f * (i + 1)) { art(tone) }
            canvas.restore()
        }
        canvas.restore()
    }
}

/** Der Haken der Tageskarte, groß und genauso geprägt, oben rechts angeschnitten. Er zeichnet sich einmal. */
@Composable
fun SunkCheck(modifier: Modifier = Modifier) {
    val dark = Schifta.colors.isDark
    val pen = remember { Animatable(0f) }
    LaunchedEffect(Unit) { pen.animateTo(1f, tween(800, delayMillis = 250, easing = LinearOutSlowInEasing)) }
    Canvas(modifier) {
        if (pen.value <= 0f) return@Canvas
        val whole = Path().apply {
            moveTo(size.width * 0.14f, size.height * 0.54f)
            lineTo(size.width * 0.40f, size.height * 0.84f)
            lineTo(size.width * 0.86f, size.height * 0.18f)
        }
        val measure = PathMeasure().apply { setPath(whole, false) }
        val line = Path().also { measure.getSegment(0f, measure.length * pen.value, it, true) }
        val stroke = Stroke(20.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
        pressed(dark) { tone -> drawPath(line, tone, style = stroke) }
    }
}
