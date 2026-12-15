import SwiftUI
import UIKit

// MARK: - Druck-Rückmeldung

/// Kaum merkliches Einsinken beim Tippen.
struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .opacity(configuration.isPressed ? 0.88 : 1)
            .animation(.easeOut(duration: 0.16), value: configuration.isPressed)
    }
}

// MARK: - Flächen

/// Karte: eine ruhige Fläche, kein Rahmen, keine Linie.
struct Card<Content: View>: View {
    private let padding: CGFloat
    private let content: Content

    private let tint: Color?

    init(padding: CGFloat = 20, tint: Color? = nil, @ViewBuilder content: () -> Content) {
        self.padding = padding
        self.tint = tint
        self.content = content()
    }

    var body: some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(tint ?? Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
    }
}

extension View {
    /// Papier-Grund bis unter Statusleiste und Home-Anzeige.
    func pageBackground() -> some View {
        background(Palette.paper.ignoresSafeArea())
            .modifier(SoftScrollEdges())
    }
}

// MARK: - Tasten

/// Die eine Hauptaktion einer Seite. Ab iOS 26 echtes Liquid Glass
/// (`.glassProminent`, getönt in Tinte), davor Tinte auf Papier.
struct PrimaryButton: View {
    let title: String
    var isLoading: Bool = false
    var isEnabled: Bool = true
    let action: () -> Void

    private var label: some View {
        HStack(spacing: 10) {
            if isLoading {
                ProgressView().tint(Palette.startGlyph)
            }
            Text(title)
                .font(Typo.strong)
                .multilineTextAlignment(.center)
        }
        .foregroundStyle(Palette.startGlyph)
        .frame(maxWidth: .infinity, minHeight: 30)
    }

