package de.schifta.app.ui.components

import androidx.compose.ui.res.painterResource
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.Image
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.Animatable
import android.provider.Settings
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import de.schifta.app.ui.theme.Schifta
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/** Bewegungen am Gerät ausgeschaltet: dann steht alles sofort still und fertig da. */
@Composable
fun isCalm(): Boolean {
    val context = LocalContext.current
    return remember { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
}

/** Sekunden seit dem ersten Bild. Hält an, sobald die Ansicht weg ist. */
@Composable
private fun rememberClock(calm: Boolean): () -> Float {
    var now by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(calm) {
        if (calm) return@LaunchedEffect
        val first = withFrameNanos { it }
        while (true) withFrameNanos { now = (it - first) / 1_000_000_000f }
    }
    return { now }
}

private fun clamp(v: Float) = min(1f, max(0f, v))
private val GOLDEN = (PI * (3 - sqrt(5.0))).toFloat()

/**
 * Aven: die Kugel aus Punkten, dieselbe Rechnung und dieselben Werte wie auf dem
 * iPhone (`AvenIris` in AvenIris.swift) und im App-Zeichen (scripts/gen-aven.py).
 */
@Composable
fun AvenIris(size: Dp, modifier: Modifier = Modifier, speaking: Boolean = false, assemble: Boolean = true) {
    val calm = isCalm()
    val clock = rememberClock(calm)
    val dark = Schifta.colors.isDark
    val (count, dot, cut) = when {
        size < 34.dp -> Triple(124, 2.9f, 0.44f)
        size < 60.dp -> Triple(168, 2.3f, 0.4f)
        size < 120.dp -> Triple(240, 1.75f, 0f)
        else -> Triple(320, 1.4f, 0f)
    }
    Canvas(modifier.size(size)) { iris(clock() + if (calm) 13.2f else 0f, count, dot, cut, dark, speaking, calm || !assemble) }
}

private fun DrawScope.iris(now: Float, count: Int, dot: Float, cut: Float, dark: Boolean, speaking: Boolean, ready: Boolean) {
    val t = now + 13.2f
    val radius = size.width * 0.43f
    val spin = t * 0.22f
    val cy = cos(spin); val sy = sin(spin)
    val pitch = 0.34f + 0.12f * sin(t * 0.21f)
    val cp = cos(pitch); val sp = sin(pitch)
    val focal = radius * 5.2f
    val syllable = if (speaking) 0.35f + 0.65f * abs(sin(t * 2.7f)) * (0.6f + 0.4f * sin(t * 1.3f)) else 0f
    val near = if (dark) Color(0.91f, 0.95f, 1f) else Color(0f, 0.157f, 0.55f)
    val far = if (dark) Color(0.33f, 0.54f, 0.86f) else Color(0.44f, 0.63f, 0.89f)
    for (i in 0 until count) {
        val lag = ((i * 37) % 23) / 22f
        val y0 = 1 - i / (count - 1f) * 2
        val r = sqrt(max(0f, 1 - y0 * y0))
        val a = GOLDEN * i
        val x0 = cos(a) * r
        val z0 = sin(a) * r
        val lobe = 0.22f * sin(x0 * 1.7f + t * 0.42f) * cos(y0 * 1.4f - t * 0.33f) + 0.15f * sin(z0 * 2.3f + y0 * 0.8f + t * 0.5f + 1.1f)
        var k = 1 + lobe + 0.09f * sin(x0 * 2.3f + t * 0.55f) * sin(y0 * 2.9f - t * 0.45f) + 0.025f * sin(t)
        if (speaking) k *= 1 + syllable * (0.15f * sin(y0 * 6.2f + t * 9) + 0.06f * sin(x0 * 4 - t * 5.5f))
        val x = (x0 * cy - z0 * sy) * k * radius
        val zr = (x0 * sy + z0 * cy) * k * radius
        val yr = y0 * k * radius
        val y = yr * cp - zr * sp
        val z = yr * sp + zr * cp
        val scale = focal / (focal - z)
        val front = clamp((z / radius + 1) / 2)
        if (front < cut) continue
        var px = x * scale
        var py = y * scale
        var alpha = min(1f, 0.42f + 0.58f * front * front + if (cut > 0) 0.2f else 0f)
        // Zusammensetzen: ein Schwarm mit Drall.
        val raw = if (ready) 1f else clamp((now - lag * 0.6f) / 1.4f)
        if (raw < 1) {
            val e = 1 - (1 - raw).pow(3)
            val away = 1.8f + ((i * 53) % 17) / 6f
            val turn = (1 - e) * 1.5f
            val ox = px * away + (((i * 29) % 41) - 20) * 1.1f * density
            val oy = py * away + (((i * 17) % 41) - 20) * 1.1f * density
            val rx = ox * cos(turn) - oy * sin(turn)
            val ry = ox * sin(turn) + oy * cos(turn)
            px = rx + (px - rx) * e
            py = ry + (py - ry) * e
            alpha *= 0.2f + 0.8f * e
        }
        val tone = Color(
            far.red + (near.red - far.red) * front,
            far.green + (near.green - far.green) * front,
            far.blue + (near.blue - far.blue) * front,
            alpha,
        )
        drawCircle(tone, radius / 46 * (0.8f + 0.75f * front) * scale * dot / 2, Offset(size.width / 2 + px, size.height / 2 + py))
    }
}

/** Ein Zeichen des Satzes (`i3d_*`, Quelle scripts/zeichen), das beim Erscheinen weich aufgeht, wie auf dem iPhone (`Zeichen`). */
@Composable
fun Zeichen(@DrawableRes icon: Int, modifier: Modifier = Modifier, size: Dp = 96.dp) {
    val calm = isCalm()
    val on = remember(icon) { Animatable(if (calm) 1f else 0f) }
    LaunchedEffect(icon) { on.animateTo(1f, spring(dampingRatio = 0.82f, stiffness = 130f)) }
    Image(
        painterResource(icon), contentDescription = null,
        modifier = modifier.size(size).graphicsLayer {
            val k = on.value
            alpha = k.coerceIn(0f, 1f)
            scaleX = 0.88f + 0.12f * k
            scaleY = 0.88f + 0.12f * k
            translationY = (1 - k) * 8.dp.toPx()
        },
    )
}
