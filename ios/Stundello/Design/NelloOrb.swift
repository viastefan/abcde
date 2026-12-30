import MetalKit
import SwiftUI

/// Nellos Kugel aus flüssigem Glas (Stefan, 26.12.2026, 22:25: „nimm statt Aven mit Gitter diese Orb"). Dieselbe Rechnung wie im Web
/// (`src/lib/orb.ts`, dort steht auch die Herkunft: „Voice Orb" aus beUI, MIT) und auf Android (`NelloOrb.kt`): Änderungen immer an
/// allen drei Stellen. Der Schattierer wird beim ersten Mal auf dem Gerät übersetzt, so braucht Xcode kein Metal-Zusatzpaket.
enum OrbMode: Int, CaseIterable { case idle, listening, thinking, searching, creating, speaking
    var flow: Float { [0.55, 0.75, 0.9, 1.25, 0.65, 1.2][rawValue] }
}

/// Laufende Werte einer Kugel: Zustände gehen weich ineinander über, nichts springt.
struct OrbSim {
    var time: Float = 0, clock: Float = 2, flow: Float = 7, rin: Float = 0.3, rout: Float = 0.3, spin: Float = 1, build: Float = 0.3, level: Float = 0.15, kick: Float = 0
    /// 0 Kugel, 1 Haken: dasselbe Glas zieht sich zum Haken zusammen (Stefan, 26.12.2026, 23:01), nie ein Kreis drumherum.
    var morph: Float = 0
    var soft: Float { morph * morph * morph * (morph * (morph * 6 - 15) + 10) }
    var speed: Float
    var w: [Float]
    init(_ m: OrbMode) { speed = m.flow; w = OrbMode.allCases.map { $0 == m ? 1 : 0 } }

    mutating func still(_ m: OrbMode, _ done: Bool) { w = OrbMode.allCases.map { $0 == m ? 1 : 0 }; morph = done ? 1 : 0 }
    mutating func step(_ dt: Float, _ m: OrbMode, _ given: Float?, _ done: Bool) {
        morph = min(1, max(0, morph + (done ? dt : -dt) / 0.72))
        let ease = 1 - exp(-dt * 2.5)
        time += dt; clock += dt
        speed += (m.flow - speed) * ease
        if m == .creating, w[4] < 0.02 { build = 0 }
        for i in 0..<6 { w[i] += ((i == m.rawValue ? 1 : 0) - w[i]) * ease }
        flow += speed * dt
        build = (build + dt / 4.6).truncatingRemainder(dividingBy: 1)
        spin = (spin + 0.8 * dt).truncatingRemainder(dividingBy: .pi * 2)
        let ms = clock * 1000
        let wobble = abs(sin(ms / 140) * sin(ms / 53 + 1)), breath = 0.08 * (0.5 + 0.5 * sin(ms / 900))
        let own: Float = m == .speaking ? 0.2 + 0.8 * wobble : m == .listening ? 0.1 + 0.35 * wobble : breath
        level += ((given ?? own) - level) * (1 - exp(-dt * 11))
        kick *= exp(-dt * 4)
        rin = (rin + (0.4 + 0.5 * level) * dt).truncatingRemainder(dividingBy: 1)
        rout = (rout + (0.4 + 0.8 * level) * dt).truncatingRemainder(dividingBy: 1)
    }
}

/// Einmal übersetzt, von allen Kugeln genutzt.
final class OrbGpu {
    static let shared = OrbGpu()
    let device = MTLCreateSystemDefaultDevice()
    private(set) var queue: MTLCommandQueue?
    private(set) var pipe: MTLRenderPipelineState?
    private var waiting: [() -> Void] = []
    private var asked = false

    func ready(_ then: @escaping () -> Void) {
        if pipe != nil { then(); return }
        waiting.append(then)
        guard !asked, let device else { return }
        asked = true
        queue = device.makeCommandQueue()
        device.makeLibrary(source: Self.source, options: nil) { lib, _ in
            guard let lib else { return }
            // Nie hier im Rückruf weiterbauen: Metal wartet dann auf die Warteschlange, in der es gerade selbst läuft, und die App stürzt ab
            // (30.12.2026, Objektseite auf dem iPad).
            DispatchQueue.main.async {
                let d = MTLRenderPipelineDescriptor()
                d.vertexFunction = lib.makeFunction(name: "orbVertex")
                d.fragmentFunction = lib.makeFunction(name: "orbFragment")
                d.colorAttachments[0].pixelFormat = .bgra8Unorm
                device.makeRenderPipelineState(descriptor: d) { made, _ in
                    DispatchQueue.main.async {
                        self.pipe = made
                        if made != nil { self.waiting.forEach { $0() } }
                        self.waiting = []
                    }
                }
            }
        }
    }

