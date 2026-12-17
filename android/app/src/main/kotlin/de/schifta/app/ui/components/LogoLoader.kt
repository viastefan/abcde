package de.schifta.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.ui.theme.Schifta
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sin

private const val W = 757.7f
private const val H = 1000f

/** Die Laufrichtung des S, dieselben Werte wie auf der Website (src/lib/brand-s.ts). */
private fun spine() = Path().apply {
    moveTo(800f, 95f)
    cubicTo(640f, 130f, 470f, 190f, 350f, 250f)
    cubicTo(235f, 305f, 185f, 365f, 215f, 420f)
    cubicTo(250f, 480f, 330f, 470f, 400f, 490f)
    cubicTo(500f, 515f, 585f, 560f, 575f, 650f)
    cubicTo(560f, 750f, 380f, 810f, 230f, 860f)
    cubicTo(110f, 900f, -30f, 890f, -170f, 860f)
}

private fun area(vararg p: Float) = Path().apply {
    moveTo(p[0], p[1])
    for (i in 2 until p.size step 2) lineTo(p[i], p[i + 1])
    close()
}

/** Drei Teile, damit sich die Bögen nicht gegenseitig vorzeitig aufdecken. */
private class Piece(val from: Float, val area: Path)

private class Figure {
    private val measure = PathMeasure().apply { setPath(spine(), false) }
    val pieces = listOf(
        Piece(0f, area(-400f, -400f, 1200f, -400f, 1200f, 290f, 568f, 370f, 381f, 394f, 350f, 576f, -400f, 800f)),
        Piece(.46f, area(1200f, 260f, 560f, 362f, 369f, 392f, 338f, 566f, 460f, 1500f, 1200f, 1500f)),
        Piece(.66f, area(352f, 560f, -400f, 730f, -400f, 1500f, 500f, 1500f)),
    )

    fun part(from: Float, to: Float) = Path().also { measure.getSegment(measure.length * from, measure.length * to, it, true) }
}

private fun part(t: Float, a: Float, b: Float) = ((t - a) / (b - a)).coerceIn(0f, 1f)
private fun bump(t: Float, a: Float, b: Float) = sin(part(t, a, b) * PI.toFloat())
private fun ease(t: Float): Float {
    val x = t.coerceIn(0f, 1f)
    return if (x < .5f) 4 * x * x * x else 1 - (-2 * x + 2).pow(3) / 2
}

/**
 * Laden (Stefan, 17.12.2026): das S malt sich in einem Zug, ein Licht läuft darüber, es zieht weiter und beginnt neu.
 * [once]: malt sich einmal und bleibt stehen, das Licht kommt ab und zu wieder. Die Iris steht nur noch für Aven.
 */
@Composable
fun LogoLoader(height: Dp, modifier: Modifier = Modifier, once: Boolean = false) {
    val calm = isCalm()
    val dark = Schifta.colors.paper.luminance() < 0.5f
    val image = painterResource(if (dark) R.drawable.stundello_s_weiss else R.drawable.stundello_s)
    val figure = remember { Figure() }
    var time by remember { mutableLongStateOf(0L) }
    if (!calm) {
        LaunchedEffect(Unit) {
            val began = withFrameMillis { it }
            while (true) withFrameMillis { time = it - began }
        }
    }
    Canvas(modifier.size(height * (W / H), height)) {
        val s = time / 1000f
        when {
            calm -> mark(image, figure, 0f, 1f, 0f)
            once -> {
                // Nur die Linie: ruhig los, dann zügig hinunter. Kein Licht, kein Wachsen.
                val x = (s / .85f).coerceIn(0f, 1f)
                mark(image, figure, 0f, .86f * x.pow(2.6f) + .14f * x, 0f)
            }
            else -> {
                val t = s % 2.5f
                val draw = ease(t / 1.05f)
                scale(.95f + .05f * draw + .03f * bump(t, .85f, 1.3f)) {
                    mark(image, figure, part(t, 1.6f, 2.4f).pow(2.2f), draw, part(t, .9f, 1.65f))
                }
            }
        }
    }
}

private fun DrawScope.mark(image: Painter, figure: Figure, from: Float, to: Float, shine: Float) {
    if (to <= from) return
    val full = Size(size.width, size.height)
    val box = Rect(Offset(-size.width * .1f, -size.height * .1f), Size(size.width * 1.2f, size.height * 1.2f))
    drawIntoCanvas { canvas ->
        canvas.saveLayer(box, Paint())
        with(image) { draw(full) }
        // Das Licht liegt nur auf dem S.
        if (shine > 0f && shine < 1f) {
            val x = size.width * (shine * 2.6f - .8f)
            drawRect(
                Brush.linearGradient(
                    listOf(Color.White.copy(alpha = 0f), Color.White.copy(alpha = .65f), Color.White.copy(alpha = 0f)),
                    start = Offset(x - size.width * .3f, 0f),
                    end = Offset(x + size.width * .3f, size.height * .14f),
                ),
                blendMode = BlendMode.SrcAtop,
            )
        }
        if (from > 0f || to < 1f) {
            canvas.saveLayer(box, Paint().apply { blendMode = BlendMode.DstIn })
            withTransform({ scale(size.width / W, size.height / H, Offset.Zero) }) {
                figure.pieces.forEach { piece ->
                    val start = max(from, piece.from)
                    if (to > start) clipPath(piece.area) { drawPath(figure.part(start, to), Color.Black, style = Stroke(440f)) }
                }
            }
            canvas.restore()
        }
        canvas.restore()
    }
}

/** Das S ohne Bewegung. */
@Composable
fun LogoMark(height: Dp = 40.dp, modifier: Modifier = Modifier) {
    val dark = Schifta.colors.paper.luminance() < 0.5f
    androidx.compose.foundation.Image(
        painterResource(if (dark) R.drawable.stundello_s_weiss else R.drawable.stundello_s),
        contentDescription = null,
        modifier = modifier.size(height * (W / H), height),
    )
}
