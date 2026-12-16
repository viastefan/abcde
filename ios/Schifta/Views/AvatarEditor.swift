import SwiftUI
import CoreImage
import CoreImage.CIFilterBuiltins

/// Profilbild bearbeiten (Stefan, 15.12.2026): Ausschnitt mit zwei Fingern zoomen
/// und verschieben, drehen, Filter, Helligkeit — dann rund zugeschnitten hochladen.
struct AvatarEditorSheet: View {
    @Environment(\.dismiss) private var dismiss
    let image: UIImage
    let onSave: (UIImage) -> Void

    @State private var scale: CGFloat = 1
    @State private var baseScale: CGFloat = 1
    @State private var offset: CGSize = .zero
    @State private var baseOffset: CGSize = .zero
    @State private var rotation: Int = 0
    @State private var filter = 0
    @State private var brightness: Double = 0
    @State private var moving = false

    private let filters = ["Original", "Warm", "Kühl", "S/W", "Klar"]
    private let side: CGFloat = 300
    private static let ctx = CIContext()

    private var filtered: UIImage { Self.apply(image, filter: filter, brightness: brightness) }

    var body: some View {
        VStack(spacing: 22) {
            HStack {
                Button(T("Abbrechen")) { dismiss() }.font(Typo.strong).foregroundStyle(Palette.soft)
                Spacer()
                Text(T("Profilbild")).font(Typo.strong).foregroundStyle(Palette.ink)
                Spacer()
                Button(T("Sichern")) { onSave(render()); dismiss() }.font(Typo.strong).foregroundStyle(Palette.live)
            }
            .padding(.top, 20)

            stage

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 12) {
                    ForEach(filters.indices, id: \.self) { i in
                        Button { withAnimation(.schifta) { filter = i } } label: {
                            VStack(spacing: 6) {
                                Image(uiImage: Self.apply(image.thumb(120), filter: i, brightness: 0)).resizable().scaledToFill()
                                    .frame(width: 58, height: 58).clipShape(Circle())
                                    .overlay(Circle().stroke(filter == i ? Palette.ink : .clear, lineWidth: 2.5).padding(-4))
                                Text(T(filters[i])).font(.pt(14, .semibold)).foregroundStyle(filter == i ? Palette.ink : Palette.soft)
                            }
                        }.buttonStyle(PressStyle())
                    }
                }
                .padding(.horizontal, 4).padding(.vertical, 6)
            }
            .scrollClipDisabled()

            HStack(spacing: 12) {
                Image(systemName: "sun.min").foregroundStyle(Palette.soft)
                Slider(value: $brightness, in: -0.25...0.25).tint(Palette.ink)
                Image(systemName: "sun.max.fill").foregroundStyle(Palette.soft)
            }
            HStack(spacing: 10) {
                tool("rotate.left", T("Drehen")) { withAnimation(.schifta) { rotation = (rotation - 90) % 360; offset = held(.zero, scale) }; baseOffset = offset }
                tool("arrow.counterclockwise", T("Zurücksetzen")) {
                    withAnimation(.schifta) { scale = 1; baseScale = 1; offset = .zero; baseOffset = .zero; rotation = 0; filter = 0; brightness = 0 }
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, Metrics.pagePadding)
        .pageBackground()
        .interactiveDismissDisabled()
    }

    /// Bildgröße, die den Kreis gerade ausfüllt, nach der Drehung.
    private var fitted: CGSize {
        let k = side / max(1, min(image.size.width, image.size.height))
        return CGSize(width: image.size.width * k, height: image.size.height * k)
    }
    /// Nie Leere im Kreis: so weit darf das Bild bei dieser Größe wandern.
    private func held(_ o: CGSize, _ z: CGFloat) -> CGSize {
        let turnedSide = rotation % 180 != 0
        let w = (turnedSide ? fitted.height : fitted.width) * z, h = (turnedSide ? fitted.width : fitted.height) * z
        let mx = max(0, (w - side) / 2), my = max(0, (h - side) / 2)
        return CGSize(width: min(mx, max(-mx, o.width)), height: min(my, max(-my, o.height)))
    }
    private func settle() {
        withAnimation(.spring(response: 0.35, dampingFraction: 0.8)) {
            scale = max(1, min(5, scale)); offset = held(offset, scale); moving = false
        }
        baseScale = scale; baseOffset = offset
    }

    private var photo: some View {
        Image(uiImage: filtered).resizable()
            .frame(width: fitted.width, height: fitted.height)
            .rotationEffect(.degrees(Double(rotation)))
            .scaleEffect(scale)
            .offset(offset)
    }

