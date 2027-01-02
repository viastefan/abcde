import MetalKit
import SwiftUI

/// Nello als blaue Seide, dieselbe wie auf der Website (Stefan, 31.12.2026, 14:58: „das neue von der Website nehmen, überall in der App").
/// Eine Scheibe aus Stoff dreht und faltet sich in einem unsichtbaren Ball: flach zart, von der Seite gesehen satt. Dieselbe Rechnung wie im Web
/// (`src/lib/orb.ts`) und auf Android (`NelloOrb.kt`): Änderungen immer an allen drei Stellen. Der Schattierer wird beim ersten Mal auf dem
/// Gerät übersetzt, so braucht Xcode kein Metal-Zusatzpaket.
/// Zuhören schlägt Wellen aus der Mitte, Denken faltet frei, beim Suchen wandert eine Delle, beim Erstellen läuft eine Falte quer hindurch,
/// beim Sprechen atmet der Stoff im Takt der Stimme. Fertig: er zieht sich zum Haken zusammen.
enum OrbMode: Int, CaseIterable { case idle, listening, thinking, searching, creating, speaking
    /// Wie schnell sich der Stoff bewegt.
    var flow: Float { [1, 1.3, 2.3, 1.8, 1.4, 2.7][rawValue] }
}

/// Laufende Werte eines Nello: Zustände gehen weich ineinander über, nichts springt.
struct OrbSim {
    var clock: Float = 2, flow: Float = 5.2, build: Float = 0, level: Float = 0.05, kick: Float = 0
    /// 0 Stoff, 1 Haken: derselbe Stoff zieht sich zum Haken zusammen (Stefan, 26.12.2026, 23:01), nie ein Kreis drumherum.
    var morph: Float = 0
    var soft: Float { morph * morph * morph * (morph * (morph * 6 - 15) + 10) }
    var speed: Float
    var w: [Float]
    init(_ m: OrbMode) { speed = m.flow; w = OrbMode.allCases.map { $0 == m ? 1 : 0 } }

    mutating func still(_ m: OrbMode, _ done: Bool) { w = OrbMode.allCases.map { $0 == m ? 1 : 0 }; morph = done ? 1 : 0 }
    mutating func step(_ dt: Float, _ m: OrbMode, _ given: Float?, _ done: Bool) {
        morph = min(1, max(0, morph + (done ? dt : -dt) / 0.72))
        let ease: Float = 1 - exp(-dt * 3.2)
        clock += dt
        speed += (m.flow - speed) * ease
        for i in 0..<6 { w[i] += ((i == m.rawValue ? 1 : 0) - w[i]) * ease }
        flow += (speed + 5 * kick) * dt
        // Eine angefangene Falte läuft immer zu Ende.
        if m == .creating || build > 0 {
            build += dt / 2.4
            if build >= 1 { build = m == .creating ? build - 1 : 0 }
        }
        let goal: Float = given ?? own(m)
        level += (goal - level) * (1 - exp(-dt * 18))
        kick *= exp(-dt * 4)
    }

    /// Ohne Stimme von außen schwingt der Stoff von selbst: gut vier Silben je Sekunde, ungleich betont.
    private func own(_ m: OrbMode) -> Float {
        let z = clock
        switch m {
        case .speaking:
            let beat: Float = pow(abs(sin(z * 13.2)), 1.3)
            let stress: Float = 0.62 + 0.38 * sin(z * 5.1 + 1.3)
            let pause: Float = sin(z * 2.3) > -0.86 ? 1 : 0.1
            return beat * stress * pause
        case .listening: return 0.25 + 0.25 * sin(z * 3.1) * sin(z * 1.7)
        default: return 0.05 + 0.05 * sin(z * 1.1)
        }
    }

