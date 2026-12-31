import SwiftUI
import UIKit

// MARK: - Druck-Rückmeldung

/// Kaum merkliches Einsinken beim Tippen.
struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View { PressBody(configuration: configuration) }

    private struct PressBody: View {
        @Environment(\.isEnabled) private var isEnabled
        @Environment(\.accessibilityReduceMotion) private var reduceMotion
        let configuration: ButtonStyleConfiguration
        /// Bleibt kurz stehen: Ein schneller Tipp in einer Liste dauert sonst nur ein Bild lang
        /// und man sieht nicht, dass die Taste reagiert hat (Stefan, 15.12.2026).
        @State private var down = false
        @State private var since = Date.distantPast
        @State private var over = false

        var body: some View {
            configuration.label
                .brightness(over && !down ? 0.04 : 0)
                .scaleEffect(reduceMotion ? 1 : (down ? 0.94 : (over ? 1.015 : 1)))
                .opacity(down ? 0.72 : 1)
                .onHover { inside in withAnimation(.easeOut(duration: 0.18)) { over = inside && isEnabled } }
                .onChange(of: configuration.isPressed) { _, pressed in
                    if pressed {
                        since = Date()
                        Haptics.press()
                        withAnimation(.easeOut(duration: 0.07)) { down = true }
                    } else {
                        let rest = max(0, 0.14 - Date().timeIntervalSince(since))
                        DispatchQueue.main.asyncAfter(deadline: .now() + rest) {
                            withAnimation(.spring(response: 0.32, dampingFraction: 0.58)) { down = false }
                        }
                    }
                }
        }
    }
}

// MARK: - Flächen

/// Karte: eine ruhige Fläche, kein Rahmen, keine Linie.
/// Liegt die Ansicht auf einer grauen Karte? Dann sind ruhige Kreise weiß statt grau.
private struct OnCardKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    var onCard: Bool { get { self[OnCardKey.self] } set { self[OnCardKey.self] = newValue } }
    /// In `SoftSwitch` bleiben beide Seiten geladen; nur die sichtbare bestimmt Kopf und Glasverlauf.
    var pageShown: Bool { get { self[PageShownKey.self] } set { self[PageShownKey.self] = newValue } }
}
private struct PageShownKey: EnvironmentKey { static let defaultValue = true }

struct Card<Content: View>: View {
    private let padding: CGFloat
    private let content: Content

    private let tint: Color?
    private let rows: Bool

    init(padding: CGFloat = 20, tint: Color? = nil, @ViewBuilder content: () -> Content) {
        self.padding = padding
        self.tint = tint
        self.rows = false
        self.content = content()
    }

    /// Karte für Zeilen (`RowLabel`): die Zeilen bringen ihre Luft oben und unten selbst mit, darum hier fast keine.
    /// So ist eine einzelne Zeile genauso flach wie eine in der Liste (Stefan, 26.12.2026, 10:10).
    init(rows: Bool, tint: Color? = nil, @ViewBuilder content: () -> Content) {
        self.padding = rows ? 8 : 20
        self.tint = tint
        self.rows = rows
        self.content = content()
    }

    var body: some View {
        // Der Stapel hält lose Teile zusammen: ohne ihn bekam jedes Teil einer Karte seinen eigenen Kasten (Bewertungen, 31.12.2026).
        VStack(alignment: .leading, spacing: 0) { content }
            .padding(.horizontal, padding).padding(.vertical, rows ? 2 : padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                if let tint { RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous).fill(tint) }
                else { Color.clear.cardGround() }
            }
            .environment(\.onCard, true)
    }
}

extension View {
    /// Papier-Grund bis unter Statusleiste und Home-Anzeige.
    func pageBackground() -> some View { modifier(PageGround()) }
}

/// Grund einer Seite. In einem Fenster scheint das weiße Glas des Fensters durch; nur weitergeschobene Seiten sind dort
/// deckend, sonst lägen beim Wechsel zwei Inhalte übereinander.
struct PageGround: ViewModifier {
    @Environment(\.glassSheet) private var glass
    @State private var pushed = false
    func body(content: Content) -> some View {
        content
            .background { if !glass || pushed { Palette.paper.ignoresSafeArea() } }
            .background { if glass { PushProbe { now in if now != pushed { pushed = now } }.frame(width: 0, height: 0).accessibilityHidden(true) } }
            .modifier(ClearStack(on: glass))
            .modifier(SoftScrollEdges())
    }
}
private struct ClearStack: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View {
        if on { content.containerBackground(.clear, for: .navigation) } else { content }
    }
}
/// Grund für Fenster ohne eigene Seite: im Glas-Fenster keiner, sonst das Papier.
private struct SheetGround: ViewModifier {
    @Environment(\.glassSheet) private var glass
    func body(content: Content) -> some View { content.background { if !glass { Palette.paper } } }
}
extension View { func sheetGround() -> some View { modifier(SheetGround()) } }
private struct GlassSheetKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    /// Steht die Seite in einem Glas-Fenster?
    var glassSheet: Bool { get { self[GlassSheetKey.self] } set { self[GlassSheetKey.self] = newValue } }
}

/// Weißes Liquid Glass (Stefan, 26.12.2026, 11:15: „alle Pop-ups in diesem exakten 1:1 Liquid Glass, weiß"): was dahinter liegt,
/// scheint nur als weicher Schleier durch, oben eine helle Lichtkante. So deckend wie im Vorbild, damit Text immer gut lesbar ist.
struct WhiteGlass<S: InsettableShape>: View {
    let shape: S
    /// Wie dicht der weiße Schleier ist. Weniger lässt mehr vom Grund durchscheinen.
    var veil: Double = 0.84
    var body: some View {
        shape.fill(veil < 0.6 ? AnyShapeStyle(.ultraThinMaterial) : AnyShapeStyle(.regularMaterial))
            .overlay { shape.fill(Color(light: 0xFCFCFC, dark: 0x121417).opacity(veil)) }
            .overlay { shape.strokeBorder(Palette.glassEdge, lineWidth: 1) }
    }
}
/// Schwebende Glas-Karte über der Seite, wie im Vorbild unten.
extension View {
    func glassCard(_ radius: CGFloat = 34) -> some View {
        background { WhiteGlass(shape: RoundedRectangle(cornerRadius: radius, style: .continuous)).shadow(color: .black.opacity(0.10), radius: 22, y: 8) }
    }
}

// MARK: - Tasten

/// Die eine Hauptaktion einer Seite. Ab iOS 26 echtes Liquid Glass
/// (`.glassProminent`, getönt in Tinte), davor Tinte auf Papier.
/// Fläche der Haupttaste (Stefan, 25.12.2026: „nicht altmodisch grün, im Lightmode weiß, 3D, ohne viel Schatten,
/// auch innerer Schatten, Liquid Glass"): helle gewölbte Kapsel mit Lichtkante oben, leiser Kante unten und
/// einem flachen Schatten. Im Dunkeln dieselbe Form in der hellen Kartenfarbe.
struct KeyFace: View {
    var solid = false
    var body: some View {
        // 26.12.2026, 06:26 (Stefan: „Buttons eher weiß, wie Demo ansehen"): weiße Kapsel mit ganz flachem Schatten.
        // `solid` ist die eine gefüllte Taste im Graublau (Anmelden auf dem ersten Bildschirm).
        Capsule().fill(solid ? AnyShapeStyle(Palette.action) : Palette.key)
    }
}

struct PrimaryButton: View {
    let title: String
    var isLoading: Bool = false
    var isEnabled: Bool = true
    /// Gefüllt im Graublau mit weißer Schrift: nur dort, wo zwei Tasten untereinander stehen und eine führt.
    var solid: Bool = false
    let action: () -> Void
    @Environment(\.onCard) private var onCard
    /// Auf einer weißen Karte wäre die weiße Taste unsichtbar: dort ist sie immer gefüllt (Stefan, 26.12.2026, 08:08).
    private var filled: Bool { solid || onCard }

    private var label: some View {
        HStack(spacing: 10) {
            if isLoading {
                ProgressView().tint(filled ? Palette.startGlyph : Palette.keyGlyph)
            }
            Text(title)
                .font(Typo.strong)
                .multilineTextAlignment(.center)
        }
        .foregroundStyle(filled ? Palette.startGlyph : Palette.keyGlyph)
        .frame(maxWidth: .infinity, minHeight: 30)
    }

