package de.schifta.app.ui.components

import android.graphics.RuntimeShader
import android.os.Build
import androidx.annotation.RequiresApi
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import de.schifta.app.ui.theme.Schifta
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Nellos Kugel aus flüssigem Glas (Stefan, 26.12.2026, 22:25: „nimm statt Aven mit Gitter diese Orb"). Dieselbe Rechnung wie im Web
 * (`src/lib/orb.ts`, dort steht auch die Herkunft: „Voice Orb" aus beUI, MIT) und auf dem iPhone (`NelloOrb.swift`): Änderungen immer an
 * allen drei Stellen. Schattierer kann Android ab Version 13; davor steht eine ruhige Glaskugel aus Verläufen, die sich langsam dreht.
 */
enum class OrbMode(val flow: Float) { IDLE(0.25f), LISTENING(0.45f), THINKING(0.5f), SEARCHING(0.9f), CREATING(0.35f), SPEAKING(0.9f) }

private class OrbSim(mode: OrbMode) {
    var time = 0f; var clock = 2f; var flow = 7f; var rin = 0.3f; var rout = 0.3f; var spin = 1f; var build = 0.3f; var level = 0.15f
    /** 0 Kugel, 1 Haken: dasselbe Glas zieht sich zum Haken zusammen (Stefan, 26.12.2026, 23:01), nie ein Kreis drumherum. */
    var morph = 0f
    val soft get() = morph * morph * morph * (morph * (morph * 6 - 15) + 10)
    private var speed = mode.flow
    val w = FloatArray(6) { if (it == mode.ordinal) 1f else 0f }
    fun still(mode: OrbMode, done: Boolean) { morph = if (done) 1f else 0f; for (i in w.indices) w[i] = if (i == mode.ordinal) 1f else 0f }
    fun step(dt: Float, mode: OrbMode, done: Boolean) {
        morph = min(1f, max(0f, morph + (if (done) dt else -dt) / 0.72f))
        val ease = 1 - exp(-dt * 2.5f)
        time += dt; clock += dt
        speed += (mode.flow - speed) * ease
        if (mode == OrbMode.CREATING && w[4] < 0.02f) build = 0f
        for (i in w.indices) w[i] += ((if (i == mode.ordinal) 1f else 0f) - w[i]) * ease
        flow += speed * dt
        build = (build + dt / 4.6f) % 1f
        spin = (spin + 0.8f * dt) % (2 * PI.toFloat())
        val ms = clock * 1000
        val wobble = abs(sin(ms / 140) * sin(ms / 53 + 1))
        val goal = when (mode) { OrbMode.SPEAKING -> 0.2f + 0.8f * wobble; OrbMode.LISTENING -> 0.1f + 0.35f * wobble; else -> 0.08f * (0.5f + 0.5f * sin(ms / 900)) }
        level += (goal - level) * (1 - exp(-dt * 11))
        rin = (rin + (0.4f + 0.5f * level) * dt) % 1f
        rout = (rout + (0.4f + 0.8f * level) * dt) % 1f
    }
}

private val NIGHT = listOf(Color(0xFFF3F6FB), Color(0xFFECD9B6), Color(0xFFA5C3F4), Color(0xFF8FA3C4))
private val DAY = listOf(Color(0xFFFFFFFF), Color(0xFFECD9B6), Color(0xFF9CBCF0), Color(0xFFA3B1C8))

@Composable
fun NelloOrb(size: Dp, modifier: Modifier = Modifier, mode: OrbMode = OrbMode.IDLE, done: Boolean = false) {
    val calm = isCalm()
    val dark = Schifta.colors.isDark
    val sim = remember { OrbSim(mode) }
    val now by rememberUpdatedState(mode)
    val ready by rememberUpdatedState(done)
    var frame by remember { mutableLongStateOf(0L) }
    LaunchedEffect(calm) {
        if (calm) return@LaunchedEffect
        var last = 0L
        // Kleine Kugeln mit halbem Takt: man sieht keinen Unterschied, und es spart Strom.
        val gap = if (size < 60.dp) 30_000_000L else 0L
        while (true) withFrameNanos { t ->
            if (t - last >= gap) {
                sim.step(min(0.05f, if (last == 0L) 0.016f else (t - last) / 1e9f), now, ready)
                last = t
                frame = t
            }
        }
    }
    if (calm) sim.still(mode, done)
    val colors = if (dark) NIGHT else DAY
    val glass = if (Build.VERSION.SDK_INT >= 33) remember { Glass() } else null
    Canvas(modifier.size(size)) {
        frame // liest den Takt: jedes neue Bild zeichnet neu
        scale(1 + 0.08f * max(0f, sim.level)) {
            if (Build.VERSION.SDK_INT >= 33 && glass != null) drawRect(glass.brush(sim, colors, this.size.minDimension)) else plain(sim, colors)
        }
    }
}

@RequiresApi(33)
private class Glass {
    private val shader = RuntimeShader(SOURCE)
    fun brush(s: OrbSim, c: List<Color>, px: Float): Brush {
        c.forEachIndexed { i, k -> shader.setFloatUniform("uC$i", k.red, k.green, k.blue) }
        shader.setFloatUniform("uTime", s.time); shader.setFloatUniform("uFlow", s.flow); shader.setFloatUniform("uClock", s.clock)
        shader.setFloatUniform("uLevel", max(0f, s.level)); shader.setFloatUniform("uIn", s.rin); shader.setFloatUniform("uOut", s.rout)
        shader.setFloatUniform("uSpin", s.spin); shader.setFloatUniform("uBuild", s.build); shader.setFloatUniform("uPx", px); shader.setFloatUniform("uMorph", s.soft)
        shader.setFloatUniform("uW0", s.w[0], s.w[1], s.w[2], s.w[3]); shader.setFloatUniform("uW1", s.w[4], s.w[5])
        return ShaderBrush(shader)
    }
}

/** Vor Android 13: Glas aus drei Verläufen, das Licht wandert langsam herum. */
private fun DrawScope.plain(s: OrbSim, c: List<Color>) {
    val r = size.minDimension / 2
    drawCircle(c[0], r)
    rotate(s.flow * 40f) {
        drawCircle(Brush.radialGradient(listOf(c[2], c[2].copy(alpha = 0f)), Offset(size.width * 0.32f, size.height * 0.4f), r * 1.1f), r)
        drawCircle(Brush.radialGradient(listOf(c[3].copy(alpha = 0.9f), c[3].copy(alpha = 0f)), Offset(size.width * 0.72f, size.height * 0.62f), r * 0.95f), r)
        drawCircle(Brush.radialGradient(listOf(c[1].copy(alpha = 0.85f), c[1].copy(alpha = 0f)), Offset(size.width * 0.42f, size.height * 0.84f), r * 0.75f), r)
    }
    drawCircle(Brush.radialGradient(listOf(Color.White.copy(alpha = 0.85f), Color.White.copy(alpha = 0f)), Offset(size.width * 0.34f, size.height * 0.26f), r * 0.42f), r)
}

private const val SOURCE = """
uniform float3 uC0; uniform float3 uC1; uniform float3 uC2; uniform float3 uC3;
uniform float uTime; uniform float uFlow; uniform float uClock; uniform float uLevel; uniform float uIn; uniform float uOut; uniform float uSpin; uniform float uBuild; uniform float uPx; uniform float uMorph;
uniform float4 uW0; uniform float2 uW1;
const float TAU = 6.2831853;
float hash(float3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(float3 p) {
  float3 i = floor(p); float3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + float3(1.0, 0.0, 0.0)), f.x), mix(hash(i + float3(0.0, 1.0, 0.0)), hash(i + float3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash(i + float3(0.0, 0.0, 1.0)), hash(i + float3(1.0, 0.0, 1.0)), f.x), mix(hash(i + float3(0.0, 1.0, 1.0)), hash(i + float3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float fbm(float3 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + float3(1.7, 9.2, 3.4); a *= 0.5; }
  return v;
}
half4 main(float2 at) {
  float2 p = float2(at.x, uPx - at.y) / uPx * 2.0 - 1.0;
  float r = length(p);
  float m = uMorph;
  float2 ka = p - float2(-0.56, -0.02); float2 la = float2(0.38, -0.4); ka -= la * clamp(dot(ka, la) / dot(la, la), 0.0, 1.0);
  float2 kb = p - float2(-0.18, -0.42); float2 lb = float2(0.76, 0.87); kb -= lb * clamp(dot(kb, lb) / dot(lb, lb), 0.0, 1.0);
  float2 k = dot(ka, ka) < dot(kb, kb) ? ka : kb;
  float d = mix(r - 1.0, length(k) - 0.2, m);
  float alpha = 1.0 - smoothstep(-4.0 / uPx, 0.0, d);
  if (alpha <= 0.0) { return half4(0.0); }
  float t = clamp(1.0 + d / mix(1.0, 0.2, m), 0.0, 1.0);
  float2 g = normalize(mix(p / max(r, 0.0001), k / max(length(k), 0.0001), m) + float2(0.0001, 0.0));
  float3 n = float3(g * t, sqrt(max(0.0, 1.0 - t * t)));
  float a = atan(p.y, p.x);
  float3 q = n * 0.9 + float3(0.0, 0.0, uFlow * 0.3);
  float3 warp = float3(fbm(q + uFlow * 0.15), fbm(q + 4.3), fbm(q - uFlow * 0.12));
  float field = fbm(q + warp * (0.9 + uLevel * 1.8));
  float ribIdle = pow(0.5 + 0.5 * sin(field * 9.0 + uFlow * 0.6), 18.0) + 0.45 * pow(0.5 + 0.5 * sin(field * 5.0 - uFlow * 0.4 + 2.0), 30.0);
  float ribListen = pow(0.5 + 0.5 * sin(field * 2.5 + r * 16.0 + uIn * TAU), 12.0) * smoothstep(0.05, 0.6, r);
  float ribThink = pow(0.5 + 0.5 * sin(2.0 * a + r * 7.0 - uSpin + field * 3.0), 10.0);
  float2 seek = float2(0.5 * sin(uClock * 1.3), 0.42 * sin(uClock * 0.9 + 1.2));
  float2 ds = p - seek;
  float ping = fract(uClock * 1.4);
  float pw = (length(ds) - ping * 0.4) * 28.0;
  float ribSearch = 1.3 * exp(-dot(ds, ds) * 16.0) + 0.7 * exp(-pw * pw) * (1.0 - ping) + 0.12 * ribIdle;
  float lines = pow(0.5 + 0.5 * sin(n.y * 26.0 + field * 0.8), 10.0);
  float front = mix(-1.15, 1.15, smoothstep(0.0, 0.5, uBuild));
  float melt = smoothstep(0.72, 0.92, uBuild);
  float wound = (1.0 - smoothstep(front - 0.05, front + 0.05, n.y)) * (1.0 - melt);
  float ew = (n.y - front) * 12.0;
  float ribCreate = mix(ribIdle * 0.35, lines, wound) + exp(-ew * ew) * (1.0 - smoothstep(0.44, 0.5, uBuild));
  float ribSpeak = pow(0.5 + 0.5 * sin(field * 1.5 + r * 8.0 - uOut * TAU), 4.0) * (0.55 + 0.8 * uLevel);
  float ribbon = ribIdle * uW0.x + ribListen * uW0.y + ribThink * uW0.z + ribSearch * uW0.w + ribCreate * uW1.x + ribSpeak * uW1.y;
  float3 L = normalize(mix(float3(-0.45, 0.6, 0.65), float3(seek * 1.2, 0.55), uW0.w));
  float diffuse = max(dot(n, L), 0.0);
  float cloud = smoothstep(0.3, 0.72, field);
  float blend = smoothstep(0.3, 0.7, 0.5 + 0.5 * sin(field * 7.0 + n.x * 1.7 - n.y * 1.3 + warp.x * 3.0 + uTime * 0.12));
  float3 tint = mix(uC1, uC2, blend);
  float3 body = mix(uC0, float3(0.36, 0.66, 0.97), m * 0.78);
  float3 col = mix(body, tint, clamp(cloud * (0.34 + 0.3 * uLevel) - 0.1 * m, 0.0, 1.0));
  col = mix(col, mix(uC2, uC1, blend), clamp(ribbon * (0.42 + 0.3 * uLevel), 0.0, 0.8));
  col *= 0.9 + 0.13 * diffuse;
  float rim = pow(1.0 - n.z, 2.4);
  float side = 0.5 + 0.5 * dot(g, float2(0.42, -0.9));
  col = mix(col, uC3, rim * (0.34 + 0.5 * side - 0.12 * m));
  col += float3(1.0) * exp(-pow((t - 0.84) * 9.0, 2.0)) * side * 0.2;
  float key = pow(max(dot(n, normalize(float3(-0.42, 0.62, 0.66))), 0.0), 60.0);
  float soft = pow(max(dot(n, normalize(float3(-0.35, 0.75, 0.56))), 0.0), 6.0);
  col = min(float3(1.0), col + float3(1.0) * (key * 0.9 + soft * 0.1));
  return half4(half3(col * alpha), half(alpha));
}
"""
