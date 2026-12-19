package de.schifta.app.ui.auth

import androidx.compose.animation.core.withInfiniteAnimationFrameMillis
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import kotlin.math.PI
import kotlin.math.cos

private class Light(val x: Float, val y: Float, val r: Float, val dx: Float, val dy: Float, val period: Float, val color: Long, val alpha: Float)

private val LIGHTS = listOf(
    Light(0.18f, 0.14f, 0.62f, 0.30f, 0.16f, 14f, 0xFF0A60E8, 0.55f),
    Light(0.90f, 0.28f, 0.56f, -0.36f, 0.20f, 17f, 0xFF35C8F5, 0.50f),
    Light(0.46f, 0.62f, 0.52f, 0.28f, -0.22f, 19f, 0xFF16307A, 0.34f),
    Light(0.78f, 0.66f, 0.46f, -0.30f, -0.16f, 13f, 0xFF9CC7FF, 0.60f),
)

/**
 * Der Film hinter dem S auf dem ersten Bildschirm (Stefan, 19.12.2026), wie auf dem iPhone (`WelcomeFilm` in
 * WelcomeView.swift): vier weiche Lichter in den Markenfarben wandern langsam hin und her, nach unten blasst
 * alles in den Grund aus. Kein Video, nichts zu laden. [calm]: Standbild für alle, die Bewegung reduziert haben.
 */
@Composable
fun WelcomeFilm(modifier: Modifier = Modifier, calm: Boolean = false, dark: Boolean = false) {
    var t by remember { mutableFloatStateOf(0f) }
    if (!calm) {
        LaunchedEffect(Unit) {
            val start = withInfiniteAnimationFrameMillis { it }
            while (true) withInfiniteAnimationFrameMillis { t = (it - start) / 1000f }
        }
    }
    Canvas(modifier.graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }) {
        val dim = if (dark) 0.7f else 1f
        for (l in LIGHTS) {
            // 0 … 1 … 0 ohne Sprung: jedes Licht wandert in seinem eigenen Tempo hin und zurück.
            val k = 0.5f - 0.5f * cos(t * PI.toFloat() / l.period)
            val c = Offset((l.x + l.dx * k) * size.width, (l.y + l.dy * k) * size.height)
            val r = l.r * size.width
            val tone = Color(l.color)
            val a = l.alpha * dim
            drawCircle(
                Brush.radialGradient(0f to tone.copy(alpha = a), 0.45f to tone.copy(alpha = a * 0.55f), 1f to tone.copy(alpha = 0f), center = c, radius = r),
                radius = r,
                center = c,
            )
        }
        // Nach unten in den Grund ausblenden, damit die Überschrift frei steht.
        drawRect(
            Brush.verticalGradient(0f to Color.Black, 0.38f to Color.Black, 0.68f to Color.Black.copy(alpha = 0.55f), 1f to Color.Transparent),
            blendMode = BlendMode.DstIn,
        )
    }
}