    var body: some View {
        Group {
            if !isEnabled, !isLoading {
                // Noch nicht bereit: ruhige graue Fläche mit lesbarer Schrift. Das Glas des Systems
                // wurde gesperrt fast weiß, Taste und Text waren nicht zu erkennen (Stefan, 16.12.2026).
                Text(title).font(Typo.strong).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                    .padding(.horizontal, 24).frame(maxWidth: .infinity, minHeight: 48)
                    .background(Palette.fill, in: Capsule())
                    .accessibilityElement(children: .combine).accessibilityAddTraits(.isButton).accessibilityHint(T("Noch nicht ausgefüllt"))
            } else {
                Button(action: action) {
                    label
                        .padding(.horizontal, 24)
                        .padding(.vertical, 9)
                        .frame(minHeight: 48)
                        .background { KeyFace(solid: filled) }
                        .contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        // Beim Laden bleibt die Taste, wie sie ist, sie nimmt nur keine Tipps mehr an.
        .allowsHitTesting(isEnabled && !isLoading)
        .animation(.schifta, value: isEnabled)
    }
}

/// Nebentaste: weiße Kapsel ohne Schatten.
struct QuietButton: View {
    let title: String
    var systemImage: String? = nil
    var isLoading: Bool = false
    let action: () -> Void
    @Environment(\.onCard) private var onCard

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
        Button(action: action) {
            label
                .padding(.horizontal, 22).padding(.vertical, 9).frame(minHeight: 48)
                .background {
                    // Klare weiße Kapsel mit haarfeiner Kante. Das Glas des Systems warf einen breiten grauen Schatten
                    // (Stefan, 26.12.2026, 22:43: „weniger Schatten, geiler"). Auf einer weißen Karte ruhiges Grau, sonst wäre sie unsichtbar.
                    Capsule().fill(onCard ? Palette.fill : Palette.lift)
                        .overlay { if !onCard { Capsule().strokeBorder(Palette.edge, lineWidth: 0.8) } }
                }
                .contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
        .disabled(isLoading)
    }
}

/// Zeichen für jede Taste oben rechts in der Leiste. Ab iOS 26 legt das System selbst den
/// Liquid-Glass-Kreis an (44 pt, wie beim Zurück-Pfeil), davor ein gleich großer Material-Kreis.
/// Deshalb nie einen eigenen Kreis dahinter und nie Text statt Zeichen (Stefan, 15.12.2026).
/// 26.12.2026, 08:04 (Stefan: „den weißen Hintergrund raus, erst beim Scrollen smooth einblenden"): ganz oben steht nur
/// das Zeichen; läuft Inhalt darunter durch, kommt der Kreis weich dazu.
struct HeadIcon: View {
    let name: String
    @ObservedObject private var head = HeadState.shared
    init(_ name: String) { self.name = name }
    var body: some View {
        // Das X in Blättern mit Griff liegt immer im Liquid-Glass-Kreis, ein Stück von der runden Ecke weg (Stefan, 26.12.2026, 10:09 und 12:00), alles andere erst beim Scrollen.
        if name == "xmark" { HeadDisc(name).offset(x: -8) } else { plain }
    }
    /// Zurück zeigt im Arabischen nach rechts: diese Namen drehen sich mit der Leserichtung, sonst sehen sie gleich aus.
    static func turned(_ n: String) -> String { n == "chevron.left" ? "chevron.backward" : n == "chevron.right" ? "chevron.forward" : n }
    private var plain: some View {
        Image(systemName: Self.turned(name)).font(.fixed(17, .bold)).foregroundStyle(Palette.ink)
            .frame(width: 44, height: 44)
            .background {
                // Beim Scrollen echtes Liquid Glass statt der matten Scheibe (Stefan, 31.12.2026, 02:40: „mehr liquid, wie bei Meta").
                glass
                    .opacity(head.scrolled ? 1 : 0)
                    .animation(.easeOut(duration: 0.28), value: head.scrolled)
            }
            .contentShape(Circle())
    }
    @ViewBuilder private var glass: some View {
        if #available(iOS 26.0, *) {
            Color.clear.frame(width: 44, height: 44).glassEffect(.regular, in: .circle)
        } else {
            Circle().fill(.ultraThinMaterial).overlay(Circle().fill(Palette.surface.opacity(0.72)))
        }
    }
}

/// Taste im Kopf ohne den festen Glas-Kreis des Systems; den Grund zeichnet `HeadIcon` selbst.
struct HeadItem<Content: View>: ToolbarContent {
    let place: ToolbarItemPlacement
    /// Ohne den Systemkreis rückt die Leiste die Taste 10 pt nach innen; so steht sie wieder auf der Kante der Seite.
    let shift: CGFloat
    let content: Content
    init(_ place: ToolbarItemPlacement, shift: CGFloat = 10, @ViewBuilder content: () -> Content) { self.place = place; self.shift = shift; self.content = content() }
    var body: some ToolbarContent {
        if #available(iOS 26.0, *) {
            ToolbarItem(placement: place) { content.buttonStyle(.plain).offset(x: shift).modifier(HeadPin(leading: shift < 0)) }.sharedBackgroundVisibility(.hidden)
        } else {
            ToolbarItem(placement: place) { content.buttonStyle(.plain) }
        }
    }
}

/// Ob die vorderste Seite gescrollt ist. Jede Seite meldet sich beim Erscheinen an und beim Verschwinden ab,
/// so gilt nach dem Schließen eines Blatts wieder der Stand der Seite darunter.
final class HeadState: ObservableObject {
    static let shared = HeadState()
    @Published private(set) var scrolled = false
    private var pages: [(id: UUID, on: Bool)] = []
    func set(_ id: UUID, _ on: Bool, front: Bool = false) {
        if front { pages.removeAll { $0.id == id }; pages.append((id, on)) }
        else if let i = pages.firstIndex(where: { $0.id == id }) { pages[i].on = on }
        sync()
    }
    func leave(_ id: UUID) { pages.removeAll { $0.id == id }; sync() }
    private func sync() { let now = pages.last?.on ?? false; if now != scrolled { scrolled = now } }
}

/// „Jetzt" an der Schicht, die gerade dran ist (Stefan, 26.12.2026, 10:19).
struct NowTag: View {
    var body: some View {
        Text(T("Jetzt")).font(.pt(13, .heavy)).foregroundStyle(Palette.startGlyph).lineLimit(1).fixedSize()
            .padding(.horizontal, 9).padding(.vertical, 3).background(Palette.calm, in: Capsule())
    }
}

/// Dieselbe Taste außerhalb der Systemleiste (eigene Köpfe von Blättern).
struct HeadDisc: View {
    let name: String
    init(_ name: String) { self.name = name }
    var body: some View {
        let icon = Image(systemName: HeadIcon.turned(name)).font(.fixed(17, .bold)).foregroundStyle(Palette.ink).frame(width: 44, height: 44).contentShape(Circle())
        if #available(iOS 26.0, *) { icon.glassEffect(.regular.interactive(), in: .circle) }
        else { icon.background(.ultraThinMaterial, in: Circle()) }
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
                    .font(.mark(17, .semibold))
                    .foregroundStyle(Palette.ink)
                    .frame(width: 30, height: 30)
            }
            .buttonStyle(.glass)
            .buttonBorderShape(.circle)
            .accessibilityLabel(label)
        } else {
            Button(action: action) {
                Image(systemName: systemImage)
                    .font(.mark(17, .semibold))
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
    var color: Color = Palette.link
    var size: CGFloat = 10

    var body: some View {
        Circle().fill(color).frame(width: size, height: size)
    }
}

/// Tipp aufs Gesicht: das Profil der Person als Blatt, über allem, was gerade offen ist.
private struct FaceTap: ViewModifier {
    let member: Member?
    /// Das eigene Gesicht: führt ins eigene Profil (I17, Stefan, 30.12.2026, 03:16).
    var own = false
    let state: AppState
    func body(content: Content) -> some View {
        if own {
            content.contentShape(Circle()).onTapGesture { Haptics.tap(); OwnProfile.open(state) }
        } else if let m = member {
            content.contentShape(Circle()).onTapGesture {
                Haptics.tap()
                let fit = FaceSheetFit()
                let page = NavigationStack { PersonProfileView(member: m, fit: fit) }.environmentObject(state).environmentObject(L10n.shared).tint(Palette.primary)
                let host = UIHostingController(rootView: page)
                host.modalPresentationStyle = .pageSheet
                if let sheet = host.sheetPresentationController {
                    // So hoch wie der Inhalt, nicht die ganze Seite mit leerer Fläche darunter (Stefan, 30.12.2026, 04:31).
                    fit.sheet = sheet
                    sheet.detents = [fit.detent]; sheet.prefersGrabberVisible = true; sheet.preferredCornerRadius = 34
                }
                LeaveApp.top()?.present(host, animated: true)
            }
        } else { content }
    }
}

/// Gesicht: Profilbild, wenn die Person eins hat (Web-Regel), sonst Anfangsbuchstaben.
struct Avatar: View {
    @Environment(\.onCard) private var onCard
    // Nicht aus der Umgebung: auf der Karte fehlt sie manchmal, dann stürzte die App ab.
    @ObservedObject private var state = AppState.current ?? AppState()
    let name: String
    var size: CGFloat = 44
    /// E-Mail der Person: damit sucht der Avatar das Profilbild in Team und Profil.
    var email: String? = nil
    /// Bild-Adresse direkt (z. B. aus Objekt-Crew), sonst Suche über die E-Mail.
    var url: String? = nil
    /// Ein Tipp aufs Gesicht öffnet das Profil der Person, beim eigenen das eigene (Stefan, 30.12.2026, 03:16: „egal wo ich ein Profilbild
    /// sehe, kann ich immer draufklicken"). Aus nur dort, wo das Gesicht reine Zier ist, sich bewegt oder selbst die Taste einer Auswahl
    /// ist: sonst öffnet sich das Profil, statt dass die Person gewählt wird.
    var opens: Bool = true
    /// Plus/Ultra: farbiger, ruhig drehender Ring ums Bild (wie im Web).
    var ring: Bool = false
    /// Grüner „arbeitet gerade“-Punkt: nur im Team (Heute, Team-Liste), nie am eigenen Profilbild im Header.
    var live: Bool = true
    /// Aus: nie das Foto, immer die Anfangsbuchstaben (Profilkarte in „Mehr").
    var showPhoto: Bool = true

    private var isPaid: Bool { (state.company?.company?.mine ?? "free") != "free" }

    private var isLive: Bool {
        guard live else { return false }
        guard let mail = email?.lowercased(), !mail.isEmpty else { return false }
        if mail == state.me?.email.lowercased() { return state.activeShift != nil }
        return state.working[mail] != nil
    }

    private var initials: String {
        let parts = name.split(separator: " ").prefix(2)
        let letters = parts.compactMap { $0.first }.map { String($0) }.joined()
        return letters.isEmpty ? "?" : letters.uppercased()
    }

    private var photoURL: URL? {
        if !showPhoto { return nil }
        if let url, !url.isEmpty { return absoluteURL(url) }
        guard let email = email?.lowercased(), !email.isEmpty else { return nil }
        var raw: String?
        if state.me?.email.lowercased() == email { raw = state.me?.avatarUrl }
        if raw == nil { raw = state.company?.members?.items.first { $0.email.lowercased() == email }?.avatarUrl }
        guard let raw, !raw.isEmpty else { return nil }
        if raw.hasPrefix("http") { return URL(string: raw) }
        return URL(string: raw, relativeTo: AppConfig.baseURL)?.absoluteURL
    }

    /// Die Person hinter dem Gesicht, wenn sie zur Firma gehört und nicht ich selbst bin: nur dann führt der Tipp ins Profil.
    private var known: Member? {
        guard let mail = email?.lowercased(), !mail.isEmpty, mail != state.me?.email.lowercased() else { return nil }
        return state.company?.members?.items.first { $0.email.lowercased() == mail }
    }

    private var isMine: Bool {
        guard state.phase == .signedIn, let mail = email?.lowercased(), !mail.isEmpty else { return false }
        return mail == state.me?.email.lowercased()
    }

    /// Ohne eigenes Bild steht eine Figur da, passend zur Rolle (Stefan, 31.12.2026, 02:39). Frei, ohne Kreis darum.
    private var figure: String? {
        // Nur echte Adressen: eine Gruppe im Chat ist keine Person.
        guard showPhoto, let mail = email?.lowercased(), mail.contains("@") else { return nil }
        let member = state.company?.members?.items.first { $0.email.lowercased() == mail }
        let mine = mail == state.me?.email.lowercased()
        let lead = member.map { $0.memberRole == "admin" } ?? (mine && state.me?.role == "lead")
        return Figures.standard(mail, lead: lead)
    }

    private var fallback: some View {
        // Kleine Kreise zeigen einen Buchstaben, zwei liefen über den Rand.
        Text(size < 34 ? String(initials.prefix(1)) : initials)
            .font(.fixed(size < 34 ? size * 0.46 : max(14, size * 0.36), .bold))
            // Initialen in der gewählten Farbe der App. Ohne eigene Farbe ruhig: auf Weiß grau, auf grauen Karten weiß (Stefan, 16.12.2026).
            .foregroundStyle(Palette.isPlain ? Palette.ink : Palette.startGlyph)
            .frame(width: size, height: size)
            // Immer ein zartes Grau dahinter, auf jeder Fläche: auf weißen Karten war der Kreis weiß auf weiß und nicht zu sehen (Stefan, 26.12.2026, 13:27).
            .background(Palette.isPlain ? Color(light: 0xE9EBEE, dark: 0x2C3036) : Palette.live, in: Circle())
    }

    var body: some View {
        Group {
            if let url = photoURL {
                // Einmal geladen, steht das Gesicht danach sofort da. Der Lader des Systems gab beim Scrollen oft auf, dann standen in der
                // Chat-Liste nur Buchstaben, obwohl es ein Foto gibt (Stefan, 26.12.2026, 13:27).
                // Fotos rund, frei stehende Figuren ganz und ohne Scheibe dahinter (Stefan, 31.12.2026, 05:15: „mach es freistehend wieder überall").
                SitePicture(url: url, side: size > 110 ? PictureStore.large : PictureStore.face, face: true) { fallback }
                .frame(width: size, height: size)
            } else if let figure {
                Image(figure).resizable().interpolation(.high).scaledToFit().frame(width: size, height: size)
            } else {
                fallback
            }
        }
        // Arbeitet gerade: kleiner grüner Punkt links unten, genau auf der Kreislinie.
        .overlay(alignment: .bottomLeading) {
            if isLive {
                let d = max(8, size * 0.22)
                let rim = max(1.5, size * 0.045)
                LiveDot(size: d)
                    .padding(rim).background { Circle().fill(onCard ? Palette.surface : Palette.paper).padding(rim * 0.2) }
                    .offset(x: size * 0.1464 - d / 2 - rim, y: -(size * 0.1464 - d / 2 - rim))
                    .transition(.scale.combined(with: .opacity))
            }
        }
        .animation(.schifta, value: isLive)
        .background { if ring && isPaid { ProRing(size: size, ultra: state.company?.company?.mine == "ultra", url: photoURL) } }
        .modifier(FaceTap(member: opens ? known : nil, own: opens && isMine, state: state))
        .accessibilityHidden(true)
    }
}

/// Sanfter Schein HINTER dem Profilbild (Plus/Ultra): ein weicher Verlauf
/// in Kupfer und Sand, kein Ring, keine kreisende Linie. Free: gar nichts.
/// Ultra atmet nur ganz leicht (Helligkeit), es dreht sich nichts.
struct ProRing: View {
    let size: CGFloat
    var ultra: Bool = false
    var url: URL? = nil
    @State private var tones: [Color] = []

    var body: some View {
        Circle()
            .fill(LinearGradient(colors: tones.isEmpty ? [Palette.faint.opacity(0.5)] : tones, startPoint: .topLeading, endPoint: .bottomTrailing))
            .frame(width: size * 1.3, height: size * 1.3)
            .blur(radius: size * 0.2)
            .opacity(tones.isEmpty ? 0 : (ultra ? 0.42 : 0.26))
            .frame(width: size, height: size)
            .allowsHitTesting(false)
            .task(id: url) {
                guard let url else { return }
                let cols = await AvatarTones.shared.tones(url)
                withAnimation(.easeOut(duration: 0.6)) { tones = cols }
            }
    }
}

/// Farben aus dem Profilbild (oben/unten gemittelt), damit der Schein zum Bild passt.
actor AvatarTones {
    static let shared = AvatarTones()
    private var cache: [URL: [Color]] = [:]

    func tones(_ url: URL) async -> [Color] {
        if let hit = cache[url] { return hit }
        guard let (data, _) = try? await URLSession.shared.data(from: url), let img = UIImage(data: data)?.cgImage else { return [] }
        var px = [UInt8](repeating: 0, count: 2 * 2 * 4)
        let ok: Bool = px.withUnsafeMutableBytes { buf in
            guard let ctx = CGContext(data: buf.baseAddress, width: 2, height: 2, bitsPerComponent: 8, bytesPerRow: 8, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            ctx.interpolationQuality = .medium
            ctx.draw(img, in: CGRect(x: 0, y: 0, width: 2, height: 2))
            return true
        }
        guard ok else { return [] }
        func c(_ i: Int) -> Color {
            // Etwas sättigen, damit graue Bilder nicht matt wirken.
            let u = UIColor(red: CGFloat(px[i]) / 255, green: CGFloat(px[i + 1]) / 255, blue: CGFloat(px[i + 2]) / 255, alpha: 1)
            var h: CGFloat = 0, s: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
            u.getHue(&h, saturation: &s, brightness: &b, alpha: &a)
            return Color(hue: Double(h), saturation: Double(min(1, s * 1.35 + 0.08)), brightness: Double(max(0.55, b)))
        }
        let out = [c(0), c(12)]
        cache[url] = out
        return out
    }
}

/// Zeile mit Zeichen (ohne Fläche dahinter), Titel und optionalem Wert.
/// Der eine Pfeil für Zeilen und Karten: klein, fein, überall gleich (Stefan, 26.12.2026, 06:51 und 10:50).
/// Früher ein Pfeil am Ende jeder Zeile. Überall weg (Stefan, 26.12.2026, 23:47): dass man tippen kann, sagt die Karte selbst.
struct RowArrow: View { var body: some View { EmptyView() } }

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
        // Alle Zeilen in „Mehr" als 3D-Zeichen, gleiche Familie wie am Desktop (15.12.2026).
        "star.circle.fill": "i3d-pokal",
        "eurosign.circle": "i3d-geld",
        "eurosign.circle.fill": "i3d-geld",
        "banknote": "i3d-rechnung",
        "key": "i3d-schluessel",
        "key.fill": "i3d-schluessel",
        "airplane": "i3d-sanduhr",
        "dot.radiowaves.left.and.right": "i3d-team",
        "person.2.fill": "i3d-team",
        "lightbulb.fill": "i3d-wunsch",
        "lifepreserver.fill": "i3d-chat",
        "square.and.arrow.up": "i3d-dokumente",
        "location.fill": "i3d-rundgang",
        "gearshape.fill": "i3d-einstellungen",
        "iphone": "i3d-geraet",
        "house.fill": "i3d-home",
        "doc.plaintext.fill": "i3d-rechnung",
        "signature": "i3d-vertrag",
        "chart.bar": "i3d-preise",
        "globe": "i3d-chat",
        "hand.tap.fill": "i3d-geraet",
        "bell.fill": "i3d-glocke",
        "link.badge.plus": "BrandMark",
        "square.grid.2x2.fill": "i3d-einstellungen",
    ]
    /// Zeichen aus dem Satz → Linien-Zeichen des Systems.
    static let lines: [String: String] = [
        "i3d-team": "person.2", "i3d-aufgaben": "checklist", "i3d-kalender": "calendar", "i3d-glocke": "bell", "i3d-rundgang": "figure.walk",
        "i3d-kontrolle": "checkmark.shield", "i3d-bewertung": "star", "i3d-beanstandung": "exclamationmark.bubble", "i3d-putzmittel": "shippingbox",
        "i3d-formular": "list.clipboard", "i3d-unfall": "cross.case", "i3d-freigabe": "checkmark.circle", "i3d-sanduhr": "hourglass", "i3d-krank": "bandage",
        "i3d-geld": "eurosign.circle", "i3d-vertrag": "signature", "i3d-preise": "chart.bar", "i3d-schluessel": "key", "i3d-wunsch": "lightbulb",
        "i3d-pokal": "trophy", "i3d-uhr": "clock", "i3d-rechnung": "doc.plaintext", "i3d-dokumente": "doc.text", "i3d-wischmop": "wrench.and.screwdriver",
        "i3d-schild": "qrcode.viewfinder", "i3d-zauber": "sparkles", "i3d-markt": "storefront", "i3d-einstellungen": "gearshape", "i3d-objekte": "building.2", "i3d-chat": "bubble.left", "i3d-geraet": "iphone", "i3d-home": "house",
    ]
    /// Das Linien-Zeichen einer Zeile: aus dem Bildnamen, sonst das System-Symbol ohne Füllung.
    static func line(symbol: String, image: String?) -> String {
        if let image, let hit = lines[image] { return hit }
        let bare = symbol.hasSuffix(".fill") ? String(symbol.dropLast(5)) : symbol.replacingOccurrences(of: ".fill", with: "")
        if !bare.isEmpty, UIImage(systemName: bare) != nil { return bare }
        if !symbol.isEmpty, UIImage(systemName: symbol) != nil { return symbol }
        return "circle"
    }

    let symbol: String
    let title: String
    var value: String? = nil
    var tint: Color = Palette.ink
    var showsChevron: Bool = false
    var badge: Int = 0
    /// Zeichen aus dem Satz direkt („i3d-…"), wenn es kein System-Symbol dafür gibt (Schnellzugriff als Liste).
    var image: String? = nil

    var body: some View {
        // Zeichen und Text passen zusammen (Stefan, 25.12.2026: „Relation passt nicht, Abstand zu groß, zu dünn"):
        // das Zeichen so hoch wie die Schrift, näher am Text, der Strich kräftiger.
        HStack(spacing: 10) {
            // 3D-Zeichen wie im Web, wo es eines gibt (14.12.2026);
            // sonst das System-Symbol.
            // Schlichte Linien-Zeichen in Schriftfarbe statt der 3D-Bilder (Stefan, 30.12.2026, 23:55: „so Icons auch bei uns bei Mehr").
            if (image ?? RowLabel.image3D[symbol]) == "BrandMark" {
                Image("BrandMark").resizable().scaledToFit().frame(width: 27, height: 27)
            } else {
                // Etwas kleiner und dünner, wie die Zeichen der Menüleiste unten (Stefan, 31.12.2026, 00:46).
                Image(systemName: RowLabel.line(symbol: symbol, image: image))
                    .font(.mark(18, .regular))
                    .foregroundStyle(tint)
                    .frame(width: 27, height: 27)
            }
            VStack(alignment: .leading, spacing: 1) {
            Text(title)
                .font(Typo.row)
                .foregroundStyle(tint)
                .multilineTextAlignment(.leading)
                // Lange Wörter („Push-Benachrichtigungen") schrumpfen leicht, statt ein einzelnes „n" in die nächste Zeile zu schieben.
                .lineLimit(2)
                .minimumScaleFactor(0.92)
            // Der Wert steht unter dem Namen: daneben wurde er vor dem Pfeil zu „…" (Stefan, 16.12.2026).
            if let value {
                Text(value).font(Typo.rowSmall).foregroundStyle(Palette.soft).multilineTextAlignment(.leading)
            }
            }
            .layoutPriority(1)
            Spacer(minLength: 8)
            if badge > 0 {
                Text("\(badge)")
                    .font(.pt(15, .semibold)).monospacedDigit()
                    .foregroundStyle(Palette.startGlyph)
                    .padding(.horizontal, 8).frame(minWidth: 26, minHeight: 26)
                    .background(Palette.calm, in: Capsule())
            }
            if showsChevron {
                RowArrow()
            }
        }
        .padding(.vertical, 12)
        .contentShape(Rectangle())
    }
}

/// Leerer Ort: ein Zeichen, ein Satz, höchstens eine Erklärung.
struct EmptyState: View {
    /// Jede leere Stelle zeigt ihr Zeichen aus dem Satz.
    static let images: [String: String] = [
        "calendar": "i3d-kalender", "calendar.badge.clock": "i3d-kalender", "checklist": "i3d-aufgaben", "bubble.left.and.bubble.right": "i3d-chat", "bubble.left": "i3d-chat", "tray": "i3d-glocke", "wrench.and.screwdriver": "i3d-wischmop", "building.2": "i3d-objekte",
        "checkmark.circle": "i3d-freigabe", "checkmark.shield": "i3d-kontrolle", "person.2": "i3d-team", "clock": "i3d-uhr", "key": "i3d-schluessel",
    ]
    /// Nur Gebäude stehen als 3D-Form. Alles andere liegt eingebettet im Grund wie bei „Dokumente" (Stefan, 30.12.2026, 03:23:
    /// „hier kein 3D-Icon, sondern eingebettet wie die anderen").
    static let forms: [String: [DotForm]] = [
        "building.2": [.tower, .home, .shop, .school],
    ]
    let symbol: String
    let title: String
    var text: String? = nil
    /// Sätze, mit denen Nello die leere Seite füllt: eine schmale Kapsel direkt unter dem Satz, alles ein Block in der Mitte
    /// (Stefan, 31.12.2026, 16:43: „überall bei diesen leeren Seiten besser einbauen, cleaner").
    var say: [String] = []

