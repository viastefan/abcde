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
    var industry: String? = nil
    @ViewBuilder var actions: (ProfileCardData?) -> Actions

    @State private var card: ProfileCardData?

    private var shown: String { card?.name ?? name }
    private var photo: URL? { absoluteURL(card?.avatarUrl ?? avatarUrl) }
    private var leads: Bool { card.map { $0.role != "worker" } ?? false }

    private var initials: String {
        shown.split(separator: " ").prefix(2).compactMap { $0.first.map { String($0).uppercased() } }.joined()
    }

    private var roleLine: String {
        guard let c = card else { return " " }
        return (c.role == "worker" ? workerWord(industry) : T("Leitung")) + " · " + c.company
    }

    private var since: String {
        guard let raw = card?.since else { return "–" }
        let iso = ISO8601DateFormatter()
        iso.formatOptions = raw.contains(".") ? [.withInternetDateTime, .withFractionalSeconds] : (raw.count > 10 ? [.withInternetDateTime] : [.withFullDate])
        guard let d = iso.date(from: raw) else { return "–" }
        let f = DateFormatter()
        f.locale = Locale.current
        f.setLocalizedDateFormatFromTemplate("MMM yyyy")
        return f.string(from: d)
    }

    /// Hell und ruhig wie die übrigen Seiten (Stefan, 26.12.2026, 22:41: „viel moderner, Bild kleiner"): rundes Bild, Name, Rolle und Firma,
    /// darunter drei einzelne Kästen und die Tasten. Kein Foto mehr über die ganze Fläche, kein dunkler Verlauf.
    var body: some View {
        VStack(spacing: 0) {
            face
            HStack(spacing: 6) {
                Text(shown).font(.pt(26, .bold)).tracking(-0.7).foregroundStyle(Palette.ink).lineLimit(2).minimumScaleFactor(0.8)
                if leads {
                    Image(systemName: "checkmark.seal.fill").font(.mark(18, .bold))
                        .symbolRenderingMode(.palette).foregroundStyle(.white, Palette.action)
                        .accessibilityLabel(T("Leitung"))
                }
            }
            .padding(.top, 14)
            Text(roleLine).font(.pt(16, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85).padding(.top, 2)
            if card?.working == true {
                HStack(spacing: 8) {
                    LiveDot(size: 8)
                    Text(T("Im Einsatz")).font(.pt(14, .semibold)).foregroundStyle(Palette.ink)
                }
                .padding(.horizontal, 12).frame(height: 30).background(Palette.on.opacity(0.12), in: Capsule()).padding(.top, 10)
            }
            if let about = card?.about, !about.isEmpty {
                Text(about).font(.pt(16, .medium)).foregroundStyle(Palette.ink).lineLimit(3).padding(.top, 12).padding(.horizontal, 8)
            }
            HStack(spacing: 8) {
                stat(card.map { "\($0.monthMinutes / 60) h" } ?? "–", T("Dieser Monat"))
                if let stars = card?.stars { stat("★ " + stars.formatted(.number.precision(.fractionLength(1))), T("Bewertung")) }
                else { stat(card.map { "\($0.shifts)" } ?? "–", T("Schichten")) }
                stat(since, T("Dabei seit"))
            }
            .padding(.top, 20)
            HStack(spacing: 8) { actions(card) }.padding(.top, 10)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: 440).frame(maxWidth: .infinity)
        .task(id: "\(email ?? "")|\(reload)") { await load() }
    }

    private var face: some View {
        ZStack {
            if let tone = card?.tone.map({ AvatarArt.color($0) }) { tone } else { Palette.fill }
            if let photo {
                SitePicture(url: photo) { Color.clear }
            } else {
                Text(initials).font(.fixed(42, .bold)).tracking(-1).foregroundStyle(Palette.ink)
            }
        }
        .frame(width: 116, height: 116).clipShape(Circle()).accessibilityHidden(true)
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
        if let r: Envelope = try? await state.api.get("api/profile/card", query: query), let c = r.card {
            withAnimation(.schifta) { card = c }
        }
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
        .foregroundStyle(title == nil ? Palette.ink : .white)
        // Text und Zeichen haben links und rechts immer Luft zum Rand der Taste (Stefan, 19.12.2026).
        .padding(.horizontal, title == nil ? 0 : 14)
        .frame(maxWidth: title == nil ? nil : .infinity, minHeight: 46)
        .frame(minWidth: 46)
        .background(title == nil ? Palette.fill : Palette.action, in: Capsule())
        .contentShape(Capsule())
    }
}

/// Profil einer Kollegin oder eines Kollegen: die Karte, darauf Nachricht und Anruf.
struct PersonProfileView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    let member: Member

    var body: some View {
        ScrollView {
            ProfileCard(email: member.email, name: member.displayName, avatarUrl: member.avatarUrl, industry: state.company?.company?.industry) { card in
                NavigationLink {
                    ChatThreadView(person: ChatPerson(name: member.name, email: member.email, role: member.role))
                } label: { ProfileCardKey(symbol: "bubble.left", title: T("Nachricht")) }
                .buttonStyle(PressStyle())
                if let phone = card?.phone, let url = URL(string: "tel:" + phone.filter { $0.isNumber || $0 == "+" }) {
                    Button { openURL(url) } label: { ProfileCardKey(symbol: "phone") }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("Anrufen"))
                }
            }
            .padding(18).padding(.top, 6)
            .cardGround(28).environment(\.onCard, true)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 30)
        }
        .pageBackground()
        .navigationBarTitleDisplayMode(.inline)
    }
}
