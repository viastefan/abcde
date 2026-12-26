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

/// Profilkarte (Stefan, 17.12.2026): so sieht jedes Profil aus, Mitarbeit wie Leitung. Das Foto füllt die Karte,
/// Name, Rolle und drei Kennzahlen des Monats liegen unten auf dem Bild, darunter die Tasten auf Glas.
/// Ohne Foto trägt die Karte den Markenverlauf mit den Anfangsbuchstaben. Gleich wie `ProfilKarte.tsx` im Web.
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

    var body: some View {
        ZStack(alignment: .bottom) {
            LinearGradient(colors: [Color(hex: 0x06163A), Color(hex: 0x064588), Color(hex: 0x3C66A5)], startPoint: .topLeading, endPoint: .bottomTrailing)
            if let photo {
                let tone = card?.tone.map { AvatarArt.color($0) }
                if let tone { tone }
                GeometryReader { g in
                    let side = min(g.size.width, g.size.height * 0.5)
                    SitePicture(url: photo) { Color.clear }
                        .frame(width: tone == nil ? g.size.width : side, height: tone == nil ? g.size.height : side, alignment: .top).clipped()
                        .frame(width: g.size.width).padding(.top, tone == nil ? 0 : 14)
                }
            } else {
                Text(initials).font(.fixed(104, .heavy)).tracking(-4).foregroundStyle(.white.opacity(0.9))
                    .frame(maxWidth: .infinity, maxHeight: .infinity).padding(.bottom, 150)
            }
            LinearGradient(stops: [.init(color: .clear, location: 0.3), .init(color: Color(hex: 0x040A26).opacity(0.74), location: 0.72), .init(color: Color(hex: 0x040A26).opacity(0.92), location: 1)],
                           startPoint: .top, endPoint: .bottom)
                .opacity(photo == nil ? 0.7 : 1)
            VStack(alignment: .leading, spacing: 0) {
                if card?.working == true {
                    HStack(spacing: 7) {
                        Circle().fill(Color(hex: 0x3F6FAE)).frame(width: 8, height: 8)
                        Text(T("Im Einsatz")).font(.pt(14, .semibold))
                    }
                    .padding(.horizontal, 11).frame(height: 28).background(.ultraThinMaterial, in: Capsule()).padding(.bottom, 10)
                }
                HStack(spacing: 7) {
                    Text(shown).font(.pt(27, .heavy)).tracking(-0.8).lineLimit(2).minimumScaleFactor(0.8)
                    if leads {
                        Image(systemName: "checkmark.seal.fill").font(.mark(19, .bold))
                            .symbolRenderingMode(.palette).foregroundStyle(.white, Color(hex: 0x3D69AA))
                            .accessibilityLabel(T("Leitung"))
                    }
                }
                Text(roleLine).font(.pt(16, .medium)).foregroundStyle(.white.opacity(0.82)).lineLimit(1).padding(.top, 4)
                if let about = card?.about, !about.isEmpty {
                    Text(about).font(.pt(15, .medium)).foregroundStyle(.white.opacity(0.9)).lineLimit(2).padding(.top, 8)
                }
                HStack(spacing: 0) {
                    stat(card.map { "\($0.monthMinutes / 60) h" } ?? "–", T("Dieser Monat"))
                    divider
                    if let stars = card?.stars { stat("★ " + stars.formatted(.number.precision(.fractionLength(1))), T("Bewertung")) }
                    else { stat(card.map { "\($0.shifts)" } ?? "–", T("Schichten")) }
                    divider
                    stat(since, T("Dabei seit"))
                }
                .padding(.top, 16)
                HStack(spacing: 10) { actions(card) }.padding(.top, 18)
            }
            .foregroundStyle(.white)
            .padding(.horizontal, 20).padding(.bottom, 18)
        }
        .aspectRatio(4 / 5, contentMode: .fit)
        .frame(maxWidth: 440)
        .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
        .frame(maxWidth: .infinity)
        .task(id: "\(email ?? "")|\(reload)") { await load() }
    }

    private var divider: some View { Rectangle().fill(.white.opacity(0.22)).frame(width: 1, height: 34) }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(value).font(.pt(19, .heavy)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
            Text(label).font(.pt(14, .medium)).foregroundStyle(.white.opacity(0.72)).lineLimit(1).minimumScaleFactor(0.8)
        }
        .padding(.horizontal, 6)
        .frame(maxWidth: .infinity)
    }

    private func load() async {
        let query: [String: String] = email.map { ["email": $0] } ?? [:]
        if let r: Envelope = try? await state.api.get("api/profile/card", query: query), let c = r.card {
            withAnimation(.schifta) { card = c }
        }
    }
}

/// Taste auf der Profilkarte: Glas, weißer Rand, weiße Schrift. Das Zeichen sitzt genau mittig neben dem Text.
struct ProfileCardKey: View {
    var symbol: String
    var title: String? = nil
    var body: some View {
        HStack(spacing: 9) {
            Image(systemName: symbol).font(.mark(17, .semibold))
            if let title { Text(title).font(.pt(16, .semibold)).lineLimit(1).minimumScaleFactor(0.8) }
        }
        .foregroundStyle(.white)
        // Text und Zeichen haben links und rechts immer Luft zum Rand der Taste (Stefan, 19.12.2026).
        .padding(.horizontal, title == nil ? 0 : 14)
        .frame(maxWidth: title == nil ? nil : .infinity, minHeight: 52)
        .frame(minWidth: 52)
        .background(.ultraThinMaterial.opacity(0.9), in: Capsule())
        .overlay(Capsule().strokeBorder(.white.opacity(0.34), lineWidth: 1))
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
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 30)
        }
        .pageBackground()
        .navigationBarTitleDisplayMode(.inline)
    }
}