    var body: some View {
        // Titel und Satz stehen als EIN Block dicht beieinander, der Satz ruhig (Stefan, 26.12.2026, 11:59, wie die Texte auf „Heute").
        VStack(spacing: 3) {
            if let form = EmptyState.forms[symbol] {
                DotHouse(size: 100, forms: form).padding(.bottom, 16)
            } else if let image = EmptyState.images[symbol] ?? RowLabel.image3D[symbol] {
                SunkIcon(name: image.replacingOccurrences(of: "i3d-", with: ""), size: 124).padding(.bottom, 20)
            } else {
                SunkIcon(name: "sf:" + symbol, size: 96).padding(.bottom, 20)
            }
            Text(title)
                .font(Typo.section)
                .foregroundStyle(Palette.ink)
                .multilineTextAlignment(.center)
            if let text {
                Text(text)
                    .font(Typo.body)
                    .foregroundStyle(Palette.soft)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if !say.isEmpty { NelloHint(say: say).padding(.top, 22).padding(.horizontal, -14) }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 48)
        .padding(.horizontal, 24)
        .midScreen()
    }
}

/// Leere Zustände stehen senkrecht mittig im sichtbaren Bereich, überall gleich (Stefan, 30.12.2026, 21:15:
/// „immer vertikal mittig, wenn nichts bisher dort ist. Das jetzt ist zu hoch").
struct MidScreen: ViewModifier {
    private struct Spot: Equatable { var top: CGFloat; var room: CGFloat }
    @State private var own: CGFloat = 0
    @State private var spot = Spot(top: 0, room: 0)

