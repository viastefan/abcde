import SwiftUI

// MARK: - Ruhige Fenster zum Anlegen (Stefan, 16.12.2026, 1:08 Uhr)
// Ein großes Feld, darunter wenige Zeilen mit Vorauswahl. Eine Zeile geht erst beim
// Antippen auf, immer nur eine. Die Haupttaste steht fest am unteren Rand.

struct FormSheet<Content: View>: View {
    let title: String
    let button: String
    let ready: Bool
    let busy: Bool
    var error: String? = nil
    /// Während Aven zuhört oder getippt wird, gehört der Platz unten dem Feld.
    var quiet = false
    let go: () -> Void
    @ViewBuilder let content: Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text(title).sheetTitle()
                content
                if let error {
                    Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(16)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            // Unter dem Griff derselbe Abstand wie in allen Blättern; unten Luft, damit die Taste nichts verdeckt.
            .padding(.horizontal, 24).padding(.top, Metrics.gripSpace).padding(.bottom, 36)
        }
        .scrollBounceBehavior(.basedOnSize)
        .scrollIndicators(.hidden)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !quiet {
            BigButton(title: button, busy: busy, go: go).disabled(!ready)
                .padding(.horizontal, 24).padding(.top, 14).padding(.bottom, 12)
                .background {
                    LinearGradient(stops: [.init(color: Palette.paper.opacity(0), location: 0), .init(color: Palette.paper.opacity(0.98), location: 0.2)], startPoint: .top, endPoint: .bottom)
                        .ignoresSafeArea(edges: .bottom).allowsHitTesting(false)
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.schifta, value: quiet)
        .pageBackground()
    }
}

/// Inhalt scrollt, die Haupttasten bleiben immer unten angeheftet, auch wenn der Inhalt kurz oder lang ist
/// (Stefan, 26.12.2026, 17:12: „Buttons, wenn der Inhalt zu klein ist, immer unten anheften"). Gleicher Abstand zum Rand in jedem Fenster.
struct FootScroll<Content: View, Foot: View>: View {
    @ViewBuilder let content: Content
    @ViewBuilder let foot: Foot
    var body: some View {
        ScrollView { content }
            .scrollBounceBehavior(.basedOnSize)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 10) { foot }
                    .frame(maxWidth: .infinity).padding(.horizontal, Metrics.pagePadding).padding(.top, 16).padding(.bottom, 4)
                    .background {
                        LinearGradient(stops: [.init(color: Palette.paper.opacity(0), location: 0), .init(color: Palette.paper.opacity(0.94), location: 0.24)], startPoint: .top, endPoint: .bottom)
                            .ignoresSafeArea(edges: .bottom).allowsHitTesting(false)
                    }
            }
    }
}

/// Großes Feld ohne Kasten: hier wird geschrieben.
struct FormHero: View {
    let hint: String
    @Binding var text: String
    var body: some View {
        TextField(hint, text: $text, prompt: Text(hint).foregroundStyle(Palette.faint), axis: .vertical)
            .font(.pt(24, .bold)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1...8)
            .padding(.horizontal, 22).padding(.vertical, 22)
            .cardGround()
    }
}

struct FormCard<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        VStack(spacing: 0) { content }
            .padding(.vertical, 8)
            .cardGround()
    }
}

/// Zeichen, Name, gewählter Wert.
struct FormRowLabel: View {
    let symbol: String
    let title: String
    let value: String
    var missing = false
    var open: Bool? = nil
    var body: some View {
        HStack(spacing: 12) {
            // „i3d-…" sind die 3D-Zeichen der App, alles andere Apple-Symbole.
            if symbol.hasPrefix("i3d-") {
                // Feine Linie wie unter „Mehr".
                GlowIcon(name: String(symbol.dropFirst(4)), size: 28)
            } else {
                Image(systemName: symbol).font(.mark(18, .semibold)).foregroundStyle(Palette.ink).frame(width: 28)
            }
            Text(title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).layoutPriority(1)
            Spacer(minLength: 4)
            Text(value).minimumScaleFactor(0.8).font(Typo.body).foregroundStyle(Palette.soft).lineLimit(1)
            Image(systemName: "chevron.down").font(.mark(12, .bold)).foregroundStyle(Palette.faint)
                .rotationEffect(.degrees(open == nil ? -90 : open == true ? 180 : 0))
        }
        .padding(.horizontal, 22).frame(minHeight: 62).contentShape(Rectangle())
    }
}