    var body: some View {
        Group {
            if #available(iOS 26.0, *) {
                Button(action: action) { label }
                    .buttonStyle(.glassProminent)
                    .buttonBorderShape(.capsule)
                    .controlSize(.extraLarge)
                    .tint(Palette.ink)
            } else {
                Button(action: action) {
                    label
                        .padding(.horizontal, 24)
                        .padding(.vertical, 12)
                        .frame(minHeight: 54)
                        .background(Palette.ink, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .opacity(isEnabled ? 1 : 0.5)
        .disabled(isLoading || !isEnabled)
    }
}

/// Nebentaste: ab iOS 26 klares Liquid Glass (`.glass`), davor ruhige Fläche.
struct QuietButton: View {
    let title: String
    var systemImage: String? = nil
    var isLoading: Bool = false
    let action: () -> Void

    private var label: some View {
        HStack(spacing: 8) {
            if isLoading {
                ProgressView().tint(Palette.ink)
            } else if let systemImage {
                Image(systemName: systemImage).font(Typo.strong)
            }
            Text(title)
                .font(Typo.strong)
                .multilineTextAlignment(.center)
        }
        .foregroundStyle(Palette.ink)
        .frame(maxWidth: .infinity, minHeight: 30)
    }

    var body: some View {
        Group {
            if #available(iOS 26.0, *) {
                Button(action: action) { label }
                    .buttonStyle(.glass)
                    .buttonBorderShape(.capsule)
                    .controlSize(.extraLarge)
            } else {
                Button(action: action) {
                    label
                        .padding(.horizontal, 22)
                        .padding(.vertical, 12)
                        .frame(minHeight: 54)
                        .background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .disabled(isLoading)
    }
}

/// Runde Glas-Taste mit Zeichen (z. B. Glocke, Plus) — wie die
/// Systemtasten in iOS 26.
struct GlassIconButton: View {
    let systemImage: String
    let label: String
    let action: () -> Void

    var body: some View {
        if #available(iOS 26.0, *) {
            Button(action: action) {
                Image(systemName: systemImage)
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Palette.ink)
                    .frame(width: 30, height: 30)
            }
            .buttonStyle(.glass)
            .buttonBorderShape(.circle)
            .accessibilityLabel(label)
        } else {
            Button(action: action) {
                Image(systemName: systemImage)
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Palette.ink)
                    .frame(width: 44, height: 44)
                    .background(.ultraThinMaterial, in: Circle())
            }
            .buttonStyle(PressStyle())
            .accessibilityLabel(label)
        }
    }
}

// MARK: - Kleine Bausteine

struct StatusDot: View {
    var color: Color = Palette.live
    var size: CGFloat = 10

    var body: some View {
        Circle().fill(color).frame(width: size, height: size)
    }
}

/// Gesicht: Profilbild, wenn die Person eins hat (Web-Regel), sonst Anfangsbuchstaben.
struct Avatar: View {
    @EnvironmentObject private var state: AppState
    let name: String
    var size: CGFloat = 44
    /// E-Mail der Person: damit sucht der Avatar das Profilbild in Team und Profil.
    var email: String? = nil
    /// Bild-Adresse direkt (z. B. aus Objekt-Crew), sonst Suche über die E-Mail.
    var url: String? = nil
    /// Plus/Ultra: farbiger, ruhig drehender Ring ums Bild (wie im Web).
    var ring: Bool = false

    private var isPaid: Bool { (state.company?.company?.tarif ?? "free") != "free" }

    private var initials: String {
        let parts = name.split(separator: " ").prefix(2)
        let letters = parts.compactMap { $0.first }.map { String($0) }.joined()
        return letters.isEmpty ? "?" : letters.uppercased()
    }

    private var photoURL: URL? {
        if let url, !url.isEmpty { return absoluteURL(url) }
        guard let email = email?.lowercased(), !email.isEmpty else { return nil }
        var raw: String?
        if state.me?.email.lowercased() == email { raw = state.me?.avatarUrl }
        if raw == nil { raw = state.company?.members?.items.first { $0.email.lowercased() == email }?.avatarUrl }
        guard let raw, !raw.isEmpty else { return nil }
        if raw.hasPrefix("http") { return URL(string: raw) }
        return URL(string: raw, relativeTo: AppConfig.baseURL)?.absoluteURL
    }

    private var fallback: some View {
        Text(initials)
            .font(.system(size: max(14, size * 0.36), weight: .bold))
            .foregroundStyle(Palette.ink)
            .frame(width: size, height: size)
            .background(Palette.fill, in: Circle())
    }

    var body: some View {
        Group {
            if let url = photoURL {
                AsyncImage(url: url) { phase in
                    if let image = phase.image {
                        image.resizable().scaledToFill()
                    } else {
                        fallback
                    }
                }
                .frame(width: size, height: size)
                .clipShape(Circle())
            } else {
                fallback
            }
        }
        .overlay { if ring && isPaid { ProRing(size: size, ultra: state.company?.company?.tarif == "ultra") } }
        .accessibilityHidden(true)
    }
}

/// Farbring für Plus/Ultra: weicher Verlauf in Kupfer und Sand, bei Ultra mit
/// drehendem Lichtbogen und atmendem Schein.
struct ProRing: View {
    let size: CGFloat
    var ultra: Bool = false
    @State private var spin = false
    @State private var breathe = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var colors: [Color] { [Color(hex: 0xF08A4B), Color(hex: 0xF2C230), Color(hex: 0xE9D8C4), Color(hex: 0xD96D2F), Color(hex: 0xF08A4B)] }

    var body: some View {
        let width = max(2, size * 0.06)
        let gap = max(2, size * 0.05)
        let outer = size + 2 * (width + gap)
        ZStack {
            if ultra {
                Circle().fill(AngularGradient(colors: colors, center: .center))
                    .frame(width: outer, height: outer)
                    .blur(radius: (width + gap) * 1.4)
                    .opacity(breathe ? 0.6 : 0.3)
                    .rotationEffect(.degrees(spin ? 360 : 0))
            }
            Circle()
                .strokeBorder(AngularGradient(colors: colors, center: .center), lineWidth: width)
                .frame(width: outer, height: outer)
                .rotationEffect(.degrees(spin && ultra ? 360 : 0))
            if ultra {
                Circle()
                    .trim(from: 0.62, to: 0.8)
                    .stroke(Color.white.opacity(0.95), style: StrokeStyle(lineWidth: width, lineCap: .round))
                    .frame(width: outer - width, height: outer - width)
                    .rotationEffect(.degrees(spin ? 360 : 0))
            }
        }
        .frame(width: size, height: size)
        .allowsHitTesting(false)
        .onAppear {
            guard !reduceMotion else { return }
            withAnimation(.linear(duration: 5.5).repeatForever(autoreverses: false)) { spin = true }
            withAnimation(.easeInOut(duration: 4).repeatForever(autoreverses: true)) { breathe = true }
        }
    }
}

/// Zeile mit Zeichen (ohne Fläche dahinter), Titel und optionalem Wert.
struct RowLabel: View {
    /// System-Symbol → 3D-Zeichen aus dem Web (Assets „i3d-…").
    static let image3D: [String: String] = [
        "tray.fill": "i3d-glocke",
        "clock.fill": "i3d-uhr",
        "checklist": "i3d-aufgaben",
        "calendar": "i3d-kalender",
        "building.2.fill": "i3d-objekte",
        "doc.text.fill": "i3d-dokumente",
        "hand.raised.fill": "i3d-kontrolle",
        "envelope.fill": "i3d-chat",
    ]
    let symbol: String
    let title: String
    var value: String? = nil
    var tint: Color = Palette.ink
    var showsChevron: Bool = false
    var badge: Int = 0

    var body: some View {
        HStack(spacing: 14) {
            // 3D-Zeichen wie im Web, wo es eines gibt (14.12.2026);
            // sonst das System-Symbol.
            if let image = RowLabel.image3D[symbol] {
                Image(image)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 30, height: 30)
            } else {
                Image(systemName: symbol)
                    .font(.system(.title3, design: .default, weight: .semibold))
                    .foregroundStyle(tint)
                    .frame(width: 30)
            }
            Text(title)
                .font(Typo.body)
                .foregroundStyle(tint)
                .multilineTextAlignment(.leading)
            Spacer(minLength: 8)
            if badge > 0 {
                Text("\(badge)")
                    .font(Typo.small.weight(.bold))
                    .foregroundStyle(Palette.ink)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 3)
                    .background(Palette.sun.opacity(0.55), in: Capsule())
            }
            if let value {
                Text(value)
                    .font(Typo.small)
                    .foregroundStyle(Palette.soft)
                    .lineLimit(1)
            }
            if showsChevron {
                Image(systemName: "chevron.right")
                    .font(Typo.small.weight(.bold))
                    .foregroundStyle(Palette.faint)
            }
        }
        .padding(.vertical, 12)
        .contentShape(Rectangle())
    }
}