    func body(content: Content) -> some View {
        content
            .onGeometryChange(for: CGFloat.self) { $0.size.height.rounded() } action: { own = $0 }
            .padding(.top, lift)
            .onGeometryChange(for: Spot.self) { g in
                // Im Rollbereich zählt dessen sichtbare Höhe, sonst der Bildschirm.
                if let b = g.bounds(of: .scrollView) { return Spot(top: (-b.minY).rounded(), room: b.height.rounded()) }
                return Spot(top: g.frame(in: .global).minY.rounded(), room: UIScreen.main.bounds.height)
            } action: { spot = $0 }
    }

    private var lift: CGFloat {
        guard own > 0, spot.room > 0 else { return 0 }
        return max(0, spot.room / 2 - own / 2 - spot.top)
    }
}

extension View {
    func midScreen() -> some View { modifier(MidScreen()) }
}

/// Überschrift eines Abschnitts.
struct SectionTitle: View {
    let text: String

    var body: some View {
        Text(text)
            .sectionHead()
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Die Zahl neben einer Überschrift, überall gleich: kleiner als die Schrift, in einer leisen Pille, genau mittig
/// (Stefan, 26.12.2026, 22:45: „Zahl besser daneben skalieren, überall gleich gut").
struct CountPill: View {
    let count: Int
    init(_ count: Int) { self.count = count }
    var body: some View {
        Text("\(count)").font(.pt(14, .semibold)).monospacedDigit().foregroundStyle(Palette.startGlyph).contentTransition(.numericText(value: Double(count)))
            .padding(.horizontal, 7).frame(minWidth: 24, minHeight: 24)
            .background(Palette.calm, in: Capsule())
    }
}

private struct OnTileKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    /// Der Inhalt liegt auf einer grauen Kachel (FormCard): Felder und Kapseln darauf sind dann weiß.
    var onTile: Bool { get { self[OnTileKey.self] } set { self[OnTileKey.self] = newValue } }
}

/// Fläche für Felder und Kapseln: auf dem Grund grau, auf einer grauen Kachel weiß. So steht nie Grau auf Grau
/// (Stefan, 31.12.2026, 22:50: „sieht Kacke aus, allgemein solche Eingabefelder besser machen, moderner").
struct SoftFill: ShapeStyle {
    func resolve(in environment: EnvironmentValues) -> Color { environment.onTile ? Palette.lift : Palette.fill }
}

/// Eingabefeld: Fläche statt Rahmen. Beim Schreiben hebt es sich hell mit einem weichen Schatten ab, nie mit einem blauen Rahmen.
/// Ein Tipp irgendwo ins Feld setzt die Schreibmarke.
struct FieldBackground: ViewModifier {
    @FocusState private var writing: Bool
    func body(content: Content) -> some View {
        content
            .font(.pt(17, .medium)).foregroundStyle(Palette.ink).tint(Palette.calm)
            .focused($writing)
            .padding(.horizontal, 18).padding(.vertical, 17)
            .fieldGround(writing, radius: 20)
            .onTapGesture { writing = true }
    }
}

extension View {
    /// Fläche eines Feldes, ruhig oder beim Schreiben angehoben.
    func fieldGround(_ writing: Bool, radius: CGFloat) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        return background {
            shape.fill(SoftFill()).overlay { shape.fill(Palette.lift).opacity(writing ? 1 : 0) }
                .shadow(color: .black.opacity(writing ? 0.11 : 0), radius: 14, y: 5)
        }
        .contentShape(shape).animation(.easeOut(duration: 0.18), value: writing)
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
            if let message, !message.isEmpty {
                Text(message)
                    .font(.pt(15, .semibold))
                    .foregroundStyle(Palette.paper)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 18)
                    .padding(.vertical, 12)
                    .background(Palette.calm, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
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
                    Text(state.company?.company?.name ?? "Stundello")
                        .font(.pt(16, .heavy))
                        .foregroundStyle(Palette.ink)
                        .lineLimit(1)
                    Text(activeSite.isEmpty ? T("Alle Projekte") : activeSite)
                        .font(.pt(14, .semibold))
                        .foregroundStyle(Palette.soft)
                        .lineLimit(1)
                }
                Image(systemName: "chevron.up.chevron.down")
                    .font(.mark(12, .bold))
                    .foregroundStyle(Palette.soft)
            }
            .fixedSize()
        }
        .menuOrder(.fixed)
        .accessibilityLabel(T("Projekt wählen"))
    }
}


