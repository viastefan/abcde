package de.schifta.app.ui.theme

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.withTransform

/**
 * Der Verlauf der Marke hinter dem ersten Bildschirm.
 */
private class Glow(val x: Float, val y: Float, val w: Float, val h: Float, val color: Color, val alpha: Float)

private class Tones(val ground: List<Pair<Float, Color>>, val glows: List<Glow>)

private val falloff = listOf(0f to 1f, .2f to .9f, .4f to .62f, .6f to .32f, .8f to .1f, 1f to 0f)

// Ruhig in den Farben der App (26.12.2026): kein Pfirsich, kein Mint, nur Weißgrau, Marine und Graublau.
private val night = Tones(
    listOf(0f to Color(0xFF03060E), 1f to Color(0xFF0A132A)),
    listOf(
        Glow(0.9f, 0.1f, 0.7f, 0.4f, Color(0xFF2C4A6E), 0.7f),
        Glow(0.05f, 0.5f, 0.5f, 0.36f, Color(0xFF5D7A98), 0.35f),
    ),
)

private val day = Tones(
    listOf(0f to Color(0xFFF7F7F7), 1f to Color(0xFFF7F7F7)),
    listOf(
        Glow(0.95f, 0.06f, 0.7f, 0.4f, Color(0xFF9DB4CC), 0.4f),
        Glow(0f, 0.42f, 0.5f, 0.34f, Color(0xFFC9DCEF), 0.45f),
    ),
)

/** [veil]: dunkler Schleier, damit weiße Schrift überall gut lesbar bleibt. */
fun Modifier.verlauf(dark: Boolean, veil: Float = 0f): Modifier = drawWithCache {
    val tones = if (dark) night else day
    val ground = Brush.verticalGradient(*tones.ground.toTypedArray())
    val glows = tones.glows.map { g ->
        Brush.radialGradient(
            *falloff.map { (at, k) -> at to g.color.copy(alpha = g.alpha * k) }.toTypedArray(),
            center = Offset.Zero,
            radius = 100f,
        )
    }
    onDrawBehind {
        drawRect(ground)
        tones.glows.forEachIndexed { i, g ->
            withTransform({
                translate(g.x * size.width, g.y * size.height)
                scale(g.w * size.width / 100f, g.h * size.height / 100f, Offset.Zero)
            }) { drawCircle(glows[i], radius = 100f, center = Offset.Zero) }
        }
        if (dark && veil > 0f) drawRect(Color(0xFF03060E), alpha = veil)
    }
}