/// Leerer Ort: ein Zeichen, ein Satz, höchstens eine Erklärung.
struct EmptyState: View {
    let symbol: String
    let title: String
    var text: String? = nil

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: symbol)
                .font(.system(size: 40, weight: .semibold))
                .foregroundStyle(Palette.faint)
            Text(title)
                .font(Typo.section)
                .foregroundStyle(Palette.ink)
                .multilineTextAlignment(.center)
            if let text {
                Text(text)
                    .font(Typo.body)
                    .foregroundStyle(Palette.soft)
                    .multilineTextAlignment(.center)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 48)
        .padding(.horizontal, 24)
    }
}

/// Überschrift eines Abschnitts.
struct SectionTitle: View {
    let text: String

    var body: some View {
        Text(text)
            .font(Typo.section)
            .foregroundStyle(Palette.ink)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Eingabefeld: Fläche statt Rahmen.
struct FieldBackground: ViewModifier {
    func body(content: Content) -> some View {
        content
            .font(Typo.body)
            .foregroundStyle(Palette.ink)
            .padding(.horizontal, 18)
            .padding(.vertical, 16)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: Metrics.fieldRadius, style: .continuous))
    }
}

extension View {
    func fieldStyle() -> some View { modifier(FieldBackground()) }
}

// MARK: - Meldung