/// Leiste unten schmal oder normal. Eigener kleiner Speicher (26.12.2026): Lag das im AppState, zeichnete jeder
/// Richtungswechsel beim Scrollen die ganze App neu, und das Scrollen hakte. Jetzt hört nur die Leiste zu.
final class BarState: ObservableObject {
    static let shared = BarState()
    @Published var compact = false
}

/// So viel Platz braucht das Ende einer Seite über der Leiste unten. In Blättern und ohne Leiste 0.
private struct BarRoomKey: EnvironmentKey { static let defaultValue: CGFloat = 0 }
extension EnvironmentValues {
    var barRoom: CGFloat { get { self[BarRoomKey.self] } set { self[BarRoomKey.self] = newValue } }
}

/// Inhalt läuft oben unter Statusleiste/Kopf und unten unter die Leiste durch;
/// die Ränder blenden weich aus (Liquid Glass ab iOS 26).
struct SoftScrollEdges: ViewModifier {
    /// Ganz oben liegt NIE etwas über der Überschrift, erst beim Scrollen.
    @State private var scrolled = false
    @State private var page = UUID()
    @Environment(\.pageShown) private var shown
    @Environment(\.barRoom) private var room
    /// Letzter Stand der Liste, um die Richtung zu erkennen (für die Leiste unten). Nur ein Merker, zeichnet nichts neu.
    private final class Mark { var y: CGFloat = 0 }
    @State private var last = Mark()

    func body(content: Content) -> some View {
        edges(content)
            .environment(\.barRoom, 0)
            // Jede Seite lässt sich so weit hochschieben, dass das Letzte frei über Suche und Leiste steht. Der Abstand der
            // Leiste selbst kommt in den Seiten der TabView nicht an, darum hier (Stefan, 26.12.2026, 10:10).
            .safeAreaPadding(.bottom, room)
            .onScrollGeometryChange(for: CGFloat.self) { g in
                (g.contentOffset.y + g.contentInsets.top).rounded()
            } action: { _, y in
                let delta = y - last.y
                guard abs(delta) >= 8 || y < 12 else { return }
                last.y = y
                let compact = y >= 12 && delta > 0
                if compact != BarState.shared.compact { BarState.shared.compact = compact }
            }
            .onScrollGeometryChange(for: Bool.self) { g in
                g.contentOffset.y + g.contentInsets.top > 4
            } action: { _, now in scrolled = now; HeadState.shared.set(page, now) }
            .onAppear { if shown { HeadState.shared.set(page, scrolled, front: true) } }
            // Reiter gewechselt (Liste, Kalender): die jetzt sichtbare Seite gibt den Ton an.
            .onChange(of: shown) { _, now in if now { HeadState.shared.set(page, scrolled, front: true) } }
            .onDisappear { HeadState.shared.leave(page) }
            .overlay(alignment: .top) { GlassTopEdge(on: scrolled) }
    }

    @ViewBuilder
    private func edges(_ content: Content) -> some View {
        if #available(iOS 26.0, *) {
            content
                // Unten zeichnet die Leiste ihr Auslaufen selbst (FlatTabBar). Der Systemrand legte dort eine
                // eigene Fläche mit runden Ecken dahinter, das wirkte wie ein Behälter (Stefan, 25.12.2026).
                .scrollEdgeEffectHidden(true, for: .bottom)
                .scrollEdgeEffectHidden(true, for: .top)
                .toolbarBackground(.hidden, for: .navigationBar)
        } else {
            content
        }
    }
}