struct FormRow<Extra: View>: View {
    let id: String
    let symbol: String
    let title: String
    let value: String
    var missing = false
    @Binding var open: String
    @ViewBuilder let extra: Extra

    var body: some View {
        let on = open == id
        VStack(alignment: .leading, spacing: 0) {
            Button { Haptics.select(); withAnimation(.schifta) { open = on ? "" : id } } label: {
                FormRowLabel(symbol: symbol, title: title, value: value, missing: missing, open: on)
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(on ? .isSelected : [])
            if on {
                extra
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 22).padding(.top, 4).padding(.bottom, 18)
                    .transition(.opacity)
            }
        }
        // Beim Auf- und Zuklappen bleibt der Inhalt in seiner Zeile und läuft nicht über die nächste (26.12.2026).
        .clipped()
    }
}

/// Person zum Antippen: Gesicht und Vorname in einer Kapsel, gewählt gefüllt. Überall dieselbe, im Plan, beim Einteilen und in Ansagen.
struct FaceChip: View {
    let name: String
    let email: String
    let on: Bool
    /// Statt des Vornamens, wenn zwei gleich heißen („Stefan D.").
    var label: String? = nil
    let go: () -> Void
    var body: some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            HStack(spacing: 8) {
                // Oben, unten und links gleich viel Luft. Der Tipp wählt, auch auf dem Gesicht: er öffnet hier nie das Profil.
                Avatar(name: name, size: 34, email: email, opens: false)
                Text(label ?? name.split(separator: " ").first.map(String.init) ?? name).font(Typo.strong).foregroundStyle(on ? Palette.pickedInk : Palette.ink).lineLimit(1)
            }
            .padding(.leading, 4).padding(.trailing, 16).frame(height: 46)
            .background(on ? Palette.picked : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(name).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Auswahl-Kapsel: gewählt ist sie gefüllt, die Schrift immer in der Gegenfarbe.
struct PickChip<Lead: View>: View {
    let title: String
    let on: Bool
    let go: () -> Void
    @ViewBuilder let lead: Lead
    var body: some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            HStack(spacing: 9) {
                lead
                Text(title).font(.pt(15, .semibold)).lineLimit(1)
            }
            .foregroundStyle(on ? Palette.pickedInk : Palette.ink)
            .padding(.horizontal, 17).frame(minHeight: 42)
            .background(on ? Palette.picked : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
}
extension PickChip where Lead == EmptyView {
    init(_ title: String, on: Bool, go: @escaping () -> Void) { self.init(title: title, on: on, go: go) { EmptyView() } }
}

// MARK: - Angefangenes behalten

/// Blätter mit vielen Feldern: wischt man eines aus Versehen weg, steht beim nächsten Öffnen alles wieder da (eine Stunde lang).
/// Nur im Arbeitsspeicher und je Konto, nie auf der Platte: Unfall und Formulare sind persönlich.
@MainActor
enum Unsent {
    private static var box: [String: (at: Date, value: Any)] = [:]
    private static func key(_ what: String) -> String { (AppState.current?.me?.email.lowercased() ?? "") + "|" + what }

    static func keep<T>(_ what: String, _ value: T?) {
        if let value { box[key(what)] = (at: Date(), value: value) } else { box[key(what)] = nil }
    }

    static func take<T>(_ what: String, as type: T.Type) -> T? {
        guard let hit = box[key(what)], Date().timeIntervalSince(hit.at) < 3600 else { return nil }
        return hit.value as? T
    }
}
