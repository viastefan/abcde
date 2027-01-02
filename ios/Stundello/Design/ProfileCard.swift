import SwiftUI

/// Was die Profilkarte zeigt (`GET api/profile/card`).
struct ProfileCardData: Decodable, Equatable {
    var email: String
    var name: String
    var avatarUrl: String?
    /// "owner" | "admin" | "worker"
    var role: String
    var company: String
    var since: String?
    var monthMinutes: Int
    var shifts: Int
    var working: Bool
    var phone: String?
    /// Vom Marktplatz („Meine Karte"): Satz über sich und Bewertung.
    var about: String?
    var stars: Double?
    /// Gestalteter Avatar: seine Hintergrundfarbe. Dann steht das Gesicht oben frei und liegt nicht unter dem Namen.
    var tone: String?
    /// Auftraggeber dieser Firma (`role` bleibt für ältere Apps „worker“).
    var client: Bool?
    var position: String?
    /// Objekte: beim Auftraggeber die ihm zugeordneten.
    var sites: Int?
    /// Gewählte Farbwelt der Karte (CardLook).
    var cardLook: String?
    /// Der Server hat Arbeitszahlen mitgegeben (eigene Karte oder Blick der Leitung). false: es sind nur Nullen, also nicht zeigen.
    var stats: Bool?
}

/// Profilkarte (Stefan, 17.12.2026): so sieht jedes Profil aus, Mitarbeit wie Leitung: Bild, Name, Rolle, Firma und drei
/// Kennzahlen des Monats, darunter die Tasten. Ohne Foto stehen die Anfangsbuchstaben im Kreis.
struct ProfileCard<Actions: View>: View {
    private struct Envelope: Decodable { var card: ProfileCardData? }

    @EnvironmentObject private var state: AppState
    /// nil: das eigene Profil.
    var email: String? = nil
    /// Solange die Karte lädt.
    var name: String = ""
    var avatarUrl: String? = nil
    /// Ändert sich der Wert, lädt die Karte neu (neues Foto, neuer Name).
    var reload: Int = 0
    @ViewBuilder var actions: (ProfileCardData?) -> Actions

    @State private var card: ProfileCardData?

    @State private var game: GameMe?
    @State private var counted = false
    @State private var failed = false
    private var mine: Bool { email == nil || email?.lowercased() == state.me?.email.lowercased() }

    /// Stunden, Schichten, „im Einsatz" und „dabei seit" einer anderen Person sieht nur, wer die Firma führt und gerade die Ansicht der
    /// Leitung gewählt hat (Stefan, 02.01.2027: was andere im Team arbeiten, geht eine Kraft nichts an). Die eigene Karte bleibt ganz.
    /// Der Server hält dieselbe Regel (`api/profile/card`, `stats`).
    private var numbers: Bool { mine || (state.lens == .admin && card?.stats != false) }

    private var shown: String { card?.name ?? name }
    private var leads: Bool { card.map { $0.role != "worker" } ?? false }