/// Meldet, ob die Seite wirklich in einen Stapel geschoben wurde. `isPresented` allein genügt nicht: es gilt auch für
/// die erste Seite eines Blatts, und dort gibt es kein Zurück.
private struct PushProbe: UIViewControllerRepresentable {
    let found: (Bool) -> Void
    func makeUIViewController(context: Context) -> Probe { Probe(found: found) }
    func updateUIViewController(_ probe: Probe, context: Context) { probe.found = found }

    final class Probe: UIViewController {
        var found: (Bool) -> Void
        init(found: @escaping (Bool) -> Void) { self.found = found; super.init(nibName: nil, bundle: nil) }
        @available(*, unavailable) required init?(coder: NSCoder) { fatalError("init(coder:)") }
        override func loadView() { let v = UIView(); v.isUserInteractionEnabled = false; v.backgroundColor = .clear; view = v }
        override func viewWillAppear(_ animated: Bool) { super.viewWillAppear(animated); look() }
        override func viewDidAppear(_ animated: Bool) { super.viewDidAppear(animated); look() }
        private func look() {
            guard let nav = navigationController else { return }
            var page: UIViewController = self
            while let up = page.parent, up !== nav { page = up }
            guard let i = nav.viewControllers.firstIndex(of: page) else { return }
            if i > 0 {
                // Ohne den Pfeil des Systems schaltet iOS auch das Wischen vom Rand ab. Hier bleibt es an.
                PopSwipe.shared.nav = nav
                nav.interactivePopGestureRecognizer?.delegate = PopSwipe.shared
                nav.interactivePopGestureRecognizer?.isEnabled = true
            }
            found(i > 0)
        }
    }
    private final class PopSwipe: NSObject, UIGestureRecognizerDelegate {
        static let shared = PopSwipe()
        weak var nav: UINavigationController?
        func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool {
            guard let nav = (g.view?.next as? UINavigationController) ?? nav else { return false }
            return nav.viewControllers.count > 1 && nav.transitionCoordinator == nil
        }
    }
}

/// Seitentitel im Kopf, immer an derselben Stelle (Stefan, 15.12.2026): auf den
/// Hauptseiten links oben, auf Unterseiten rechts neben dem Pfeil. Nie darunter.
/// Zurück-Pfeil ohne festen Kreis (Stefan, 26.12.2026, 08:42: „nie einfärben, erst beim Scrollen"): wie alle Kopf-Tasten.
/// Leerer Titel: nur der Pfeil, der Titel der Leiste bleibt, wie die Seite ihn setzt.
/// Hält Titel, Pfeil und Tasten der Kopfleiste an EINER Stelle. Das System setzt sie auf manchen Seiten mit anderem Rand, dann sprang der
/// Kopf um 16 Punkte zur Seite und 4 nach oben (Stefan, 26.12.2026, 23:06: „ab und zu bewegt sich das hier oben"). Nur kleine Abweichungen
/// werden ausgeglichen; in Blättern und beim Blättern zwischen Seiten bleibt alles, wie das System es setzt.
struct HeadPin: ViewModifier {
    let leading: Bool
    @State private var fix = CGSize.zero
    func body(content: Content) -> some View {
        content.offset(fix).onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { r in
            guard let w = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first, w.bounds.width < 500 else { return }
            let dx = leading ? 20 - r.minX : (w.bounds.width - 48) - r.midX, dy = w.safeAreaInsets.top + 22 - r.midY
            let next = abs(dx) <= 22 && abs(dy) <= 9 && (leading || r.width <= 60) ? CGSize(width: dx.rounded(), height: dy.rounded()) : .zero
            if next != fix { var t = Transaction(); t.disablesAnimations = true; withTransaction(t) { fix = next } }
        }
    }
}

struct PageTitleModifier: ViewModifier {
    let title: String
    /// Kleiner Titel, der beim Scrollen rechts neben dem Pfeil erscheint.
    var fold: AnyView? = nil
    @State private var pushed = false
    @Environment(\.dismiss) private var dismiss
    @ViewBuilder func body(content: Content) -> some View {
        let page = content
            .navigationBarTitleDisplayMode(.inline)
            // Der Pfeil des Systems geht erst weg, wenn feststeht, dass der eigene da ist.
            .navigationBarBackButtonHidden(pushed)
            .background { PushProbe { now in if now != pushed { pushed = now } }.frame(width: 0, height: 0).accessibilityHidden(true) }
            .toolbar {
                if pushed || !title.isEmpty || fold != nil {
                    if #available(iOS 26.0, *) {
                        ToolbarItem(placement: .topBarLeading) { head }.sharedBackgroundVisibility(.hidden)
                    } else {
                        ToolbarItem(placement: .topBarLeading) { head }
                    }
                }
            }
        if title.isEmpty { page } else { page.navigationTitle("") }
    }
    private var head: some View {
        HStack(spacing: 2) {
            if pushed {
                Button { Haptics.tap(); dismiss() } label: { HeadIcon("chevron.left") }
                    .buttonStyle(.plain).accessibilityLabel(T("Zurück"))
            }
            if !title.isEmpty { PageTitleText(text: title, small: pushed).headHalo() }
            if let fold { fold }
        }
        .offset(x: pushed ? -10 : 0)
        .modifier(HeadPin(leading: true))
    }
}

/// Der große Titel wandert beim Scrollen klein nach oben links in den Kopf und beim Zurückscrollen wieder heraus
/// (Stefan, 26.12.2026, 09:58). `after` ist die Strecke, nach der der große Titel unter dem Kopf verschwunden ist.
struct FoldingHead: ViewModifier {
    let title: String
    let sub: String?
    let after: CGFloat
    var width: CGFloat = 260
    @State private var up = false
    @Environment(\.accessibilityReduceMotion) private var calm

    func body(content: Content) -> some View {
        content
            .onScrollGeometryChange(for: Bool.self) { g in
                g.contentOffset.y + g.contentInsets.top > after
            } action: { _, now in
                withAnimation(calm ? .easeOut(duration: 0.15) : .spring(response: 0.42, dampingFraction: 0.86)) { up = now }
            }
            // Fester Grund hinter dem kleinen Titel: sonst liefen Zeilen durch die Schrift (Stefan, 26.12.2026, 20:35, Bild „Zum Objekt").
            .overlay(alignment: .top) {
                GeometryReader { g in
                    LinearGradient(stops: [.init(color: Palette.paper, location: 0), .init(color: Palette.paper, location: 0.78), .init(color: Palette.paper.opacity(0), location: 1)], startPoint: .top, endPoint: .bottom)
                        .frame(height: g.safeAreaInsets.top + 26).ignoresSafeArea(edges: .top)
                }
                .opacity(up ? 1 : 0).allowsHitTesting(false)
            }
            // Pfeil und kleiner Titel sind EIN Element: als zwei stand der Titel links vom Pfeil, und der Pfeil hing in der Mitte
            // (Stefan, 26.12.2026, 10:58: „wieso ist der Pfeil schon wieder so rechts").
            .modifier(PageTitleModifier(title: "", fold: AnyView(small)))
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.pt(17, .heavy)).tracking(-0.3).foregroundStyle(Palette.ink)
            if let sub, !sub.isEmpty { Text(sub).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
        }
        .lineLimit(1).truncationMode(.tail)
        .headHalo()
        .frame(width: width, alignment: .leading)
        .scaleEffect(up || calm ? 1 : 1.18, anchor: .bottomLeading)
        .offset(y: up || calm ? 0 : 18)
        .blur(radius: up || calm ? 0 : 4)
        .opacity(up ? 1 : 0)
        .allowsHitTesting(false)
        .accessibilityHidden(!up)
    }
}

extension View {
    func foldingHead(_ title: String, sub: String? = nil, after: CGFloat, width: CGFloat = 260) -> some View { modifier(FoldingHead(title: title, sub: sub, after: after, width: width)) }
}

/// Fester Untergrund hinter dem Titel in Sheets: der Inhalt läuft beim Scrollen nicht mehr durch die Überschrift.
struct TitleBacking: ViewModifier {
    func body(content: Content) -> some View {
        content.overlay(alignment: .top) {
            GeometryReader { geo in
                LinearGradient(stops: [
                    .init(color: Palette.paper, location: 0),
                    .init(color: Palette.paper, location: 0.82),
                    .init(color: Palette.paper.opacity(0), location: 1),
                ], startPoint: .top, endPoint: .bottom)
                .frame(height: geo.safeAreaInsets.top + 12)
                .ignoresSafeArea(edges: .top)
            }
            .allowsHitTesting(false)
        }
    }
}

extension View {
    func titleBacking() -> some View { modifier(TitleBacking()) }
}

