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
enum class OrbMode(val flow: Float) { IDLE(0.55f), LISTENING(0.75f), THINKING(0.9f), SEARCHING(1.25f), CREATING(0.65f), SPEAKING(1.2f) }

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

private val NIGHT = listOf(Color(0xFFFBFCFE), Color(0xFFF8E8C6), Color(0xFFA4D2FD), Color(0xFFA4D2FD))
private val DAY = listOf(Color(0xFFFFFFFF), Color(0xFFF9EBCD), Color(0xFF96CBFD), Color(0xFF96CBFD))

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
  // Die Form lebt ganz leicht, wie ein Tropfen.
  float rip = (noise(float3(p / max(r, 0.0001) * 0.8, uFlow * 0.7)) - 0.5) * (0.032 + 0.06 * uLevel);
  float d = mix(r - 0.98 + rip, length(k) - 0.2, m);
  float alpha = 1.0 - smoothstep(-0.035 - 4.0 / uPx, 0.0, d);
  if (alpha <= 0.0) { return half4(0.0); }
  float t = clamp(1.0 + d / mix(1.0, 0.2, m), 0.0, 1.0);
  float2 g = normalize(mix(p / max(r, 0.0001), k / max(length(k), 0.0001), m) + float2(0.0001, 0.0));
  float3 n = float3(g * t, sqrt(max(0.0, 1.0 - t * t)));
  // Perle aus Licht (Stefan, 26.12.2026, 23:44: „viel heller, weißer, geiler animiert"): fast ganz weiß. Darin ziehen zwei zarte hellblaue
  // Schleier und ein Hauch Sand auf eigenen Bahnen umeinander, ein weißer Kern atmet mit. Kein Rand, kein Glanzpunkt.
  float w0 = noise(float3(p * 1.5, uFlow * 0.5)) - 0.5;
  float w9 = noise(float3(p * 1.5 + 7.3, uFlow * 0.43)) - 0.5;
  float2 q = p + float2(w0, w9) * 0.75;
  float turn = uFlow * 0.9 + uW0.z * uSpin;
  float2 a1 = q - float2(cos(turn), sin(turn)) * 0.66;
  float2 a2 = q - float2(cos(turn * 0.7 + 2.5), sin(turn * 0.7 + 2.5)) * 0.72;
  float2 a3 = q - float2(cos(-turn * 0.55 + 4.4), sin(-turn * 0.55 + 4.4)) * 0.7;
  float blue = exp(-dot(a1, a1) * 2.6) + 0.72 * exp(-dot(a2, a2) * 3.4);
  float sand = exp(-dot(a3, a3) * 3.2);
  float2 seek = float2(0.5 * sin(uClock * 1.3), 0.42 * sin(uClock * 0.9 + 1.2));
  float band = n.y - mix(-1.5, 1.5, uBuild);
  float wave = uW0.y * (0.5 + 0.5 * sin(r * 7.0 + uIn * TAU)) + uW1.y * (0.5 + 0.5 * sin(r * 5.5 - uOut * TAU)) * (0.5 + 0.7 * uLevel)
             + uW0.w * exp(-dot(p - seek, p - seek) * 5.0) * 1.2 + uW1.x * exp(-band * band * 5.0) * 1.1;
  float3 body = mix(uC0, float3(0.36, 0.66, 0.97), m * 0.8);
  float3 col = mix(body, uC1, clamp(sand * 0.55, 0.0, 1.0) * (1.0 - 0.6 * m));
  col = mix(col, uC2, clamp(blue * (0.5 + 0.25 * uLevel) + wave * 0.34, 0.0, 1.0) * (1.0 - 0.5 * m));
  // Zum Rand hin ein Hauch Blau, damit sie auch auf Weiß eine Form hat; in der Mitte bleibt es hell.
  col = mix(col, uC2, t * t * t * t * 0.34 * (1.0 - m));
  float2 a4 = q + float2(0.22, -0.3) * (0.9 + 0.1 * sin(uClock * 1.1));
  col = mix(col, float3(1.0), exp(-dot(a4, a4) * 3.0) * 0.85 * (1.0 - m));
  // Liquid Glass (Stefan, 30.12.2026, 02:44), wie am iPhone: Tiefe unten rechts, Lichtband innen am Rand, feine Kante, Glanzfenster oben links.
  float gl = 1.0 - m;
  float3 deep = float3(0.30, 0.56, 0.98); float3 ink = float3(0.16, 0.36, 0.86);
  float low = clamp(n.x * 0.42 - n.y * 0.78 + 0.12, 0.0, 1.0);
  col = mix(col, deep, low * low * (0.3 + 0.7 * t * t) * 0.9 * gl);
  col = mix(col, ink, low * low * low * pow(t, 5.0) * 0.62 * gl);
  float cd = (t - 0.86) / 0.07; float cl = clamp(n.x * 0.5 - n.y * 0.85, 0.0, 1.0);
  col = mix(col, float3(0.9, 0.97, 1.0), clamp(exp(-cd * cd) * cl * cl * 0.95, 0.0, 1.0) * gl);
  col = mix(col, deep, clamp((t - 0.93) / 0.06, 0.0, 1.0) * 0.45 * gl);
  float rim = clamp((t - 0.88) / 0.06, 0.0, 1.0) * (1.0 - clamp((t - 0.955) / 0.03, 0.0, 1.0));
  float rd = 0.28 + 0.72 * pow(clamp(dot(g, float2(-0.5, 0.86)), 0.0, 1.0), 1.5);
  col = mix(col, float3(1.0), rim * rd * 0.8 * gl);
  float2 hp = p - float2(-0.36, 0.5); float2 hr = float2(hp.x * 0.82 + hp.y * 0.57, -hp.x * 0.57 + hp.y * 0.82);
  float hb = hr.y + hr.x * hr.x * 1.1;
  float spec = clamp(exp(-(hr.x * hr.x * 6.0 + hb * hb * 70.0)) * 1.5, 0.0, 1.0);
  col = mix(col, float3(1.0), spec * 0.92 * clamp((0.97 - t) / 0.1, 0.0, 1.0) * gl);
  float2 s2 = p - float2(0.47, -0.53);
  col = mix(col, float3(1.0), exp(-dot(s2, s2) * 60.0) * 0.5 * gl);
  col = min(float3(1.0), col + float3(1.0) * pow(max(dot(n, normalize(float3(-0.4, 0.62, 0.68))), 0.0), 3.0) * (0.04 + 0.18 * m));
  return half4(half3(col * alpha), half(alpha));
}
"""