    static let source = """
#include <metal_stdlib>
using namespace metal;
struct Orb { float4 c0; float4 c1; float4 c2; float4 c3; float4 w0; float4 w1; float time; float flow; float clock; float level; float rin; float rout; float spin; float build; float px; float morph; float pad1; float pad2; };
struct V { float4 at [[position]]; float2 uv; };
constant float TAU = 6.2831853;
vertex V orbVertex(uint i [[vertex_id]]) {
  float2 p = float2(i == 1 ? 3.0 : -1.0, i == 2 ? 3.0 : -1.0);
  V o; o.at = float4(p, 0.0, 1.0); o.uv = p * 0.5 + 0.5; return o;
}
static float hash(float3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
static float noise(float3 p) {
  float3 i = floor(p); float3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + float3(1.0, 0.0, 0.0)), f.x), mix(hash(i + float3(0.0, 1.0, 0.0)), hash(i + float3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash(i + float3(0.0, 0.0, 1.0)), hash(i + float3(1.0, 0.0, 1.0)), f.x), mix(hash(i + float3(0.0, 1.0, 1.0)), hash(i + float3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
static float fbm(float3 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + float3(1.7, 9.2, 3.4); a *= 0.5; }
  return v;
}
fragment float4 orbFragment(V in [[stage_in]], constant Orb &u [[buffer(0)]]) {
  float2 p = in.uv * 2.0 - 1.0;
  float r = length(p);
  float m = u.morph;
  float2 ka = p - float2(-0.56, -0.02); float2 la = float2(0.38, -0.4); ka -= la * clamp(dot(ka, la) / dot(la, la), 0.0, 1.0);
  float2 kb = p - float2(-0.18, -0.42); float2 lb = float2(0.76, 0.87); kb -= lb * clamp(dot(kb, lb) / dot(lb, lb), 0.0, 1.0);
  float2 k = dot(ka, ka) < dot(kb, kb) ? ka : kb;
  // Die Form lebt ganz leicht, wie ein Tropfen.
  float rip = (noise(float3(p / max(r, 0.0001) * 0.8, u.flow * 0.7)) - 0.5) * (0.032 + 0.06 * u.level);
  float d = mix(r - 0.98 + rip, length(k) - 0.2, m);
  float alpha = 1.0 - smoothstep(-0.035 - 4.0 / u.px, 0.0, d);
  if (alpha <= 0.0) { return float4(0.0); }
  float t = clamp(1.0 + d / mix(1.0, 0.2, m), 0.0, 1.0);
  float2 g = normalize(mix(p / max(r, 0.0001), k / max(length(k), 0.0001), m) + float2(0.0001, 0.0));
  float3 n = float3(g * t, sqrt(max(0.0, 1.0 - t * t)));
  // Perle aus Licht (Stefan, 26.12.2026, 23:44: „viel heller, weißer, geiler animiert"): fast ganz weiß. Darin ziehen zwei zarte hellblaue
  // Schleier und ein Hauch Sand auf eigenen Bahnen umeinander, ein weißer Kern atmet mit. Rand und Glanz kommen weiter unten als Glas dazu.
  float w0 = noise(float3(p * 1.5, u.flow * 0.5)) - 0.5;
  float w9 = noise(float3(p * 1.5 + 7.3, u.flow * 0.43)) - 0.5;
  float2 q = p + float2(w0, w9) * 0.75;
  float turn = u.flow * 0.9 + u.w0.z * u.spin;
  float2 a1 = q - float2(cos(turn), sin(turn)) * 0.66;
  float2 a2 = q - float2(cos(turn * 0.7 + 2.5), sin(turn * 0.7 + 2.5)) * 0.72;
  float2 a3 = q - float2(cos(-turn * 0.55 + 4.4), sin(-turn * 0.55 + 4.4)) * 0.7;
  float blue = exp(-dot(a1, a1) * 2.6) + 0.72 * exp(-dot(a2, a2) * 3.4);
  float sand = exp(-dot(a3, a3) * 3.2);
  float2 seek = float2(0.5 * sin(u.clock * 1.3), 0.42 * sin(u.clock * 0.9 + 1.2));
  float band = n.y - mix(-1.5, 1.5, u.build);
  float wave = u.w0.y * (0.5 + 0.5 * sin(r * 7.0 + u.rin * TAU)) + u.w1.y * (0.5 + 0.5 * sin(r * 5.5 - u.rout * TAU)) * (0.5 + 0.7 * u.level)
             + u.w0.w * exp(-dot(p - seek, p - seek) * 5.0) * 1.2 + u.w1.x * exp(-band * band * 5.0) * 1.1;
  float3 body = mix(u.c0.xyz, float3(0.36, 0.66, 0.97), m * 0.8);
  float3 col = mix(body, u.c1.xyz, clamp(sand * 0.55, 0.0, 1.0) * (1.0 - 0.6 * m));
  col = mix(col, u.c2.xyz, clamp(blue * (0.5 + 0.25 * u.level) + wave * 0.34, 0.0, 1.0) * (1.0 - 0.5 * m));
  // Zum Rand hin ein Hauch Blau, damit sie auch auf Weiß eine Form hat; in der Mitte bleibt es hell.
  col = mix(col, u.c2.xyz, t * t * t * t * 0.34 * (1.0 - m));
  float2 a4 = q + float2(0.22, -0.3) * (0.9 + 0.1 * sin(u.clock * 1.1));
  col = mix(col, float3(1.0), exp(-dot(a4, a4) * 3.0) * 0.85 * (1.0 - m));
  // Liquid Glass (Stefan, 30.12.2026, 02:44: „mehr 3D, geiler, Liquid Glass, moderner"): die Perle wird zur Glaskugel. Unten rechts sammelt
  // sich die Farbe wie in dickem Glas, knapp innen am Rand fängt ein helles Band das Licht, rundum sitzt eine feine Kante, oben links ein
  // gebogenes Glanzfenster. Beim Haken (m) fällt alles weg.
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
  return float4(col * alpha, alpha);
}
"""
}

