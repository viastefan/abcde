import SwiftUI

/// Profilbild bearbeiten (Stefan, 15.12.2026): Ausschnitt mit zwei Fingern zoomen
/// und verschieben, drehen — dann rund zugeschnitten hochladen. Keine Filter (Stefan, 18.12.2026).
struct AvatarEditorSheet: View {
    @Environment(\.dismiss) private var dismiss
    let image: UIImage
    let onSave: (UIImage) -> Void

    @State private var scale: CGFloat = 1
    @State private var baseScale: CGFloat = 1
    @State private var offset: CGSize = .zero
    @State private var baseOffset: CGSize = .zero
    @State private var rotation: Int = 0
    @State private var moving = false

    private let side: CGFloat = 300

    var body: some View {
        VStack(spacing: 22) {
            HStack {
                Button(T("Abbrechen")) { dismiss() }.font(Typo.strong).foregroundStyle(Palette.soft)
                Spacer()
                Text(T("Profilbild")).font(Typo.strong).foregroundStyle(Palette.ink)
                Spacer()
                Button(T("Sichern")) { onSave(render()); dismiss() }.font(Typo.strong).foregroundStyle(Palette.link)
            }
            .padding(.top, 20)

            stage

            HStack(spacing: 10) {
                tool("rotate.left", T("Drehen")) { withAnimation(.schifta) { rotation = (rotation - 90) % 360; offset = held(.zero, scale) }; baseOffset = offset }
                tool("arrow.counterclockwise", T("Zurücksetzen")) {
                    withAnimation(.schifta) { scale = 1; baseScale = 1; offset = .zero; baseOffset = .zero; rotation = 0 }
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
        Image(uiImage: image).resizable()
            .frame(width: fitted.width, height: fitted.height)
            .rotationEffect(.degrees(Double(rotation)))
            .scaleEffect(scale)
            .offset(offset)
    }

    /// Wie bei Instagram: das ganze Bild ist zu sehen, außerhalb des Kreises abgedunkelt.
    /// Ein Finger schiebt, zwei zoomen, Doppeltipp springt heran und zurück.
    private var stage: some View {
        ZStack {
            Color(white: 0.2)
            photo
            // Abdunkeln nur AUSSERHALB des Kreises (Stefan, 26.12.2026: „warum ist das so dunkel"): Der Kreis wird
            // als Loch in die Fläche gezeichnet. Vorher schnitt ein Mischmodus das Loch aus; griff der nicht, lag das
            // Dunkel über dem ganzen Bild. Im Kreis ist das Foto jetzt immer in voller Helligkeit.
            GeometryReader { g in
                Path { p in
                    p.addRect(CGRect(origin: .zero, size: g.size))
                    p.addEllipse(in: CGRect(x: (g.size.width - side) / 2, y: (g.size.height - side) / 2, width: side, height: side))
                }
                .fill(Color.black.opacity(moving ? 0.22 : 0.38), style: FillStyle(eoFill: true))
            }
            .allowsHitTesting(false)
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

    /// Den sichtbaren Kreis als 1600×1600-Bild rendern (scharf auch auf der großen Karte, Stefan 25.12.2026).
    @MainActor private func render() -> UIImage {
        let content = ZStack { photo }
        .frame(width: side, height: side)
        .clipped()
        let r = ImageRenderer(content: content)
        r.scale = 1600 / side
        return r.uiImage ?? image
    }
}

extension UIImage {
    func thumb(_ maxSide: CGFloat) -> UIImage {
        let s = min(1, maxSide / max(size.width, size.height))
        let target = CGSize(width: size.width * s, height: size.height * s)
        // Pixel statt Punkte: sonst wird aus 1800 auf dem Handy ein Bild mit 5400 Pixeln, das die Grafikkarte schwarz zeichnet.
        let f = UIGraphicsImageRendererFormat.default()
        f.scale = 1
        f.opaque = false
        return UIGraphicsImageRenderer(size: target, format: f).image { _ in draw(in: CGRect(origin: .zero, size: target)) }
    }
}

struct EditableImage: Identifiable { let id = UUID(); let image: UIImage }