struct PageTitleText: View {
    let text: String
    var small = false
    var body: some View {
        Text(text)
            // Auf Unterseiten (neben dem Zurück-Pfeil) immer dieselbe Größe, egal wie lang der Titel ist: vorher stand „Kontrollen" mit
            // 27 und „Zeiten freigeben" mit 22 da (Stefan, 31.12.2026, 03:51: „verheerender Fehler, muss immer gleich groß sein").
            // Maß ist „Zeiten freigeben". Die Reiter-Seiten ganz oben behalten ihren großen Titel.
            .font(.pt(small ? 22 : (text.count <= 15 ? 27 : 22), .heavy))
            .tracking(-0.8)
            .foregroundStyle(Palette.ink)
            .lineLimit(1)
            .fixedSize()
            .accessibilityAddTraits(.isHeader)
    }
}

/// Welcher Tarif gerade läuft, in seiner Farbe (PlanGround): Free grau, Plus in unserem Blau, Ultra lebendig wie auf der Website
/// (Stefan, 31.12.2026, 10:56). Auf einer Karte in derselben Farbe steht es auf durchsichtigem Weiß.
struct TarifTag: View {
    let tarif: String?
    var onCard = false
    static func word(_ tarif: String?) -> String { tarif == "ultra" ? "Ultra" : tarif == "team" ? "Plus" : "Free" }
    var body: some View {
        let paid = PlanGround.paid(tarif)
        Text(Self.word(tarif)).font(.pt(14, .semibold)).tracking(-0.1).lineLimit(1).fixedSize()
            .foregroundStyle(paid ? Color.white : Palette.soft)
            .padding(.horizontal, 12).frame(height: 28)
            .background { if paid, onCard { Capsule().fill(.white.opacity(0.22)) } else if paid { PlanGround(tarif: tarif).clipShape(Capsule()) } else { Capsule().fill(onCard ? Palette.surface.opacity(0.8) : Palette.ink.opacity(0.06)) } }
            .accessibilityLabel(T("Tarif") + " " + Self.word(tarif))
    }
}

/// Eine ruhige Marke daneben, etwa die Rolle.
struct SoftTag: View {
    let text: String
    var body: some View {
        Text(text).font(.pt(14, .semibold)).tracking(-0.1).foregroundStyle(Palette.ink).lineLimit(1).fixedSize().padding(.horizontal, 12).frame(height: 28).background(Palette.wellKey, in: Capsule())
    }
}

/// Schreibt einen Satz Wort für Wort: jedes Wort taucht wie hinter Glas auf,
/// erst unscharf und groß, dann klar (Stefan, 15.12.2026). Bei „Bewegung reduzieren" sofort da.
struct GlassWords: View {
    let text: String
    var color: Color = Palette.ink
    /// Wörter davor im selben Satz, damit es durchläuft.
    var offset = 0
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var on = false
    var body: some View {
        let words = text.split(separator: " ").map(String.init)
        HStack(spacing: 0) {
            ForEach(Array(words.enumerated()), id: \.offset) { i, w in
                Text(i == words.count - 1 ? w : w + " ")
                    .foregroundStyle(color)
                    .blur(radius: on || calm ? 0 : 14)
                    .opacity(on || calm ? 1 : 0)
                    .scaleEffect(on || calm ? 1 : 1.28, anchor: .bottomLeading)
                    .offset(y: on || calm ? 0 : 12)
                    .animation(.spring(response: 0.62, dampingFraction: 0.8).delay(Double(i + offset) * 0.11), value: on)
            }
        }
        .onAppear { on = true }
        .accessibilityElement(children: .ignore).accessibilityLabel(text)
    }
}

extension View {
    func pageTitle(_ title: String) -> some View { modifier(PageTitleModifier(title: title)) }
    /// Unterseite mit eigenem oder ohne Titel: derselbe Zurück-Pfeil.
    func headBack() -> some View { modifier(PageTitleModifier(title: "")) }
}


extension View {
    /// Weicher Schein in der Farbe der Seite, nur direkt um die Schrift: so bleibt ein Titel über durchlaufendem Inhalt lesbar,
    /// ohne dass eine Fläche den Inhalt verdeckt. Ohne Scrollen ist er unsichtbar.
    func headHalo() -> some View {
        shadow(color: Palette.paper.opacity(0.95), radius: 5).shadow(color: Palette.paper.opacity(0.8), radius: 12)
    }
}

/// Oberer Rand als Glas (Stefan, 15.12.2026): leichte Unschärfe, kein
/// `Material` (das färbt immer mit), sonst wirkt der Inhalt halb verblasst.
/// Endet genau an der Unterkante des Kopfes. Pop-ups (kleiner Kopf): nichts.
struct GlassTopEdge: View {
    var on = true