    private var roleLine: String {
        guard let c = card else { return " " }
        let word = roleWord(owner: c.role == "owner", memberRole: c.client == true ? "client" : c.role, position: c.position)
        return [word, c.company].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    private var since: String {
        guard let raw = card?.since else { return "–" }
        let iso = ISO8601DateFormatter()
        iso.formatOptions = raw.contains(".") ? [.withInternetDateTime, .withFractionalSeconds] : (raw.count > 10 ? [.withInternetDateTime] : [.withFullDate])
        guard let d = iso.date(from: raw) else { return "–" }
        let f = DateFormatter()
        f.locale = Locale.current
        // Nur Zahlen (Stefan, 30.12.2026, 20:06).
        f.dateFormat = "MM.yyyy"
        return f.string(from: d)
    }

    /// Hell und ruhig wie die übrigen Seiten (Stefan, 26.12.2026, 22:41: „viel moderner, Bild kleiner"): rundes Bild, Name, Rolle und Firma,
    /// darunter drei einzelne Kästen und die Tasten. Kein Foto mehr über die ganze Fläche, kein dunkler Verlauf.
    var body: some View {
        VStack(spacing: 0) {
            // Dieselbe Farbe wie die Karte: Free grau, Plus blau, Ultra lebendig (Stefan, 31.12.2026, 11:15).
            PlanGround(tarif: state.company?.company?.mine)
                .frame(height: 96).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .padding(.bottom, 58)
                // Kein Ring ums Bild (Regel).
                .overlay(alignment: .bottom) { face }
            HStack(spacing: 6) {
                Text(shown).font(.pt(26, .bold)).tracking(-0.7).foregroundStyle(Palette.ink).lineLimit(2).minimumScaleFactor(0.8)
                if leads {
                    Image(systemName: "checkmark.seal.fill").font(.mark(18, .bold))
                        .symbolRenderingMode(.palette).foregroundStyle(.white, Palette.calm)
                        .accessibilityLabel(T("Leitung"))
                }
            }
            .padding(.top, 14)
            Text(roleLine).font(.pt(16, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85).padding(.top, 2)
            if card?.working == true, numbers {
                HStack(spacing: 8) {
                    LiveDot(size: 8)
                    Text(T("Im Einsatz")).font(.pt(14, .semibold)).foregroundStyle(Palette.ink)
                }
                .padding(.horizontal, 12).frame(height: 30).background(Palette.on.opacity(0.12), in: Capsule()).padding(.top, 10)
            }
            if let about = card?.about, !about.isEmpty {
                Text(about).font(.pt(16, .medium)).foregroundStyle(Palette.ink).lineLimit(3).padding(.top, 12).padding(.horizontal, 8)
            }
            if numbers {
                HStack(spacing: 8) {
                    if card?.client == true {
                        stat(card?.sites.map { "\($0)" } ?? "–", T("Objekte"))
                    } else {
                        stat(card.map { "\($0.monthMinutes / 60) h" } ?? "–", T("Dieser Monat"))
                        if let stars = card?.stars { stat("★ " + stars.formatted(.number.precision(.fractionLength(1))), T("Bewertung")) }
                        else { stat(card.map { "\($0.shifts)" } ?? "–", T("Schichten")) }
                    }
                    stat(since, T("Dabei seit"))
                }
                .padding(.top, 20)
            } else if let stars = card?.stars {
                // Die Bewertung hat die Person selbst auf ihre Karte gestellt: die darf jeder sehen.
                HStack(spacing: 8) { stat("★ " + stars.formatted(.number.precision(.fractionLength(1))), T("Bewertung")) }.padding(.top, 20)
            }
            // Punkte und Erfolge der eigenen Karte: die Zahl zählt hoch, die Erfolge leuchten nacheinander auf (Stefan, 30.12.2026, 20:06).
            if mine, let g = game, g.enabled != false { prizes(g).padding(.top, 8).transition(.opacity) }
            // Ohne Antwort des Servers stehen oben nur Striche: sagen, woran es liegt, und noch einmal versuchen lassen.
            if failed, card == nil {
                Text(T("Das hat nicht geklappt")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).padding(.top, 14)
                Button { Haptics.tap(); Task { await load() } } label: {
                    Text(T("Noch einmal")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 18).frame(height: 40).background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle()).padding(.top, 8)
            }
            HStack(spacing: 8) { actions(card) }.padding(.top, 10)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: 440).frame(maxWidth: .infinity)
        .task(id: "\(email ?? "")|\(reload)") { await load() }
    }

    /// Derselbe Baustein wie überall: Fotos rund, eine Figur frei ohne Kreis und Scheibe, ohne Bild die Figur zur Rolle. Vorher stand
    /// die Figur hier in einem grauen Kreis und ohne Bild nur Buchstaben.
    private var face: some View {
        Avatar(name: shown, size: 116, email: card?.email ?? email ?? state.me?.email, url: card?.avatarUrl ?? avatarUrl, opens: false, live: false)
    }

    private func prizes(_ g: GameMe) -> some View {
        let won = (g.trophies?.items ?? []).filter { $0.unlocked == true }
        let total = g.lifetime ?? g.balance ?? 0
        return HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 1) {
                Text(verbatim: "\(counted ? total : 0)").font(.fixed(26, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
                    .contentTransition(.numericText(value: Double(counted ? total : 0))).monospacedDigit()
                Text(T("Punkte")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
            }
            Spacer(minLength: 0)
            HStack(spacing: 6) {
                ForEach(Array(won.prefix(5).enumerated()), id: \.element.id) { i, t in
                    Image(systemName: t.glyph.flatMap { UIImage(systemName: $0) == nil ? nil : $0 } ?? "trophy.fill").font(.mark(15, .semibold)).foregroundStyle(Palette.ink)
                        .frame(width: 38, height: 38).background(Palette.picked, in: Circle())
                        .scaleEffect(counted ? 1 : 0.4).opacity(counted ? 1 : 0)
                        .animation(.spring(response: 0.5, dampingFraction: 0.62).delay(0.25 + Double(i) * 0.12), value: counted)
                }
            }
            if won.isEmpty { Text(T("Noch keine Erfolge")).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
            else if won.count > 5 { Text(verbatim: "+\(won.count - 5)").font(.pt(14, .semibold)).foregroundStyle(Palette.soft) }
        }
        .padding(.horizontal, 18).padding(.vertical, 14).frame(maxWidth: .infinity)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .onAppear { withAnimation(.easeOut(duration: 1.1)) { counted = true } }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(T("%d Punkte", total) + ", " + (won.count == 1 ? T("1 Erfolg") : T("%d Erfolge", won.count)))
    }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(spacing: 1) {
            Text(value).font(.pt(19, .bold)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
            Text(label).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
        }
        .padding(.horizontal, 8).padding(.vertical, 14)
        .frame(maxWidth: .infinity)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func load() async {
        let query: [String: String] = email.map { ["email": $0] } ?? [:]
        do {
            let r: Envelope = try await state.api.get("api/profile/card", query: query)
            if let c = r.card { withAnimation(.schifta) { card = c; failed = false } }
        } catch is CancellationError {
        } catch { withAnimation(.schifta) { failed = true } }
        if mine, state.lens != .client, let g: GameMe = try? await state.api.get("api/game/me", cacheKey: "game") { withAnimation(.schifta) { game = g } }
    }
}

/// Taste auf der Profilkarte: mit Wort die Haupttaste, ohne eine ruhige runde. Das Zeichen sitzt genau mittig neben dem Text.
struct ProfileCardKey: View {
    var symbol: String
    var title: String? = nil
    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: symbol).font(.mark(16, .semibold))
            if let title { Text(title).font(.pt(16, .semibold)).lineLimit(1).minimumScaleFactor(0.8) }
        }
        .foregroundStyle(title == nil ? Palette.ink : Palette.keyGlyph)
        // Text und Zeichen haben links und rechts immer Luft zum Rand der Taste (Stefan, 19.12.2026).
        .padding(.horizontal, title == nil ? 0 : 14)
        .frame(maxWidth: title == nil ? nil : .infinity, minHeight: 46)
        .frame(minWidth: 46)
        .background(title == nil ? Palette.fill : Palette.action, in: Capsule())
        .contentShape(Capsule())
    }
}

/// Höhe des Blatts beim Tipp auf ein Gesicht: so hoch wie der Inhalt, im Chat ganz.
@MainActor final class FaceSheetFit {
    weak var sheet: UISheetPresentationController?
    private var height: CGFloat = 540
    private var full = false

    var detent: UISheetPresentationController.Detent {
        .custom(identifier: .init("gesicht")) { [weak self] context in min(self?.height ?? 540, context.maximumDetentValue) }
    }

    func measured(_ next: CGFloat) {
        guard abs(next - height) > 1 else { return }
        height = next
        guard !full else { return }
        sheet?.animateChanges { sheet?.invalidateDetents() }
    }

    func chat(_ on: Bool) {
        full = on
        sheet?.animateChanges { sheet?.detents = on ? [.large()] : [detent] }
    }
}

/// Profil einer Kollegin oder eines Kollegen: die Karte, darauf Nachricht und Anruf.
struct PersonProfileView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    let member: Member
    /// Nur im Blatt (Tipp aufs Gesicht): ohne Leiste oben, die Höhe folgt dem Inhalt.
    var fit: FaceSheetFit? = nil
    @Environment(\.dismiss) private var dismiss
    @State private var ending = false
    @State private var ended = false

    /// Objekte, die ich sehe und an denen diese Person als Leitung eingetragen ist.
    private var leadSites: [String] {
        let mail = member.email.lowercased()
        return state.sites.filter { ($0.leads ?? []).contains { $0.lowercased() == mail } }.map(\.name)
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                ProfileCard(email: member.email, name: member.displayName, avatarUrl: member.avatarUrl) { card in
                    NavigationLink {
                        ChatThreadView(person: ChatPerson(name: member.name, email: member.email, role: member.role))
                            .onAppear { fit?.chat(true) }
                            .onDisappear { fit?.chat(false) }
                    } label: { ProfileCardKey(symbol: "bubble.left", title: T("Nachricht")) }
                    .buttonStyle(PressStyle())
                    if let phone = card?.phone, let url = URL(string: "tel:" + phone.filter { $0.isNumber || $0 == "+" }) {
                        Button { openURL(url) } label: { ProfileCardKey(symbol: "phone") }
                            .buttonStyle(PressStyle()).accessibilityLabel(T("Anrufen"))
                    }
                    // Die Adresse kennt im Team ohnehin jeder (Chat, Teamliste): so ist die Leitung mit einem Tipp erreichbar.
                    if let url = URL(string: "mailto:" + member.email) {
                        Button { openURL(url) } label: { ProfileCardKey(symbol: "envelope") }
                            .buttonStyle(PressStyle()).accessibilityLabel(T("E-Mail"))
                    }
                }
                .padding(18)
                .cardGround(28).environment(\.onCard, true)
                // An welchen meiner Objekte diese Person Ansprechperson ist (Leitung am Objekt, SiteLeads.swift).
                if !leadSites.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(T("Leitung am Objekt")).sectionHead()
                        ForEach(leadSites, id: \.self) { n in
                            Text(n).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                        }
                    }
                    .padding(18).frame(maxWidth: .infinity, alignment: .leading)
                    .cardGround(24).environment(\.onCard, true)
                }
                // Die Leitung sieht und ergänzt hier, was an der Karte der Person liegt (M1).
                if state.lens == .admin, member.memberRole != "client", member.email.lowercased() != state.me?.email.lowercased() {
                    ProofsRow(person: member.email, name: member.displayName)
                }
                // Bisher nur über langes Halten in der Team-Liste zu finden. Der Tipp zeigt erst die Vorschau, beendet wird dort.
                if fit == nil, state.mayEnd(member) {
                    Button { Haptics.tap(); ending = true } label: {
                        Text(T("Zugang beenden")).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, minHeight: 48).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, fit == nil ? 8 : Metrics.gripSpace)
            .padding(.bottom, fit == nil ? 30 : 8)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { fit?.measured($0) }
        }
        .scrollBounceBehavior(.basedOnSize)
        .pageBackground()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(fit == nil ? .automatic : .hidden, for: .navigationBar)
        .sheet(isPresented: $ending, onDismiss: { if ended { dismiss() } }) {
            EndSheet(what: .member(email: member.email, name: member.displayName), heirs: state.heirs(of: member)) { ended = true }
                .environmentObject(state).fittedSheet()
        }
    }
}
