package de.schifta.app.ui.components

import kotlinx.coroutines.withContext
import kotlinx.coroutines.Dispatchers
import androidx.core.content.ContextCompat
import androidx.compose.runtime.produceState
import android.graphics.Canvas as BitmapCanvas
import android.graphics.Bitmap
import de.schifta.app.ui.theme.painterResource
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import de.schifta.app.ui.theme.Schifta
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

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

/** Nello: die Kugel aus flüssigem Glas (`NelloOrb`). Der Name stammt aus der Zeit der Punktkugel (bis 26.12.2026). */
@Composable
fun AvenIris(size: Dp, modifier: Modifier = Modifier, speaking: Boolean = false, thinking: Boolean = false) =
    NelloOrb(size, modifier, if (thinking) OrbMode.THINKING else if (speaking) OrbMode.SPEAKING else OrbMode.IDLE)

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

private const val GRID = 28
private class IconDots(val x: FloatArray, val y: FloatArray, val lum: FloatArray)

/** Ein 3D-Zeichen aus Avens Punkten: leise im Grund, gedecktes Blau und Weiß (17.12.2026, 16:47 Uhr). So sehen leere Seiten aus. */
@Composable
fun DotIcon(@DrawableRes icon: Int, modifier: Modifier = Modifier, size: Dp = 100.dp) {
    val context = LocalContext.current
    val calm = isCalm()
    val clock = rememberClock(calm)
    val dark = Schifta.colors.isDark
    val dots by produceState<IconDots?>(null, icon) {
        value = withContext(Dispatchers.Default) {
            runCatching {
                val image = ContextCompat.getDrawable(context, icon) ?: return@runCatching null
                val bitmap = Bitmap.createBitmap(GRID, GRID, Bitmap.Config.ARGB_8888)
                val fit = GRID.toFloat() / max(image.intrinsicWidth, image.intrinsicHeight)
                val w = (image.intrinsicWidth * fit).toInt(); val h = (image.intrinsicHeight * fit).toInt()
                image.mutate().setBounds((GRID - w) / 2, (GRID - h) / 2, (GRID + w) / 2, (GRID + h) / 2)
                image.draw(BitmapCanvas(bitmap))
                val xs = ArrayList<Float>(); val ys = ArrayList<Float>(); val ls = ArrayList<Float>()
                for (row in 0 until GRID) for (col in 0 until GRID) {
                    val p = bitmap.getPixel(col, row)
                    if ((p ushr 24) < 90) continue
                    xs += (col + 0.5f) / GRID - 0.5f
                    ys += (row + 0.5f) / GRID - 0.5f
                    ls += (0.3f * ((p shr 16) and 255) + 0.59f * ((p shr 8) and 255) + 0.11f * (p and 255)) / 255f
                }
                IconDots(xs.toFloatArray(), ys.toFloatArray(), ls.toFloatArray())
            }.getOrNull()
        }
    }
    Canvas(modifier.size(size)) {
        val d = dots ?: return@Canvas
        val now = if (calm) 60f else clock()
        val s = this.size.width
        for (i in d.x.indices) {
            val lag = ((i * 37) % 29) / 28f
            val raw = clamp((now - lag * 0.7f) / 1.1f)
            val e = 1 - (1 - raw).pow(3)
            val away = 1.6f + ((i * 53) % 17) / 9f
            val breath = 1 + 0.02f * sin(now * 1.6f + i * 0.4f)
            val turn = (1 - e) * 1.2f
            val ox = d.x[i] * (away + (1 - away) * e) * breath
            val oy = d.y[i] * (away + (1 - away) * e) * breath
            val x = ox * cos(turn) - oy * sin(turn)
            val y = ox * sin(turn) + oy * cos(turn)
            val l = d.lum[i]
            // Im Hellen dunkle, im Dunkeln helle Punkte: die Form kommt aus dem Licht des Bildes.
            val tone = if (dark) Color(0.24f + 0.47f * l, 0.33f + 0.46f * l, 0.52f + 0.43f * l) else Color(0.38f + 0.48f * l, 0.49f + 0.39f * l, 0.74f + 0.22f * l)
            drawCircle(tone.copy(alpha = 0.8f * (0.25f + 0.75f * e)), s / GRID * 0.36f, Offset(s / 2 + x * s, s / 2 + y * s))
        }
    }
}