    /// Was der Schattierer braucht. Seit 02.01.2027 faltet sich der Stoff in jeder Größe frei, genau wie der kleine Nello unten rechts auf der
    /// Website (`NelloSeide`, `ruhe` 0; Stefan: „KI-Orb ist alt, überall den neuen von der Website"). Vorher blieb er unter 60 Punkt fast rund
    /// und sah aus wie die alte Kugel. Nur ganz winzig (unter 34 Punkt) bleibt ein Rest Ruhe, damit er nie zum Strich wird.
    func look(size: CGFloat, dark: Bool) -> Silk {
        let hears = w[1], thinks = w[2], seeks = w[3], builds = w[4], speaks = w[5]
        let loud = max(0, level), small = size < 60
        let busy: Float = min(1, thinks + seeks * 0.5 + builds * 0.4)
        let roam: Float = seeks / max(0.001, seeks + hears)
        let breath: Float = 0.13 * loud * min(1, speaks + hears)
        let radius: Float = (1 - 0.13 * speaks - 0.08 * hears + breath) * (1 + 0.14 * kick)
        var strength: Float = 1.25 + 0.35 * speaks + 0.25 * loud
        if dark { strength += 0.35 }
        if small { strength += 0.7 }
        let x: Float = 0.5 * sin(clock * 1.3) * roam, y: Float = 0.42 * sin(clock * 0.9 + 1.2) * roam
        let press: Float = min(1, 0.42 * hears + 1.05 * seeks)
        let rest: Float = size < 34 ? 0.3 * (1 - 0.5 * busy) : 0
        return Silk(dent: SIMD4(x, y, press, 0), t: flow, calm: rest, strength: strength, fold: build,
                    morph: soft, radius: min(1, radius / 1.3), night: dark ? 1 : 0)
    }
}

/// Die Werte in genau der Reihenfolge, in der der Schattierer sie liest.
struct Silk {
    var dent: SIMD4<Float>
    var t: Float, calm: Float, strength: Float, fold: Float, morph: Float, radius: Float, night: Float
    var pad: Float = 0
}

/// Einmal übersetzt, von allen Nellos genutzt.
final class OrbGpu {
    static let shared = OrbGpu()
    /// Maschen je Seite: der Stoff ist ein Netz, das auf der Grafikeinheit gefaltet wird.
    static let mesh = 72
    let device = MTLCreateSystemDefaultDevice()
    private(set) var queue: MTLCommandQueue?
    private(set) var pipe: MTLRenderPipelineState?
    private(set) var points: MTLBuffer?
    private(set) var corners: MTLBuffer?
    private(set) var count = 0
    private var waiting: [() -> Void] = []
    private var asked = false