/// Kurze Meldung oben, verschwindet von selbst.
struct NoticeModifier: ViewModifier {
    @Binding var message: String?

    func body(content: Content) -> some View {
        content.overlay(alignment: .top) {
            if let message {
                Text(message)
                    .font(Typo.small.weight(.semibold))
                    .foregroundStyle(Palette.paper)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 18)
                    .padding(.vertical, 12)
                    .background(Palette.ink, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .padding(.horizontal, 20)
                    .padding(.top, 8)
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .onTapGesture { self.message = nil }
                    .task(id: message) {
                        try? await Task.sleep(nanoseconds: 5_000_000_000)
                        if !Task.isCancelled { self.message = nil }
                    }
                    .accessibilityAddTraits(.isStaticText)
            }
        }
        .animation(.schifta, value: message)
    }
}

extension View {
    func notice(_ message: Binding<String?>) -> some View {
        modifier(NoticeModifier(message: message))
    }
}

// MARK: - Teilen

/// System-Teilen für eine Datei (PDF, Daten-Export).
struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

/// Datei mit Kennung, damit `sheet(item:)` sie zeigen kann.
struct SharedFile: Identifiable {
    let url: URL
    var id: String { url.absoluteString }
}


// MARK: - Projekt-Menü

/// Natives Projekt-Menü (Stefan, 14.12.2026): echtes SwiftUI-`Menu`,
/// ab iOS 26 vom System in Liquid Glass gezeichnet. Gemeinsamer Filter
/// für „Heute" (Leitung und Team) über `schifta.activeSite`.
struct ProjectMenu: View {
    @EnvironmentObject private var state: AppState
    @AppStorage("schifta.activeSite") private var activeSite: String = ""

    var body: some View {
        Menu {
            Picker(T("Projekt"), selection: $activeSite) {
                Label(T("Alle Projekte"), systemImage: "square.grid.2x2").tag("")
                ForEach(state.sites) { site in
                    Text(site.name).tag(site.name)
                }
            }
            .pickerStyle(.inline)
        } label: {
            HStack(spacing: 6) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(state.company?.company?.name ?? "Schifta")
                        .font(.system(size: 16, weight: .heavy))
                        .foregroundStyle(Palette.ink)
                        .lineLimit(1)
                    Text(activeSite.isEmpty ? T("Alle Projekte") : activeSite)
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(Palette.soft)
                        .lineLimit(1)
                }
                Image(systemName: "chevron.up.chevron.down")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundStyle(Palette.soft)
            }
            .fixedSize()
        }
        .menuOrder(.fixed)
        .accessibilityLabel(T("Projekt wählen"))
    }
}


/// Inhalt läuft oben unter Statusleiste/Kopf und unten unter die Leiste durch;
/// die Ränder blenden weich aus (Liquid Glass ab iOS 26).
struct SoftScrollEdges: ViewModifier {
    @ViewBuilder
    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) {
            content
                .scrollEdgeEffectStyle(.soft, for: .all)
                .toolbarBackground(.hidden, for: .navigationBar)
        } else {
            content
        }
    }
}


/// Seitentitel (h1) ganz oben im Kopf, links (Stefan, 15.12.2026) — kein großer Titel mehr im Inhalt.
struct PageTitleModifier: ViewModifier {
    let title: String
    func body(content: Content) -> some View {
        content
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if #available(iOS 26.0, *) {
                    ToolbarItem(placement: .topBarLeading) { PageTitleText(text: title) }
                        .sharedBackgroundVisibility(.hidden)
                } else {
                    ToolbarItem(placement: .topBarLeading) { PageTitleText(text: title) }
                }
            }
    }
}

struct PageTitleText: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.system(size: 26, weight: .heavy))
            .tracking(-0.6)
            .foregroundStyle(Palette.ink)
            .fixedSize()
            .accessibilityAddTraits(.isHeader)
    }
}

extension View {
    func pageTitle(_ title: String) -> some View { modifier(PageTitleModifier(title: title)) }
}