    /// Wie bei Instagram: das ganze Bild ist zu sehen, außerhalb des Kreises abgedunkelt.
    /// Ein Finger schiebt, zwei zoomen, Doppeltipp springt heran und zurück.
    private var stage: some View {
        ZStack {
            Color.black
            photo
            Rectangle().fill(.black.opacity(moving ? 0.4 : 0.6))
                .overlay { Circle().frame(width: side, height: side).blendMode(.destinationOut) }
                .compositingGroup()
            Circle().strokeBorder(.white.opacity(0.9), lineWidth: 2).frame(width: side, height: side)
            if moving {
                ZStack {
                    HStack(spacing: side / 3) { Rectangle().frame(width: 0.7); Rectangle().frame(width: 0.7) }
                    VStack(spacing: side / 3) { Rectangle().frame(height: 0.7); Rectangle().frame(height: 0.7) }
                }
                .foregroundStyle(.white.opacity(0.6)).frame(width: side, height: side).clipShape(Circle()).transition(.opacity)
            }
        }
        .frame(maxWidth: .infinity).frame(height: side + 36)
        .clipShape(RoundedRectangle(cornerRadius: 38, style: .continuous))
        .contentShape(Rectangle())
        .onTapGesture(count: 2) {
            Haptics.tap()
            withAnimation(.spring(response: 0.4, dampingFraction: 0.8)) { scale = scale > 1.05 ? 1 : 2; offset = held(offset, scale) }
            baseScale = scale; baseOffset = offset
        }
        .highPriorityGesture(
            SimultaneousGesture(
                MagnifyGesture()
                    .onChanged { v in moving = true; scale = max(0.8, min(6, baseScale * v.magnification)) }
                    .onEnded { _ in settle() },
                DragGesture(minimumDistance: 2)
                    .onChanged { v in moving = true; offset = CGSize(width: baseOffset.width + v.translation.width, height: baseOffset.height + v.translation.height) }
                    .onEnded { _ in settle() }
            )
        )
        .accessibilityLabel(T("Bild verschieben und zoomen"))
    }

    private func tool(_ s: String, _ t: String, run: @escaping () -> Void) -> some View {
        Button(action: run) {
            Label(t, systemImage: s).font(.pt(15, .bold)).foregroundStyle(Palette.ink)
                .frame(maxWidth: .infinity, minHeight: 46).background(Palette.fill, in: Capsule())
        }.buttonStyle(PressStyle())
    }

    /// Den sichtbaren Kreis als 800×800-Bild rendern.
    @MainActor private func render() -> UIImage {
        let content = ZStack { photo }
        .frame(width: side, height: side)
        .clipped()
        let r = ImageRenderer(content: content)
        r.scale = 800 / side
        return r.uiImage ?? image
    }

    static func apply(_ img: UIImage, filter: Int, brightness: Double) -> UIImage {
        guard filter != 0 || brightness != 0, let ci = CIImage(image: img) else { return img }
        var out = ci
        switch filter {
        case 1: let f = CIFilter.temperatureAndTint(); f.inputImage = out; f.neutral = CIVector(x: 6500, y: 0); f.targetNeutral = CIVector(x: 5200, y: 0); out = f.outputImage ?? out
        case 2: let f = CIFilter.temperatureAndTint(); f.inputImage = out; f.neutral = CIVector(x: 6500, y: 0); f.targetNeutral = CIVector(x: 8000, y: 0); out = f.outputImage ?? out
        case 3: let f = CIFilter.photoEffectNoir(); f.inputImage = out; out = f.outputImage ?? out
        case 4: let f = CIFilter.colorControls(); f.inputImage = out; f.saturation = 1.15; f.contrast = 1.08; out = f.outputImage ?? out
        default: break
        }
        if brightness != 0 { let f = CIFilter.colorControls(); f.inputImage = out; f.brightness = Float(brightness); out = f.outputImage ?? out }
        guard let cg = ctx.createCGImage(out, from: ci.extent) else { return img }
        return UIImage(cgImage: cg, scale: img.scale, orientation: img.imageOrientation)
    }
}

extension UIImage {
    func thumb(_ maxSide: CGFloat) -> UIImage {
        let s = min(1, maxSide / max(size.width, size.height))
        let target = CGSize(width: size.width * s, height: size.height * s)
        return UIGraphicsImageRenderer(size: target).image { _ in draw(in: CGRect(origin: .zero, size: target)) }
    }
}

struct EditableImage: Identifiable { let id = UUID(); let image: UIImage }
