import SwiftUI

/// „Darstellung" als eigenes Fenster (Stefan, 26.12.2026, 12:50: „alles in ein Pop-up, in Mehr nur noch eine Taste"): Hell und Dunkel
/// als kleine Bilder der App, darunter Farbe, Zeichen, Sprache und Haptik. Nichts davon fällt weg.
struct AppearanceSheet: View {
    @EnvironmentObject private var state: AppState
    @EnvironmentObject private var language: L10n
    @AppStorage(Haptics.key) private var haptics = true
    @AppStorage(IconStyle.key) private var icons3D = false
    @State private var showAccent = false
    @State private var askReset = false
    @State private var cleared = false
    /// So hoch wie der Inhalt, nie leer und nie abgeschnitten.
    @State private var tall: CGFloat = 640

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                Text(T("Darstellung")).sheetTitle()
                HStack(spacing: 10) {
                    ForEach([AppTheme.light, .dark, .system], id: \.self) { t in ThemeTile(theme: t, on: state.theme == t) { state.setTheme(t) } }
                }
                VStack(spacing: 0) {
                    Button { Haptics.tap(); showAccent = true } label: {
                        row(T("Farbe")) {
                            Text(Accent.choices.first { $0.hex == Accent.hex }?.name ?? T("Eigene Farbe")).font(Typo.rowSmall).foregroundStyle(Palette.soft).lineLimit(1)
                            Circle().fill(Palette.live).frame(width: 26, height: 26)
                            RowArrow()
                        }
                    }
                    .buttonStyle(PressStyle())
                    row(T("Zeichen")) {
                        Picker(T("Zeichen"), selection: $icons3D) { Text(T("Linie")).tag(false); Text(T("3D")).tag(true) }.pickerStyle(.segmented).frame(width: 160)
                    }
                    row(T("Sprache")) {
                        Picker(T("Sprache"), selection: Binding(get: { language.code }, set: { language.set($0) })) {
                            ForEach(L10n.supported, id: \.code) { Text($0.name).tag($0.code) }
                        }
                        .pickerStyle(.menu).tint(Palette.soft).padding(.trailing, -10)
                    }
                    row(T("Haptik")) { Toggle(T("Haptik"), isOn: $haptics).labelsHidden().tint(Palette.switchOn) }
                }
                .padding(.vertical, 6)
                .cardGround(26)
                // Umschalter, Filter und weggewischte Karten wie am ersten Tag (A7, Stefan, 28.12.2026: „zurücksetzen lassen, auch alles
                // Modulare"). Die Reihenfolge auf „Heute" hat ihr eigenes Zurücksetzen, weil sie am Konto hängt.
                Button { Haptics.tap(); askReset = true } label: {
                    row(cleared ? T("Ansicht ist zurückgesetzt") : T("Ansicht zurücksetzen")) {
                        Image(systemName: cleared ? "checkmark" : "arrow.counterclockwise").font(.mark(16, .semibold)).foregroundStyle(Palette.soft).contentTransition(.symbolEffect(.replace))
                    }
                }
                .buttonStyle(PressStyle()).disabled(cleared).cardGround(26)
            }
            .padding(.horizontal, 24).padding(.top, 26).padding(.bottom, 32)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround()
        .presentationDetents([.height(min(tall + Metrics.gripSpace, UIScreen.main.bounds.height * 0.88))])
        .confirmationDialog(T("Ansicht zurücksetzen?"), isPresented: $askReset, titleVisibility: .visible) {
            Button(T("Zurücksetzen")) { ViewReset.run(); Haptics.notify(.success); withAnimation(.schifta) { cleared = true } }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Umschalter, Filter und ausgeblendete Karten stehen wieder wie am Anfang. Deine Daten bleiben.")) }
        .sheet(isPresented: $showAccent) { AccentSheet().presentationDetents(Metrics.tall).schiftaSheet() }
    }

    private func row<C: View>(_ title: String, @ViewBuilder _ value: () -> C) -> some View {
        HStack(spacing: 10) {
            Text(title).font(Typo.row).foregroundStyle(Palette.ink).lineLimit(1)
            Spacer(minLength: 8)
            value()
        }
        .padding(.horizontal, 18).frame(minHeight: 56).contentShape(Rectangle())
    }
}

/// Was die App sich nur für die Ansicht auf diesem iPhone merkt. Nie Daten, nie Erlaubnisse, nie die Darstellung selbst.
enum ViewReset {
    private static let starts = ["hub-", "freigaben-"]
    private static let single = ["schifta.activeSite", "schifta.team.mode", "heute-chat-weg", "heute-abgeschlossen"]
    static func run() {
        let store = UserDefaults.standard
        for key in store.dictionaryRepresentation().keys where single.contains(key) || starts.contains(where: { key.hasPrefix($0) }) { store.removeObject(forKey: key) }
    }
}

/// Ein kleines Bild der App in Hell, Dunkel oder zur Hälfte beides.
struct ThemeTile: View {
    let theme: AppTheme
    let on: Bool
    let pick: () -> Void

    var body: some View {
        Button { Haptics.select(); withAnimation(.schifta) { pick() } } label: {
            VStack(spacing: 9) {
                ZStack {
                    switch theme {
                    case .light: face(false)
                    case .dark: face(true)
                    case .system:
                        face(false)
                        face(true).mask { GeometryReader { g in Path { p in
                            p.move(to: CGPoint(x: g.size.width, y: 0)); p.addLine(to: CGPoint(x: g.size.width, y: g.size.height)); p.addLine(to: CGPoint(x: 0, y: g.size.height)); p.closeSubpath()
                        } } }
                    }
                }
                .frame(height: 122).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .overlay { RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Palette.edge, lineWidth: 0.8) }
                .padding(4)
                .overlay { RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(on ? Palette.calm : .clear, lineWidth: 2.5) }
                Text(theme.label).font(.pt(15, on ? .semibold : .medium)).foregroundStyle(on ? Palette.ink : Palette.soft).lineLimit(1)
            }
            .frame(maxWidth: .infinity).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    private func face(_ dark: Bool) -> some View {
        let ground = Color(hex: dark ? 0x050607 : 0xF1F1F1), card = Color(hex: dark ? 0x1C1F23 : 0xFFFFFF), line = Color(hex: dark ? 0xF4F5F6 : 0x141414)
        return ZStack(alignment: .top) {
            ground
            VStack(alignment: .leading, spacing: 7) {
                Capsule().fill(line.opacity(0.85)).frame(width: 34, height: 6)
                RoundedRectangle(cornerRadius: 9, style: .continuous).fill(LinearGradient(colors: [Color(hex: 0x74B7FA), Color(hex: 0x1F7AF0)], startPoint: .topLeading, endPoint: .bottomTrailing)).frame(height: 36)
                HStack(spacing: 6) {
                    RoundedRectangle(cornerRadius: 8, style: .continuous).fill(card)
                    RoundedRectangle(cornerRadius: 8, style: .continuous).fill(card)
                }
                .frame(height: 26)
                RoundedRectangle(cornerRadius: 8, style: .continuous).fill(card).frame(height: 30)
            }
            .padding(.horizontal, 11).padding(.top, 15)
        }
    }
}
