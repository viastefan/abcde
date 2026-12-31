package de.schifta.app.ui.theme

import android.graphics.RuntimeShader
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.foundation.background
import de.schifta.app.ui.components.isCalm
import kotlin.math.cos
import kotlin.math.sin

// Die Farben der Tarife wie auf dem iPhone (`Design/PlanGround.swift`) und der Website: Plus in unserem Blau, Ultra lebendig.

/** Grund eines Tarifs: „team" ist Plus, „ultra" bewegt. Darauf steht immer Weiß. */
@Composable
fun PlanGround(tarif: String, modifier: Modifier = Modifier) {
    if (tarif == "ultra") UltraGround(modifier) else Box(modifier.background(Color(0xFF1F7AF0)))
}

/** Der bewegte Grund von Ultra (`Ultra.metal`, dieselbe Rechnung). Vor Android 13, oder wenn die Grafikkarte nicht mitmacht, stehen Verläufe da. */
@Composable
fun UltraGround(modifier: Modifier = Modifier) {
    val calm = isCalm()
    var t by remember { mutableFloatStateOf(16f) }
    LaunchedEffect(calm) {
        if (calm) return@LaunchedEffect
        var first = 0L
        var last = 0L
        while (true) withFrameNanos { now ->
            if (first == 0L) first = now
            // Dreißig Bilder je Sekunde genügen und sparen Strom.
            if (now - last >= 30_000_000L) {
                last = now
                t = 14f + ((now - first) / 1e9f) % 604.8f
            }
        }
    }
    val ink = if (Build.VERSION.SDK_INT >= 33) remember { runCatching { Ink() }.getOrNull() } else null
    Canvas(modifier) { if (Build.VERSION.SDK_INT >= 33 && ink != null) drawRect(ink.brush(size, t)) else soft(t) }
}

@RequiresApi(33)
private class Ink {
    private val shader = RuntimeShader(SOURCE)
    fun brush(size: Size, t: Float): Brush {
        shader.setFloatUniform("uSize", size.width, size.height)
        shader.setFloatUniform("uTime", t)
        return ShaderBrush(shader)
    }
}

/** Tiefblau, darin Blau und Flieder, rechts ein Hauch Rosé. Links bleibt es dunkel genug für weiße Schrift. */
private fun DrawScope.soft(t: Float) {
    drawRect(Color(0xFF2443B4))
    fun light(tone: Color, x: Float, y: Float, r: Float) {
        val at = Offset(size.width * x, size.height * y)
        drawRect(Brush.radialGradient(listOf(tone, tone.copy(alpha = 0f)), at, size.maxDimension * r))
    }
    light(Color(0xFF1F7AF0), 0.30f + 0.18f * sin(t * 0.4f), 0.85f, 0.75f)
    light(Color(0xCC705CF5), 0.75f + 0.12f * cos(t * 0.33f), 0.20f, 0.60f)
    light(Color(0x99F5789E), 0.98f, 0.55f + 0.25f * sin(t * 0.27f), 0.42f)
}

private const val SOURCE = """
uniform float2 uSize;
uniform float uTime;
float uHash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
float uNoise(float2 p) {
  float2 i = floor(p); float2 u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(uHash(i), uHash(i + float2(1.0, 0.0)), u.x), mix(uHash(i + float2(0.0, 1.0)), uHash(i + float2(1.0, 1.0)), u.x), u.y);
}
float uCloud(float2 p) { return uNoise(p) * 0.55 + uNoise(p * 2.1 + 7.0) * 0.28 + uNoise(p * 4.3 + 3.0) * 0.17; }
float3 uTone(float k) {
  float m = k - 6.0 * floor(k / 6.0);
  if (m < 1.0) { return float3(0.06, 0.17, 0.74); }
  if (m < 2.0) { return float3(0.13, 0.50, 1.00); }
  if (m < 3.0) { return float3(0.44, 0.36, 0.96); }
  if (m < 4.0) { return float3(0.96, 0.47, 0.62); }
  if (m < 5.0) { return float3(1.00, 0.70, 0.52); }
  return float3(0.22, 0.62, 1.00);
}
half4 main(float2 at) {
  float t = uTime;
  float high = max(uSize.y, 1.0);
  float2 p = float2(at.x, high - at.y) / high;
  float wide = uSize.x / high; float z = t * 0.3; float lx = p.x / max(wide, 0.001);
  float2 q = p + 0.13 * float2(sin(p.y * 3.1 + z * 1.7) + 0.5 * sin(p.y * 6.3 - z * 1.3), sin(p.x * 2.7 - z * 1.5));
  q += 0.34 * (float2(uCloud(q * 1.7 + z * 0.6), uCloud(q * 1.7 + 9.0 - z * 0.5)) - 0.5);
  float beat = t / 2.1; float nr = floor(beat); float rest = fract(beat);
  float3 c = uTone(nr - 6.0);
  float seam = 0.0;
  for (int j = 0; j < 6; j++) {
    float back = 5.0 - float(j);
    float m = nr - back; float age = (back + rest) / 6.0;
    float2 o = float2(wide * (0.12 + 0.84 * uHash(float2(m, 3.0))), 0.08 + 0.84 * uHash(float2(m, 8.0)));
    float r = 2.3 * (1.0 - pow(1.0 - age, 1.7));
    float d = length(q - o) + 0.30 * (uCloud(q * 3.2 + m * 5.0 + z * 0.4) - 0.5) - r;
    float on = 1.0 - smoothstep(-0.10, 0.16, d);
    c = mix(c, uTone(m), on);
    seam += exp(-d * d * 160.0) * (1.0 - age) * 0.55;
  }
  float x = dot(q, float2(0.72, 0.42)); float band = 0.5 + 0.5 * sin(x * 17.0 + sin(z) * 2.0); float fibre = uNoise(float2(x * 70.0, q.y * 2.0 + z)) - 0.5;
  float l = dot(p, float2(0.8, -0.35)) - fract(t * 0.13) * 2.8 + 0.8;
  c *= 0.82 + 0.24 * band + 0.12 * fibre;
  c += float3(0.75, 0.86, 1.0) * seam * (0.35 + 0.65 * lx) + float3(0.6, 0.75, 1.0) * exp(-l * l * 22.0) * 0.22;
  float3 lin = pow(max(c, float3(0.0)), float3(2.2)); float3 deep = float3(0.018, 0.022, 0.42); float3 w = float3(0.2126, 0.7152, 0.0722);
  float lum = dot(lin, w); float cap = mix(0.13, 0.66, smoothstep(0.40, 0.98, lx)); float dt = dot(deep, w);
  c = pow(mix(deep, lin, clamp((cap - dt) / max(lum - dt, 0.001), 0.0, 1.0)), float3(1.0 / 2.2));
  return half4(half3(clamp(c, 0.0, 1.0)), 1.0);
}
"""
