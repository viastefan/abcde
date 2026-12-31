#include <metal_stdlib>
using namespace metal;

// Der lebendige Grund von Ultra, wie auf der Website (src/components/neu/UltraGrund.tsx; Stefan, 31.12.2026, 10:56: „auch in der App"):
// Farbe läuft wie Tinte in Wasser ein, Tiefblau, Blau, Flieder, Rosé, Sand. Links, wo der weiße Text steht, bleibt es dunkel genug zum Lesen.

static float uHash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }

static float uNoise(float2 p) {
    float2 i = floor(p), u = fract(p);
    u = u * u * (3.0 - 2.0 * u);
    return mix(mix(uHash(i), uHash(i + float2(1.0, 0.0)), u.x), mix(uHash(i + float2(0.0, 1.0)), uHash(i + float2(1.0, 1.0)), u.x), u.y);
}

static float uCloud(float2 p) { return uNoise(p) * 0.55 + uNoise(p * 2.1 + 7.0) * 0.28 + uNoise(p * 4.3 + 3.0) * 0.17; }

static float3 uTone(float m) {
    m = m - 6.0 * floor(m / 6.0);
    if (m < 1.0) return float3(0.06, 0.17, 0.74);
    if (m < 2.0) return float3(0.13, 0.50, 1.00);
    if (m < 3.0) return float3(0.44, 0.36, 0.96);
    if (m < 4.0) return float3(0.96, 0.47, 0.62);
    if (m < 5.0) return float3(1.00, 0.70, 0.52);
    return float3(0.22, 0.62, 1.00);
}

[[ stitchable ]] half4 ultraGrund(float2 position, half4 color, float2 size, float t) {
    float high = max(size.y, 1.0);
    float2 p = float2(position.x, high - position.y) / high;
    float wide = size.x / high, z = t * 0.3, lx = p.x / max(wide, 0.001);
    // Der Stoff: zwei Wellen und ein Wirbel verbiegen alles, was darauf liegt.
    float2 q = p + 0.13 * float2(sin(p.y * 3.1 + z * 1.7) + 0.5 * sin(p.y * 6.3 - z * 1.3), sin(p.x * 2.7 - z * 1.5));
    q += 0.34 * (float2(uCloud(q * 1.7 + z * 0.6), uCloud(q * 1.7 + 9.0 - z * 0.5)) - 0.5);
    // Tinte: sechs Farben unterwegs, die jüngste liegt oben und wächst von ihrem Ursprung aus.
    float beat = t / 2.1, nr = floor(beat), rest = fract(beat);
    float3 c = uTone(nr - 6.0);
    float seam = 0.0;
    for (int j = 5; j >= 0; j--) {
        float m = nr - float(j), age = (float(j) + rest) / 6.0;
        float2 o = float2(wide * (0.12 + 0.84 * uHash(float2(m, 3.0))), 0.08 + 0.84 * uHash(float2(m, 8.0)));
        float r = 2.3 * (1.0 - pow(1.0 - age, 1.7));
        float d = length(q - o) + 0.30 * (uCloud(q * 3.2 + m * 5.0 + z * 0.4) - 0.5) - r;
        float on = 1.0 - smoothstep(-0.10, 0.16, d);
        c = mix(c, uTone(m), on);
        seam += exp(-d * d * 160.0) * (1.0 - age) * 0.55;
    }
    // Bahnen und feine Fäden wie Seide, dazu ein Lichtstreif, der darüberläuft.
    float x = dot(q, float2(0.72, 0.42)), band = 0.5 + 0.5 * sin(x * 17.0 + sin(z) * 2.0), thread = uNoise(float2(x * 70.0, q.y * 2.0 + z)) - 0.5;
    float l = dot(p, float2(0.8, -0.35)) - fract(t * 0.13) * 2.8 + 0.8;
    c *= 0.82 + 0.24 * band + 0.12 * thread;
    c += float3(0.75, 0.86, 1.0) * seam * (0.35 + 0.65 * lx) + float3(0.6, 0.75, 1.0) * exp(-l * l * 22.0) * 0.22;
    // Weißer Text braucht einen dunklen Grund: links wird die Helligkeit gedeckelt, nach rechts darf sie leuchten.
    float3 lin = pow(max(c, 0.0), float3(2.2)), deep = float3(0.018, 0.022, 0.42), w = float3(0.2126, 0.7152, 0.0722);
    float lum = dot(lin, w), cap = mix(0.13, 0.66, smoothstep(0.40, 0.98, lx)), dt = dot(deep, w);
    c = pow(mix(deep, lin, clamp((cap - dt) / max(lum - dt, 0.001), 0.0, 1.0)), float3(1.0 / 2.2));
    return half4(half3(clamp(c, 0.0, 1.0)), 1.0h) * color.a;
}