struct OrbView: UIViewRepresentable {
    var mode: OrbMode
    var level: Double?
    /// Steht still und zeigt trotzdem, was Nello gerade tut.
    var still = false
    var dark: Bool
    var size: CGFloat
    /// Zähler: bei jeder Erhöhung pulst die Kugel einmal kräftig.
    var kicks = 0
    /// Fertig: die Kugel wird zum Haken.
    var done = false
    var onReady: () -> Void = {}

    func makeCoordinator() -> Pen { Pen(mode) }

    func makeUIView(context: Context) -> Holder {
        let h = Holder(size: size), v = h.metal, pen = context.coordinator
        pen.mode = mode; pen.dark = dark; pen.still = still; pen.kicks = kicks; pen.done = done
        if still { pen.sim.still(mode, done) }
        v.delegate = pen
        OrbGpu.shared.ready { [weak h] in
            // Ein Takt später: das Fertigwerden darf nie mitten in den Aufbau der Ansicht fallen.
            DispatchQueue.main.async {
                guard let h else { return }
                h.ready = true
                h.run(!pen.still)
                onReady()
            }
        }
        return h
    }

    func updateUIView(_ h: Holder, context: Context) {
        let pen = context.coordinator
        let changed = pen.mode != mode || pen.dark != dark || pen.still != still || pen.done != done
        pen.mode = mode; pen.level = level.map { Float($0) }; pen.dark = dark; pen.still = still; pen.done = done
        if kicks > pen.kicks { pen.sim.kick = 1 }
        pen.kicks = kicks
        guard changed else { return }
        if still { pen.sim.still(mode, done) }
        h.run(!still)
    }