    var body: some View {
        GeometryReader { geo in
            let top = geo.safeAreaInsets.top
            VStack(spacing: 0) {
                if top > 40 {
                    ZStack {
                        ClearBlur(on: on)
                        // Nur ein Hauch vom Grund (Stefan, 26.12.2026, 10:15: „zu hart, man soll bis zur Infoleiste den Inhalt
                        // dahinter noch erkennen, immer"). Lesbar bleibt der Titel durch die Unschärfe und den hellen Schein an der
                        // Schrift selbst (`headHalo`), nicht durch eine Farbfläche über dem Inhalt.
                        LinearGradient(stops: [
                            .init(color: Palette.paper.opacity(0.66), location: 0),
                            .init(color: Palette.paper.opacity(0.72), location: 0.42),
                            .init(color: Palette.paper.opacity(0.64), location: 0.7),
                            .init(color: Palette.paper.opacity(0.22), location: 0.88),
                            .init(color: Palette.paper.opacity(0), location: 1),
                        ], startPoint: .top, endPoint: .bottom)
                        .opacity(on ? 1 : 0)
                        .animation(.easeOut(duration: 0.2), value: on)
                    }
                    .frame(height: top)
                }
                Spacer(minLength: 0)
            }
            .ignoresSafeArea(edges: .top)
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Grund hinter festen Reitern oben (Plan, Team): derselbe Glasverlauf wie die Leiste unten, nur gespiegelt. Der Inhalt läuft
/// unscharf durch und verschwindet nach oben weich, statt an einer harten Fläche abzuschneiden (Stefan, 26.12.2026, 08:11).
/// Ganz oben ist er unsichtbar, dann bleibt der Grund der Seite sauber.
struct HeadTabsGlass: View {
    @ObservedObject private var head = HeadState.shared
    var body: some View {
        ZStack {
            // Leichter seit 10:15 (Stefan: „den Inhalt dahinter noch erkennen, immer"): die Unschärfe trennt, die Farbe kaum.
            Rectangle().fill(.thinMaterial)
            Palette.paper.opacity(0.36)
        }
        .mask {
            LinearGradient(stops: [.init(color: .black, location: 0),
                                   .init(color: .black, location: 0.62),
                                   .init(color: .black.opacity(0.8), location: 0.76),
                                   .init(color: .black.opacity(0.3), location: 0.89),
                                   .init(color: .black.opacity(0), location: 1)],
                           startPoint: .top, endPoint: .bottom)
        }
        .padding(.bottom, -34)
        .ignoresSafeArea(edges: [.top, .horizontal])
        .opacity(head.scrolled ? 1 : 0)
        .animation(.easeOut(duration: 0.25), value: head.scrolled)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Farblose Unschärfe, unten weich auslaufend. Die Maske sitzt an der Glas-Ansicht selbst,
/// weil Maske oder Deckkraft an einer Ansicht darüber die Unschärfe abschaltet.
private struct ClearBlur: UIViewRepresentable {
    let on: Bool
    func makeUIView(context: Context) -> ClearBlurView { ClearBlurView() }
    func updateUIView(_ view: ClearBlurView, context: Context) {
        view.isHidden = !on
        view.setNeedsLayout()
    }
}

private final class ClearBlurView: UIVisualEffectView {
    private final class Fade: UIView {
        override class var layerClass: AnyClass { CAGradientLayer.self }
    }
    private let fade = Fade()
    private static let radius: CGFloat = 5

    init() {
        super.init(effect: UIBlurEffect(style: .regular))
        isUserInteractionEnabled = false
        if let g = fade.layer as? CAGradientLayer {
            // Langer, weicher Auslauf: unten ist keine Kante zu sehen.
            g.colors = [1, 1, 0.72, 0.3, 0.08, 0].map { UIColor.black.withAlphaComponent($0).cgColor }
            g.locations = [0, 0.3, 0.52, 0.74, 0.9, 1]
        }
        mask = fade
        registerForTraitChanges([UITraitUserInterfaceStyle.self]) { (view: ClearBlurView, _: UITraitCollection) in
            DispatchQueue.main.async { view.clearTint() }
        }
    }

    required init?(coder: NSCoder) { nil }

    override func layoutSubviews() {
        super.layoutSubviews()
        // In Pop-ups meldet das System oben mehr Rand, als der Kopf hoch ist: nie unter die echte Leiste.
        var box = bounds
        if let bar = headBar, bar.window != nil { box.size.height = min(box.height, max(0, bar.convert(bar.bounds, to: self).maxY)) }
        fade.frame = box
        clearTint()
    }

    private var headBar: UINavigationBar? {
        var r: UIResponder? = self
        while let n = r?.next {
            if let vc = n as? UIViewController, let nav = vc.navigationController, !nav.isNavigationBarHidden { return nav.navigationBar }
            r = n
        }
        return nil
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        clearTint()
    }

    /// Das System legt Tönung und Farbfilter über die Unschärfe. Beides weg, der Weichzeichner bleibt.
    private func clearTint() {
        for (i, sub) in subviews.enumerated() where sub !== contentView {
            if i == 0 {
                let blur = (sub.layer.filters ?? []).filter { "\($0)".lowercased().contains("blur") }
                guard !blur.isEmpty else { continue }
                // Nur leicht glasig: man erkennt noch, was darunter durchläuft.
                sub.layer.filters = blur.map { f in
                    guard f is NSCopying, let own = (f as AnyObject).copy() as? NSObject else { return f }
                    own.setValue(Self.radius, forKey: "inputRadius")
                    return own
                }
            } else {
                sub.isHidden = true
            }
        }
    }
}

// MARK: - Fenster von unten

/// Griff (Stefan, 26.12.2026, 08:46): schmaler, ganz runder Strich in einer ruhigen Farbe. Kein Glas, kein Rand.
struct SheetGrip: View {
    var body: some View {
        Capsule(style: .circular).fill(Palette.ink.opacity(0.18))
            .frame(width: 40, height: 5)
            .padding(.top, 12)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

/// Dieselbe Meldung auch über einem offenen Fenster. Die der Hauptseite liegt darunter und wäre nicht zu sehen.
private struct SheetNotice: ViewModifier {
    @EnvironmentObject private var state: AppState
    func body(content: Content) -> some View { content.notice($state.notice) }
}

extension View {
    /// Ein Aussehen für jedes Fenster von unten: Glas-Griff und runde Ecken.
    func schiftaSheet(veil: Double = 0.84) -> some View {
        // Der Griff hat seinen eigenen Streifen: genug Luft darunter, nichts scrollt durch ihn hindurch.
        // Der Inhalt selbst läuft nach oben weich aus. Früher lag dort ein heller Streifen, dessen Kante man in jedem Fenster sah
        // (Stefan, 26.12.2026, 13:14: „siehst du oben diese Kante, mach die raus").
        mask {
            VStack(spacing: 0) {
                LinearGradient(colors: [.black.opacity(0), .black], startPoint: .top, endPoint: .bottom).frame(height: 12)
                Color.black
            }
            .ignoresSafeArea()
        }
            .padding(.top, Metrics.gripSpace)
            .overlay(alignment: .top) { SheetGrip() }
            .modifier(SheetNotice())
            .environment(\.glassSheet, true)
            .presentationBackground { WhiteGlass(shape: RoundedRectangle(cornerRadius: Metrics.sheetRadius, style: .continuous), veil: veil).ignoresSafeArea() }
            .presentationDragIndicator(.hidden)
            .presentationCornerRadius(Metrics.sheetRadius)
            .environment(\.barRoom, 0)
    }
}

// MARK: - Wischen blättert

/// Waagerecht wischen blättert um einen Schritt (Stefan, 26.12.2026, 08:52: Monat wechseln). Senkrecht scrollt die Seite
/// weiter, und das Wischen vom linken Rand bleibt für „Zurück" frei.
struct SwipeStep: ViewModifier {
    let step: (Int) -> Void
    func body(content: Content) -> some View {
        content.simultaneousGesture(DragGesture(minimumDistance: 24, coordinateSpace: .global).onEnded { v in
            let dx = v.translation.width, dy = v.translation.height
            guard v.startLocation.x > 28, abs(dx) > 50, abs(dx) > abs(dy) * 1.6 else { return }
            Haptics.select()
            step(dx < 0 ? 1 : -1)
        })
    }
}

extension View {
    func swipeStep(_ step: @escaping (Int) -> Void) -> some View { modifier(SwipeStep(step: step)) }
}


// MARK: - Menü eines Textes

/// Langes Drücken auf einen Text öffnet das Menü des Systems mit Zeichen: Kopieren, Teilen, Text auswählen, bei eigenen Nachrichten
/// Bearbeiten (Stefan, 31.12.2026, 01:06: „Pop-ups überall nativ machen, die sind noch zu alt"). Ersetzt die schmale Leiste
/// „Kopieren | Teilen" der reinen Textauswahl.
struct TextMenu: ViewModifier {
    let text: String
    var edit: (() -> Void)? = nil
    @State private var picking = false

    /// Eine leere Angabe („Nicht ausgefüllt") hat nichts zu kopieren: dann öffnet sich auch kein Menü.
    private var empty: Bool { text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    func body(content: Content) -> some View {
        content
            // Der angehobene Text liegt auf einer weich gerundeten Fläche, wie jede Karte der App.
            .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 14, style: .continuous))
            .contextMenu {
                if !empty {
                    Button { UIPasteboard.general.string = text; Haptics.notify(.success) } label: { Label(T("Kopieren"), systemImage: "doc.on.doc") }
                    ShareLink(item: text) { Label(T("Senden an"), systemImage: "arrowshape.turn.up.right") }
                    Button { picking = true } label: { Label(T("Text auswählen"), systemImage: "text.cursor") }
                    if let edit { Button(action: edit) { Label(T("Bearbeiten"), systemImage: "pencil") } }
                }
            }
            .sheet(isPresented: $picking) { TextPickSheet(text: text) }
    }
}

/// Text mit den Griffen des Systems: ein Wort, ein Satz oder alles lässt sich markieren. Ein SwiftUI-`Text` mit `textSelection`
/// kopiert auf dem iPhone immer nur den ganzen Text und zeigt wieder die alte schmale Leiste; darum hier das Textfeld des Systems.
struct SelectableText: UIViewRepresentable {
    let text: String
    static let inset = UIEdgeInsets(top: 6, left: 24, bottom: 28, right: 24)

    /// Dieselbe Schrift wie der Fließtext der App (17), sie folgt der Textgröße des Geräts.
    @MainActor static var look: [NSAttributedString.Key: Any] {
        let line = NSMutableParagraphStyle()
        line.lineSpacing = 3
        let size = min(UIFontMetrics.default.scaledValue(for: 17), 27)
        return [.font: UIFont.systemFont(ofSize: size, weight: Font.titleWeight(.medium)), .foregroundColor: UIColor(Palette.ink), .paragraphStyle: line]
    }

    func makeUIView(context: Context) -> UITextView {
        let v = UITextView()
        v.isEditable = false
        v.isSelectable = true
        v.alwaysBounceVertical = false
        v.showsVerticalScrollIndicator = false
        v.backgroundColor = .clear
        v.tintColor = UIColor(Palette.calm)
        v.textContainerInset = SelectableText.inset
        v.textContainer.lineFragmentPadding = 0
        v.attributedText = NSAttributedString(string: text, attributes: SelectableText.look)
        return v
    }

    func updateUIView(_ v: UITextView, context: Context) {
        // Nur bei neuem Text setzen, sonst wäre die Markierung nach jedem Neuzeichnen weg.
        if v.text != text { v.attributedText = NSAttributedString(string: text, attributes: SelectableText.look) }
    }
}

/// Ein Text zum Markieren, ruhig im Blatt („Text auswählen" im Menü). So hoch wie der Text, lange Texte scrollen.
struct TextPickSheet: View {
    let text: String
    @State private var width: CGFloat = 0

    private var height: CGFloat {
        let side = SelectableText.inset.left + SelectableText.inset.right
        guard width > side else { return 220 }
        let box = (text as NSString).boundingRect(with: CGSize(width: width - side, height: .greatestFiniteMagnitude),
                                                  options: [.usesLineFragmentOrigin, .usesFontLeading], attributes: SelectableText.look, context: nil)
        return ceil(box.height) + SelectableText.inset.top + SelectableText.inset.bottom + Metrics.gripSpace + 12
    }

    var body: some View {
        SelectableText(text: text)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
            .presentationDetents(height > 620 ? [.fraction(0.72), .large] : [.height(max(150, height))]).schiftaSheet()
    }
}

/// Für `.sheet(item:)`: der Text, der gerade markiert werden soll.
struct PickedText: Identifiable { let id = UUID(); let text: String }

extension View {
    func textMenu(_ text: String, edit: (() -> Void)? = nil) -> some View { modifier(TextMenu(text: text, edit: edit)) }
}
