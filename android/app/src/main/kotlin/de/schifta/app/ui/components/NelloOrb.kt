package de.schifta.app.ui.components

import android.graphics.Bitmap
import android.graphics.Paint
import android.os.Build
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import de.schifta.app.ui.theme.Schifta
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Nello als blaue Seide, dieselbe wie auf der Website (Stefan, 31.12.2026, 14:58: „das neue von der Website nehmen, überall in der App").
 * Eine Scheibe aus Stoff dreht und faltet sich in einem unsichtbaren Ball: flach zart, von der Seite gesehen satt. Dieselbe Rechnung wie im
 * Web (`src/lib/orb.ts`) und auf dem iPhone (`NelloOrb.swift`): Änderungen immer an allen drei Stellen. Android rechnet das Netz selbst und
 * zeichnet es als Dreiecke, so sieht Nello auf jeder Version gleich aus (Schattierer für Netze gibt es erst ab Android 14).
 */
enum class OrbMode(val flow: Float) { IDLE(1f), LISTENING(1.3f), THINKING(2.3f), SEARCHING(1.8f), CREATING(1.4f), SPEAKING(2.7f) }

private class OrbSim(mode: OrbMode) {
    var clock = 2f; var flow = 5.2f; var build = 0f; var level = 0.05f
    /** 0 Stoff, 1 Haken: derselbe Stoff zieht sich zum Haken zusammen (Stefan, 26.12.2026, 23:01), nie ein Kreis drumherum. */
    var morph = 0f
    val soft get() = morph * morph * morph * (morph * (morph * 6 - 15) + 10)
    private var speed = mode.flow
    val w = FloatArray(6) { if (it == mode.ordinal) 1f else 0f }
    fun still(mode: OrbMode, done: Boolean) { morph = if (done) 1f else 0f; for (i in w.indices) w[i] = if (i == mode.ordinal) 1f else 0f }
    fun step(dt: Float, mode: OrbMode, done: Boolean) {
        morph = min(1f, max(0f, morph + (if (done) dt else -dt) / 0.72f))
        val ease = 1 - exp(-dt * 3.2f)
        clock += dt
        speed += (mode.flow - speed) * ease
        for (i in w.indices) w[i] += ((if (i == mode.ordinal) 1f else 0f) - w[i]) * ease
        flow += speed * dt
        // Eine angefangene Falte läuft immer zu Ende.
        if (mode == OrbMode.CREATING || build > 0f) {
            build += dt / 2.4f
            if (build >= 1f) build = if (mode == OrbMode.CREATING) build - 1f else 0f
        }
        val z = clock
        val goal = when (mode) {
            // Gut vier Silben je Sekunde, ungleich betont.
            OrbMode.SPEAKING -> abs(sin(z * 13.2f)).pow(1.3f) * (0.62f + 0.38f * sin(z * 5.1f + 1.3f)) * (if (sin(z * 2.3f) > -0.86f) 1f else 0.1f)
            OrbMode.LISTENING -> 0.25f + 0.25f * sin(z * 3.1f) * sin(z * 1.7f)
            else -> 0.05f + 0.05f * sin(z * 1.1f)
        }
        level += (goal - level) * (1 - exp(-dt * 18))
    }
}

@Composable
fun NelloOrb(size: Dp, modifier: Modifier = Modifier, mode: OrbMode = OrbMode.IDLE, done: Boolean = false) {
    val calm = isCalm()
    val dark = Schifta.colors.isDark
    val small = size < 60.dp
    val sim = remember { OrbSim(mode) }
    val now by rememberUpdatedState(mode)
    val ready by rememberUpdatedState(done)
    var frame by remember { mutableLongStateOf(0L) }
    LaunchedEffect(calm) {
        if (calm) return@LaunchedEffect
        var last = 0L
        // Kleine mit halbem Takt: man sieht keinen Unterschied, und es spart Strom.
        val gap = if (small) 30_000_000L else 0L
        while (true) withFrameNanos { t ->
            if (t - last >= gap) {
                sim.step(min(0.05f, if (last == 0L) 0.016f else (t - last) / 1e9f), now, ready)
                last = t
                frame = t
            }
        }
    }
    if (calm) sim.still(mode, done)
    val silk = remember(small) { Silk(if (small) 26 else 44) }
    Canvas(modifier.size(size)) {
        frame // liest den Takt: jedes neue Bild zeichnet neu
        drawIntoCanvas { silk.draw(it.nativeCanvas, sim, this.size.minDimension, small, dark) }
    }
}

/** Das Netz aus Stoff: je Bild einmal gefaltet, eingefärbt und gezeichnet, erst die Rückseiten, dann die Vorderseiten. */
private class Silk(private val n: Int) {
    private val row = n + 1
    private val count = row * row
    // Ort jeder Masche auf der flachen Scheibe und auf dem Haken, einmal gerechnet.
    private val gx = FloatArray(count); private val gy = FloatArray(count)
    private val mx = FloatArray(count); private val my = FloatArray(count)
    private val hx = FloatArray(count); private val hy = FloatArray(count)
    private val px = FloatArray(count); private val py = FloatArray(count); private val pz = FloatArray(count)
    private val at = FloatArray(count * 2)
    private val tint = IntArray(count * 2)
    private val back = ShortArray(n * n * 6); private val front = ShortArray(n * n * 6)
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = -1 }
    private var woven = 0f
    private var sheet: Bitmap? = null

    /** Die äußerste Reihe ist nur zwei, drei Bildpunkte breit und läuft ins Nichts aus: das glättet den Rand. */
    private fun weave(size: Float) {
        if (woven == size) return
        woven = size
        val rim = min(0.4f / n, 2.6f / max(1f, size)) * 2f
        fun line(i: Int) = when (i) { 0 -> -1f; n -> 1f; else -> (1f - rim) * ((i - 1f) / (n - 2f) * 2f - 1f) }
        for (y in 0 until row) for (x in 0 until row) {
            val k = y * row + x; val a = line(x); val b = line(y)
            gx[k] = a; gy[k] = b
            if (abs(a) > abs(b)) { val w = 0.785398f * b / a; mx[k] = a * cos(w); my[k] = a * sin(w) }
            else if (b == 0f) { mx[k] = 0f; my[k] = 0f }
            else { val w = 0.785398f * a / b; mx[k] = b * sin(w); my[k] = b * cos(w) }
            tick(k, a, b)
        }
    }

    /** Der Haken als Band: entlang der Striche, quer dazu die Breite, die Enden rund. */
    private fun tick(k: Int, a: Float, b: Float) {
        val ex = 0.38f; val ey = -0.4f; val fx = 0.76f; val fy = 0.87f; val thick = 0.19f
        val l1 = sqrt(ex * ex + ey * ey); val l2 = sqrt(fx * fx + fy * fy)
        val w = -thick + (l1 + l2 + 2 * thick) * (a * 0.5f + 0.5f)
        val cx = if (w < l1) -0.56f + ex / l1 * w else -0.18f + fx / l2 * (w - l1)
        val cy = if (w < l1) -0.02f + ey / l1 * w else -0.42f + fy / l2 * (w - l1)
        val s = step(l1 - 0.12f, l1 + 0.12f, w)
        var rx = ex / l1 * (1 - s) + fx / l2 * s; var ry = ey / l1 * (1 - s) + fy / l2 * s
        val rl = sqrt(rx * rx + ry * ry); rx /= rl; ry /= rl
        val cap = max(max(-w, w - l1 - l2), 0f) / thick
        val wide = b * thick * sqrt(max(0f, 1 - cap * cap))
        hx[k] = cx - ry * wide; hy[k] = cy + rx * wide
    }

    private fun step(a: Float, b: Float, v: Float): Float { val x = ((v - a) / (b - a)).coerceIn(0f, 1f); return x * x * (3 - 2 * x) }

    fun draw(canvas: android.graphics.Canvas, sim: OrbSim, size: Float, small: Boolean, dark: Boolean) {
        if (size < 2f) return
        weave(size)
        fold(sim, size, small)
        colour(sim, small, dark)
        var b = 0; var f = 0
        for (y in 0 until n) for (x in 0 until n) {
            val k = y * row + x
            for (h in 0..1) {
                val p = if (h == 0) k else k + 1; val q = if (h == 0) k + 1 else k + row + 1; val r = k + row
                val area = (at[q * 2] - at[p * 2]) * (at[r * 2 + 1] - at[p * 2 + 1]) - (at[r * 2] - at[p * 2]) * (at[q * 2 + 1] - at[p * 2 + 1])
                // Auf dem Bildschirm zeigt y nach unten: vorne liegt, was hier negativ ist.
                if (area < 0f) { front[f++] = p.toShort(); front[f++] = q.toShort(); front[f++] = r.toShort() } else { back[b++] = p.toShort(); back[b++] = q.toShort(); back[b++] = r.toShort() }
            }
        }
        if (Build.VERSION.SDK_INT >= 29 || !canvas.isHardwareAccelerated) { mesh(canvas, back, b); mesh(canvas, front, f); return }
        // Vor Android 10 kann die Grafikeinheit keine Dreiecke mit Farben: dann erst auf ein Bild, etwas größer als Nello, und dieses zeichnen.
        val room = size * 0.15f; val side = (size + 2 * room).toInt() + 1
        val to = sheet?.takeIf { it.width == side } ?: Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888).also { sheet = it }
        to.eraseColor(0)
        val c = android.graphics.Canvas(to); c.translate(room, room)
        mesh(c, back, b); mesh(c, front, f)
        canvas.drawBitmap(to, -room, -room, null)
    }

    private fun mesh(c: android.graphics.Canvas, index: ShortArray, used: Int) {
        if (used > 0) c.drawVertices(android.graphics.Canvas.VertexMode.TRIANGLES, count * 2, at, 0, null, 0, tint, 0, index, 0, used, paint)
    }

    private fun fold(s: OrbSim, size: Float, small: Boolean) {
        val t = s.flow
        val hears = s.w[1]; val thinks = s.w[2]; val seeks = s.w[3]; val builds = s.w[4]; val speaks = s.w[5]
        val calm = if (small) 1 - 0.5f * min(1f, thinks + seeks * 0.5f + builds * 0.4f) else 0f
        val loose = 1 - calm
        val loud = max(0f, s.level)
        val radius = (1 - 0.13f * speaks - 0.08f * hears + 0.13f * loud * min(1f, speaks + hears)) * size / 2
        val roam = seeks / max(0.001f, seeks + hears)
        val dx = 0.5f * sin(s.clock * 1.3f) * roam; val dy = 0.42f * sin(s.clock * 0.9f + 1.2f) * roam
        val press = min(1f, 0.42f * hears + 1.05f * seeks)
        val crease = 1.15f * sin(PI.toFloat() * s.build); val where = -1.5f + 3f * s.build
        val morph = s.soft
        val a0 = 0.55f * sin(t * 0.31f); val a1 = 0.95f * sin(t * 0.47f + 1); val a2 = 0.8f * sin(t * 0.23f + 2)
        val b0 = 0.5f * sin(t * 0.37f + 4); val b1 = 0.9f * sin(t * 0.29f + 0.5f); val b2 = 0.7f * sin(t * 0.41f)
        val c0 = 0.2f * sin(t * 0.33f); val c1 = 0.17f * sin(t * 0.27f + 1.3f); val c2 = 0.5f * sin(t * 0.21f + 0.6f)
        for (k in 0 until count) {
            val x = mx[k]; val y = my[k]
            var w1 = 0f; var w2 = 0f
            if (loose > 0f) {
                w1 += loose * (a0 + a1 * sin(1.5f * y + t * 0.6f) + a2 * x)
                w2 += loose * (b0 + b1 * sin(1.7f * x - t * 0.5f) + b2 * y)
            }
            if (calm > 0f) {
                w1 += calm * (c0 + 0.34f * sin(1.8f * y + t * 0.3f) * x * x)
                w2 += calm * (c1 + c2 * step(0.35f, 1f, abs(y)) * y)
            }
            if (s.build > 0f) { val run = x + 0.16f * sin(2.2f * y + t * 0.4f) - where; w1 += crease * exp(-run * run * 9) }
            if (press > 0.01f) {
                val zx = x - dx; val zy = y - dy; val l = sqrt(zx * zx + zy * zy)
                val g = press * exp(-l * l * 3.4f); val ring = 0.3f * sin(8.5f * l - t * 3.4f) / (l + 0.12f)
                w1 += g * (1.1f * zx + ring * zx); w2 -= g * (1.1f * zy + ring * zy)
            }
            val cy = cos(w1); val sy = sin(w1); val cx = cos(w2); val sx = sin(w2)
            var ox = cy * x; val z1 = -sy * x
            var oy = cx * y - sx * z1; var oz = cx * z1 + sx * y
            if (morph > 0f) { ox += (hx[k] - ox) * morph; oy += (hy[k] - oy) * morph; oz *= 1 - morph }
            px[k] = ox; py[k] = oy; pz[k] = oz
            at[k * 2] = size / 2 + ox * radius; at[k * 2 + 1] = size / 2 - oy * radius
        }
    }

    private fun colour(s: OrbSim, small: Boolean, dark: Boolean) {
        val t = s.flow; val d = 0.25f * sin(t * 0.13f); val cd = cos(d); val sd = sin(d)
        val sway = 0.14f * sin(t * 0.19f + 1); val morph = s.soft
        val strength = 1.25f + 0.35f * s.w[5] + 0.25f * max(0f, s.level) + (if (dark) 0.35f else 0f) + (if (small) 0.7f else 0f)
        for (y in 0 until row) for (x in 0 until row) {
            val k = y * row + x
            if (x == 0 || y == 0 || x == n || y == n) { tint[k] = 0; continue }
            // Wie schräg der Stoff hier zum Auge steht: aus den Nachbarn im Netz.
            val l = k - 1; val r = k + 1; val u = k - row; val o = k + row
            val ax = px[r] - px[l]; val ay = py[r] - py[l]; val az = pz[r] - pz[l]
            val bx = px[o] - px[u]; val by = py[o] - py[u]; val bz = pz[o] - pz[u]
            val nx = ay * bz - az * by; val ny = az * bx - ax * bz; val nz = ax * by - ay * bx
            val face = abs(nz) / max(1e-7f, sqrt(nx * nx + ny * ny + nz * nz))
            val a = mx[k] * cd + my[k] * sd; val b = -mx[k] * sd + my[k] * cd
            val v = a + 0.2f * sin(1.9f * b + t * 0.27f) + sway
            // Farbband quer über den Stoff, nur Blau: Hellblau, Blau, Dunkelblau, Eisblau. Auf Schwarz satter, sonst wirkte er grau.
            cr = 0.36f; cg = 0.74f; cb = 1f
            mix(step(-0.24f, 0.04f, v), 0.16f, 0.5f, 0.98f)
            if (dark) {
                mix(step(-0.04f, 0.13f, v), 0.1f, 0.27f, 0.86f); mix(step(0.15f, 0.36f, v), 0.24f, 0.54f, 1f); mix(step(0.32f, 0.64f, v), 0.5f, 0.78f, 1f)
            } else {
                mix(step(-0.04f, 0.13f, v), 0.07f, 0.2f, 0.68f); mix(step(0.15f, 0.36f, v), 0.45f, 0.62f, 0.98f); mix(step(0.32f, 0.64f, v), 0.78f, 0.88f, 1f)
            }
            if (morph > 0f) { val h = step(-1f, 1f, v); mix(morph * 0.85f, 0.12f + 0.32f * h, 0.48f + 0.26f * h, 0.94f + 0.06f * h) }
            val e1 = (v + 0.2f) / 0.36f; val e2 = (v - 0.12f) / 0.17f
            var dense = 0.05f + 0.3f * exp(-e1 * e1) + 0.42f * exp(-e2 * e2) + 0.17f * step(0.1f, 0.6f, v)
            if (dark) dense += 0.2f
            dense *= 0.2f + 0.8f * (0.72f + 0.28f * sin(1.4f * b - t * 0.2f))
            val thick = min(1f / max(face, 0.1f), 7f)
            var alpha = 1 - exp(-dense * strength * (0.55f * thick + 0.225f * thick * thick + 0.25f))
            alpha += (1 - alpha) * morph
            tint[k] = (byte(alpha) shl 24) or (byte(cr) shl 16) or (byte(cg) shl 8) or byte(cb)
        }
    }

    // Die Farbe der Masche, die gerade dran ist. Felder statt neuer Objekte: das läuft tausendfach je Bild.
    private var cr = 0f; private var cg = 0f; private var cb = 0f
    private fun mix(q: Float, r: Float, g: Float, b: Float) { cr += (r - cr) * q; cg += (g - cg) * q; cb += (b - cb) * q }
    private fun byte(v: Float) = (v * 255f + 0.5f).toInt().coerceIn(0, 255)
}