    /// Trägt die Zeichenfläche, damit sie mit der Stimme wachsen kann, ohne dass SwiftUI etwas davon merkt. Außer Sicht ruht sie.
    final class Holder: UIView {
        let metal: MTKView
        var ready = false
        private var wants = false
        init(size: CGFloat) {
            metal = MTKView(frame: .zero, device: OrbGpu.shared.device)
            super.init(frame: .zero)
            isUserInteractionEnabled = false
            metal.isOpaque = false
            metal.backgroundColor = .clear
            metal.clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
            metal.colorPixelFormat = .bgra8Unorm
            metal.autoResizeDrawable = false
            // Klein in voller Schärfe, groß höchstens doppelt: das spart Strom, der Unterschied ist nicht zu sehen.
            let px: CGFloat = max(48, size * (size > 110 ? 2 : 3))
            metal.drawableSize = CGSize(width: px, height: px)
            metal.preferredFramesPerSecond = size < 60 ? 30 : 60
            metal.isPaused = true
            metal.enableSetNeedsDisplay = true
            addSubview(metal)
        }
        required init?(coder: NSCoder) { nil }
        override func layoutSubviews() {
            super.layoutSubviews()
            metal.bounds = bounds
            metal.center = CGPoint(x: bounds.midX, y: bounds.midY)
        }
        override func didMoveToWindow() { super.didMoveToWindow(); run(wants) }
        func run(_ moving: Bool) {
            wants = moving
            guard ready else { return }
            let go = moving && window != nil
            metal.enableSetNeedsDisplay = !go
            metal.isPaused = !go
            if !go { metal.setNeedsDisplay() }
        }
    }

    final class Pen: NSObject, MTKViewDelegate {
        var mode: OrbMode, level: Float?, dark = false, still = false, on = false, done = false, kicks = 0
        var sim: OrbSim
        private var last: CFTimeInterval = 0
        init(_ m: OrbMode) { mode = m; sim = OrbSim(m) }

        private struct Orb {
            var c0: SIMD4<Float>, c1: SIMD4<Float>, c2: SIMD4<Float>, c3: SIMD4<Float>, w0: SIMD4<Float>, w1: SIMD4<Float>
            var time: Float, flow: Float, clock: Float, level: Float, rin: Float, rout: Float, spin: Float, build: Float, px: Float, morph: Float, pad1: Float = 0, pad2: Float = 0
        }
        private static func rgb(_ h: UInt32) -> SIMD4<Float> { SIMD4(Float((h >> 16) & 255) / 255, Float((h >> 8) & 255) / 255, Float(h & 255) / 255, 1) }
        private static let night: [SIMD4<Float>] = [0xFBFCFE, 0xF8E8C6, 0xA4D2FD, 0xA4D2FD].map { Pen.rgb($0) }
        private static let day: [SIMD4<Float>] = [0xFFFFFF, 0xF9EBCD, 0x96CBFD, 0x96CBFD].map { Pen.rgb($0) }

        func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}
        func draw(in v: MTKView) {
            guard let pipe = OrbGpu.shared.pipe, let pass = v.currentRenderPassDescriptor, let drawable = v.currentDrawable,
                  let buffer = OrbGpu.shared.queue?.makeCommandBuffer(), let enc = buffer.makeRenderCommandEncoder(descriptor: pass) else { return }
            let now = CACurrentMediaTime()
            if !still { sim.step(Float(min(0.05, last == 0 ? 0.016 : now - last)), mode, level, done) }
            last = now
            let k = 1 + 0.08 * CGFloat(max(0, sim.level)) + 0.16 * CGFloat(sim.kick)
            v.transform = still ? .identity : CGAffineTransform(scaleX: k, y: k)
            let c = dark ? Self.night : Self.day, w = sim.w
            var u = Orb(c0: c[0], c1: c[1], c2: c[2], c3: c[3], w0: SIMD4(w[0], w[1], w[2], w[3]), w1: SIMD4(w[4], w[5], 0, 0),
                        time: sim.time, flow: sim.flow, clock: sim.clock, level: max(0, sim.level), rin: sim.rin, rout: sim.rout, spin: sim.spin, build: sim.build, px: Float(v.drawableSize.width), morph: sim.soft)
            enc.setRenderPipelineState(pipe)
            enc.setFragmentBytes(&u, length: MemoryLayout<Orb>.stride, index: 0)
            enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
            enc.endEncoding()
            buffer.present(drawable)
            buffer.commit()
        }
    }
}
