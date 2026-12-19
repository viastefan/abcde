package de.schifta.app.ui.theme

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.withTransform

/**
 * Der Verlauf der Marke (Stefan, 17.12.2026): dunkel voll, hell fast weiß mit zarten Rändern.
 * Dieselben Werte wie auf der Website (src/app/styles/verlauf.css).
 */
private class Glow(val x: Float, val y: Float, val w: Float, val h: Float, val color: Color, val alpha: Float)

private class Tones(val ground: List<Pair<Float, Color>>, val glows: List<Glow>)

private val falloff = listOf(0f to 1f, .2f to .9f, .4f to .62f, .6f to .32f, .8f to .1f, 1f to 0f)

private val night = Tones(
    listOf(0f to Color(0xFF050034), 0.2f to Color(0xFF050129), 0.4f to Color(0xFF010045), 0.6f to Color(0xFF1D1676), 0.8f to Color(0xFFFF8B75), 1f to Color(0xFFFF8864)),
    listOf(
        Glow(0.92f, 0.55f, 0.47f, 0.51f, Color(0xFF89FCDB), 0.781f),
        Glow(0.03f, 0.75f, 0.35f, 0.29f, Color(0xFF004DB0), 0.701f),
        Glow(0.55f, 0.76f, 0.41f, 0.42f, Color(0xFF00CDD3), 0.692f),
        Glow(0.36f, 0.62f, 0.27f, 0.4f, Color(0xFF519EC4), 0.674f),
        Glow(0.86f, 0.27f, 1.1f, 0.64f, Color(0xFF1400BB), 0.507f),
        Glow(1.02f, 0.85f, 0.23f, 0.32f, Color(0xFF3DB6D0), 0.536f),
        Glow(-0.13f, 0.96f, 0.42f, 0.34f, Color(0xFF26CFD4), 0.924f),
    ),
)

private val day = Tones(
    listOf(0f to Color(0xFFFEFEFE), 0.5f to Color(0xFFFEFEFE), 1f to Color(0xFFFDFDFD)),
    listOf(
        Glow(1.15f, 1.15f, 0.71f, 0.73f, Color(0xFFFFA778), 0.893f),
        Glow(-0.02f, 0.41f, 0.23f, 0.38f, Color(0xFF8AC3CC), 0.618f),
        Glow(0.35f, 1.05f, 0.25f, 0.3f, Color(0xFF207FA6), 0.098f),
        Glow(-0.15f, 0.06f, 0.48f, 0.53f, Color(0xFF0051E1), 0.192f),
        Glow(0.92f, 0.99f, 0.19f, 0.22f, Color(0xFFFE5D19), 0.173f),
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
        if (dark && veil > 0f) drawRect(Color(0xFF060330), alpha = veil)
    }
}