    func ready(_ then: @escaping () -> Void) {
        if pipe != nil { then(); return }
        waiting.append(then)
        guard !asked, let device else { return }
        asked = true
        queue = device.makeCommandQueue()
        weave(device)
        device.makeLibrary(source: Self.source, options: nil) { lib, _ in
            guard let lib else { return }
            // Nie hier im Rückruf weiterbauen: Metal wartet dann auf die Warteschlange, in der es gerade selbst läuft, und die App stürzt ab
            // (30.12.2026, Objektseite auf dem iPad).
            DispatchQueue.main.async {
                let d = MTLRenderPipelineDescriptor()
                d.vertexFunction = lib.makeFunction(name: "silkVertex")
                d.fragmentFunction = lib.makeFunction(name: "silkFragment")
                d.rasterSampleCount = 4
                let color = d.colorAttachments[0]!
                color.pixelFormat = .bgra8Unorm
                color.isBlendingEnabled = true
                color.sourceRGBBlendFactor = .one
                color.sourceAlphaBlendFactor = .one
                color.destinationRGBBlendFactor = .oneMinusSourceAlpha
                color.destinationAlphaBlendFactor = .oneMinusSourceAlpha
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

    private func weave(_ device: MTLDevice) {
        let n = Self.mesh, row = n + 1
        var at: [SIMD2<Float>] = [], index: [UInt16] = []
        at.reserveCapacity(row * row)
        index.reserveCapacity(n * n * 6)
        for y in 0..<row { for x in 0..<row { at.append(SIMD2(Float(x) / Float(n) * 2 - 1, Float(y) / Float(n) * 2 - 1)) } }
        for y in 0..<n {
            for x in 0..<n {
                let k = y * row + x
                for c in [k, k + 1, k + row, k + 1, k + row + 1, k + row] { index.append(UInt16(c)) }
            }
        }
        count = index.count
        points = device.makeBuffer(bytes: at, length: MemoryLayout<SIMD2<Float>>.stride * at.count)
        corners = device.makeBuffer(bytes: index, length: MemoryLayout<UInt16>.stride * index.count)
    }

    static let source = """
#include <metal_stdlib>
using namespace metal;
struct Silk { float4 dent; float t; float calm; float strength; float fold; float morph; float radius; float night; float pad; };
struct V { float4 at [[position]]; float2 m; float nz; };

static float2 roundOff(float2 g) {
  if (abs(g.x) > abs(g.y)) { float w = 0.785398 * g.y / g.x; return g.x * float2(cos(w), sin(w)); }
  if (g.y == 0.0) { return float2(0.0); }
  float w = 0.785398 * g.x / g.y; return g.y * float2(sin(w), cos(w));
}
static float3 turnY(float3 p, float w) { float c = cos(w); float s = sin(w); return float3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
static float3 turnX(float3 p, float w) { float c = cos(w); float s = sin(w); return float3(p.x, c * p.y - s * p.z, c * p.z + s * p.y); }
// Der Haken als Band: entlang der Striche, quer dazu die Breite, die Enden rund.
static float2 tick(float2 g) {
  float2 A = float2(-0.56, -0.02); float2 B = float2(-0.18, -0.42); float2 C = float2(0.58, 0.45); float thick = 0.19;
  float l1 = length(B - A); float l2 = length(C - B); float w = mix(-thick, l1 + l2 + thick, g.x * 0.5 + 0.5);
  float2 e = (B - A) / l1; float2 f = (C - B) / l2;
  float2 mid = w < l1 ? A + e * w : B + f * (w - l1);
  float2 r = normalize(mix(e, f, smoothstep(l1 - 0.12, l1 + 0.12, w)));
  float cap = max(max(-w, w - l1 - l2), 0.0) / thick;
  return mid + float2(-r.y, r.x) * g.y * thick * sqrt(max(0.0, 1.0 - cap * cap));
}
static float3 cloth(float2 g, constant Silk &u) {
  float2 s = roundOff(g);
  float t = u.t; float loose = 1.0 - u.calm;
  float w1 = loose * (0.55 * sin(t * 0.31) + 0.95 * sin(t * 0.47 + 1.0) * sin(1.5 * s.y + t * 0.6) + 0.8 * sin(t * 0.23 + 2.0) * s.x);
  float w2 = loose * (0.5 * sin(t * 0.37 + 4.0) + 0.9 * sin(t * 0.29 + 0.5) * sin(1.7 * s.x - t * 0.5) + 0.7 * sin(t * 0.41) * s.y);
  w1 += u.calm * (0.2 * sin(t * 0.33) + 0.34 * sin(1.8 * s.y + t * 0.3) * s.x * s.x);
  w2 += u.calm * (0.17 * sin(t * 0.27 + 1.3) + 0.5 * sin(t * 0.21 + 0.6) * smoothstep(0.35, 1.0, abs(s.y)) * s.y);
  float run = s.x + 0.16 * sin(2.2 * s.y + t * 0.4) - mix(-1.5, 1.5, u.fold);
  w1 += 1.15 * sin(3.14159 * u.fold) * exp(-run * run * 9.0);
  float2 z = s - u.dent.xy; float lz = length(z); float gz = u.dent.z * exp(-lz * lz * 3.4); float ring = 0.30 * sin(8.5 * lz - t * 3.4);
  w1 += gz * (1.1 * z.x + ring * z.x / (lz + 0.12));
  w2 -= gz * (1.1 * z.y + ring * z.y / (lz + 0.12));
  float3 p = turnX(turnY(float3(s, 0.0), w1), w2);
  return u.morph > 0.0 ? mix(p, float3(tick(g), 0.0), u.morph) : p;
}
vertex V silkVertex(uint i [[vertex_id]], const device float2 *points [[buffer(0)]], constant Silk &u [[buffer(1)]]) {
  float2 a = points[i];
  float3 p = cloth(a, u);
  float e = 0.012;
  float3 n = normalize(cross(cloth(a + float2(e, 0.0), u) - cloth(a - float2(e, 0.0), u), cloth(a + float2(0.0, e), u) - cloth(a - float2(0.0, e), u)) + float3(0.0, 0.0, 1e-7));
  V o; o.at = float4(p.xy * u.radius, 0.0, 1.0); o.m = roundOff(a); o.nz = n.z; return o;
}
fragment float4 silkFragment(V in [[stage_in]], constant Silk &u [[buffer(0)]]) {
  float t = u.t; float r = length(in.m); float d = 0.25 * sin(t * 0.13);
  // Farbband quer über den Stoff, nur Blau: Hellblau, Blau, Dunkelblau, Eisblau. Es wandert und dreht langsam.
  float x = dot(in.m, float2(cos(d), sin(d))); float y = dot(in.m, float2(-sin(d), cos(d)));
  float b = x + 0.2 * sin(1.9 * y + t * 0.27) + 0.14 * sin(t * 0.19 + 1.0);
  float3 c = mix(float3(0.36, 0.74, 1.0), float3(0.16, 0.50, 0.98), smoothstep(-0.24, 0.04, b));
  // Auf Schwarz leuchtet derselbe Stoff satter: aus Eisblau wird Himmelblau, sonst wirkte er grau.
  c = mix(c, mix(float3(0.07, 0.20, 0.68), float3(0.10, 0.27, 0.86), u.night), smoothstep(-0.04, 0.13, b));
  c = mix(c, mix(float3(0.45, 0.62, 0.98), float3(0.24, 0.54, 1.0), u.night), smoothstep(0.15, 0.36, b));
  c = mix(c, mix(float3(0.78, 0.88, 1.0), float3(0.50, 0.78, 1.0), u.night), smoothstep(0.32, 0.64, b));
  c = mix(c, mix(float3(0.12, 0.48, 0.94), float3(0.44, 0.74, 1.0), smoothstep(-1.0, 1.0, b)), u.morph * 0.85);
  float b1 = (b + 0.2) / 0.36; float b2 = (b - 0.12) / 0.17;
  float dense = 0.05 + 0.3 * exp(-b1 * b1) + 0.42 * exp(-b2 * b2) + 0.17 * smoothstep(0.1, 0.6, b);
  dense = (dense + 0.2 * u.night) * mix(1.0, 0.72 + 0.28 * sin(1.4 * y - t * 0.2), 0.8);
  float thick = min(1.0 / max(abs(in.nz), 0.1), 7.0);
  float s = 1.0 - exp(-dense * u.strength * (0.55 * thick + 0.225 * thick * thick + 0.25));
  s = max(s, 0.2 * smoothstep(0.985, 0.998, r)); // haarfeine Lichtkante, damit der Rand auf Weiß steht
  s = mix(s, 1.0, u.morph);
  return float4(c * s, s);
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
        pen.size = size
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
            metal.sampleCount = 4
            metal.autoResizeDrawable = false
            // Klein in voller Schärfe, groß höchstens doppelt: das spart Strom, der Unterschied ist nicht zu sehen.
            let px: CGFloat = max(62, size * 1.3 * (size > 110 ? 2 : 3))
            metal.drawableSize = CGSize(width: px, height: px)
            metal.preferredFramesPerSecond = size < 60 ? 30 : 60
            metal.isPaused = true
            metal.enableSetNeedsDisplay = true
            addSubview(metal)
        }
        required init?(coder: NSCoder) { nil }
        override func layoutSubviews() {
            super.layoutSubviews()
            // Etwas Luft rundum: beim Pulsen wächst der Stoff über seinen Platz hinaus.
            metal.bounds = CGRect(x: 0, y: 0, width: bounds.width * 1.3, height: bounds.height * 1.3)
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
        var mode: OrbMode, level: Float?, dark = false, still = false, done = false, kicks = 0
        var size: CGFloat = 60
        var sim: OrbSim
        private var last: CFTimeInterval = 0
        init(_ m: OrbMode) { mode = m; sim = OrbSim(m) }

        func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}
        func draw(in v: MTKView) {
            let gpu = OrbGpu.shared
            guard let pipe = gpu.pipe, let points = gpu.points, let corners = gpu.corners, let pass = v.currentRenderPassDescriptor, let drawable = v.currentDrawable,
                  let buffer = gpu.queue?.makeCommandBuffer(), let enc = buffer.makeRenderCommandEncoder(descriptor: pass) else { return }
            let now = CACurrentMediaTime()
            if !still { sim.step(Float(min(0.05, last == 0 ? 0.016 : now - last)), mode, level, done) }
            last = now
            var u = sim.look(size: size, dark: dark)
            enc.setRenderPipelineState(pipe)
            enc.setFrontFacing(.counterClockwise)
            enc.setVertexBuffer(points, offset: 0, index: 0)
            enc.setVertexBytes(&u, length: MemoryLayout<Silk>.stride, index: 1)
            enc.setFragmentBytes(&u, length: MemoryLayout<Silk>.stride, index: 0)
            // Erst was hinten liegt, dann was vorne liegt: so stimmen die Falten.
            for side in [MTLCullMode.front, .back] {
                enc.setCullMode(side)
                enc.drawIndexedPrimitives(type: .triangle, indexCount: gpu.count, indexType: .uint16, indexBuffer: corners, indexBufferOffset: 0)
            }
            enc.endEncoding()
            buffer.present(drawable)
            buffer.commit()
        }
    }
}
