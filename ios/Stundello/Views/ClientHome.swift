import SwiftUI

// Die Sicht der Auftraggeber (M21, M23, 30.12.2026): beim ersten Öffnen die Einladung mit den eigenen Objekten, leere Stellen mit
// dem richtigen Satz und überall der direkte Weg zur Leitung. Auftraggeber starten keine Schicht und sehen nichts vom Team.

extension AppState {
    var firmName: String { company?.company?.name ?? "" }

    /// Die Leitung der Firma als Gesprächspartner. Auftraggeber sehen aus dem Team nur sie.
    var leadPerson: ChatPerson? {
        guard let mail = company?.company?.ownerEmail?.lowercased(), !mail.isEmpty else { return nil }
        let member = company?.members?.items.first { $0.email.lowercased() == mail }
        return ChatPerson(name: member?.name, email: mail, role: "lead")
    }

    var leadFirstName: String {
        let full = leadPerson?.name ?? ""
        return full.split(separator: " ").first.map(String.init) ?? T("Leitung")
    }

    func writeLead() {
        guard let lead = leadPerson else { return }
        Haptics.tap()
        leadChat = lead
    }
}

/// Ein kommender Termin am eigenen Objekt, ohne Namen der Kräfte (`GET /api/sites` → `next`).
struct ClientVisit: Decodable, Hashable {
    var site: String
    var date: String
    var startTime: String?
    var endTime: String?

    var line: String {
        let day = Fmt.date(fromDayKey: date).map { Calendar.current.isDateInToday($0) ? T("Heute") : Calendar.current.isDateInTomorrow($0) ? T("Morgen") : Fmt.dayShort($0) } ?? date
        return [day, [startTime, endTime].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " – ")].filter { !$0.isEmpty }.joined(separator: ", ")
    }

    static func load(_ api: APIClient) async -> [ClientVisit]? {
        struct Answer: Decodable { var next: [ClientVisit]? }
        let res: Answer? = try? await api.get("api/sites")
        return res.map { $0.next ?? [] }
    }
}

/// Noch kein Objekt: der richtige Satz für Auftraggeber und eine Taste zur Leitung.
struct ClientNoSite: View {
    @EnvironmentObject private var state: AppState

    var body: some View {
        // Das Haus groß, ein Satz, der sagt, wer es einträgt, und der ruhige Weg zur Leitung (Stefan, 01.01.2027, 14:00 und 14:08).
        VStack(spacing: 0) {
            Image("haus-modern").resizable().scaledToFit().frame(width: 250, height: 250).accessibilityHidden(true)
            VStack(spacing: 6) {
                Text(T("Dein Objekt kommt noch")).font(.pt(25, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                Text(T("%@ trägt es ein, dann siehst du hier Termine, Kontrollen und Berichte.", state.leadPerson == nil ? T("Die Leitung") : state.leadFirstName))
                    .font(Typo.body).foregroundStyle(Palette.soft).frame(maxWidth: 300)
            }
            .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
            if state.leadPerson != nil { ClientMessageKey().padding(.top, 28) }
        }
        .frame(maxWidth: .infinity).midScreen()
    }
}

struct ClientMessageKey: View {
    @EnvironmentObject private var state: AppState
    var body: some View { LeadRow { state.writeLead() } }
}

/// Der direkte Weg zur Leitung: ihr Gesicht, was passiert und ein Pfeil, als ruhige graue Kachel statt blauer Taste (Stefan, 01.01.2027, 12:08).
struct LeadRow: View {
    @EnvironmentObject private var state: AppState
    let go: () -> Void
    var body: some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 13) {
                Avatar(name: state.leadPerson?.name ?? "", size: 46, email: state.leadPerson?.email, opens: false, live: false)
                Text(T("Nachricht an %@", state.leadFirstName)).font(.pt(18, .semibold)).tracking(-0.3).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.75)
                Spacer(minLength: 0)
                Image(systemName: "arrow.up").font(.pt(17, .bold)).foregroundStyle(Palette.ink)
                    .frame(width: 42, height: 42).background(Palette.lift, in: Circle())
            }
            .padding(.leading, 10).padding(.trailing, 12).frame(maxWidth: .infinity, minHeight: 66)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 33, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }
}

/// „Du bist bei {Firma} dabei": einmal je Konto und Gerät, auch wenn die Einladung schon im Browser angenommen wurde.
struct ClientWelcome: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var calm
    /// Nach dem Schließen öffnet sich der Chat mit der Leitung.
    let write: () -> Void
    @State private var shown = 0

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Du bist bei %@ dabei", state.firmName)).foregroundStyle(Palette.ink)
                    if state.sites.isEmpty { Text(T("Dein Objekt kommt noch.")).foregroundStyle(Palette.soft) }
                }
                .font(.pt(27, .heavy)).tracking(-0.8).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
                .padding(.trailing, 20).padding(.bottom, state.sites.isEmpty ? 4 : 12)
                ForEach(Array(state.sites.enumerated()), id: \.element.name) { i, site in
                    HStack(spacing: 14) {
                        SitePhotoBadge(name: site.name, size: 52)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(site.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.75)
                            if let town = site.city, !town.isEmpty { Text(town).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(14).cardGround(24)
                    .opacity(i < shown || calm ? 1 : 0).offset(y: i < shown || calm ? 0 : 22).scaleEffect(i < shown || calm ? 1 : 0.94)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 12)
        }
        .scrollBounceBehavior(.basedOnSize)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 2) {
                if state.sites.isEmpty && state.leadPerson != nil {
                    LeadRow { dismiss(); write() }
                    LaterKey { dismiss() }
                } else {
                    BigButton(title: T("Los geht's"), busy: false) { dismiss() }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 10).padding(.bottom, 8).sheetGround()
        }
        .pageBackground()
        .task {
            // Erst steht das Blatt, dann kommen die Objekte eines nach dem anderen.
            try? await Task.sleep(for: .milliseconds(450))
            for i in 0..<state.sites.count {
                guard !Task.isCancelled else { return }
                withAnimation(.spring(response: 0.5, dampingFraction: 0.75)) { shown = i + 1 }
                Haptics.tick(0.4)
                try? await Task.sleep(for: .milliseconds(140))
            }
        }
    }
}

/// Blätter der Auftraggeber-Sicht, an der Tab-Leiste: Einladung und Gespräch mit der Leitung.
struct ClientSheets: ViewModifier {
    @EnvironmentObject private var state: AppState
    @AppStorage("schifta.onboarded") private var onboarded = ""
    @AppStorage("schifta.kunde.dabei") private var welcomed = ""
    @State private var welcome = false
    @State private var writeAfter = false

    private var mail: String { (state.me?.email ?? "").lowercased() }
    private var key: String { mail + "|" + (state.company?.company?.id ?? state.firmName) }
    /// Erst nach der Einführung, sonst verschluckt das System das zweite Blatt.
    private var due: Bool {
        state.lens == .client && !state.isDemo && !mail.isEmpty && !state.firmName.isEmpty
            && onboarded.split(separator: ",").contains(Substring(mail)) && !welcomed.split(separator: "\n").contains(Substring(key))
    }

    func body(content: Content) -> some View {
        content
            .sheet(isPresented: $welcome, onDismiss: {
                if writeAfter { writeAfter = false; state.writeLead() }
            }) {
                ClientWelcome { writeAfter = true }.environmentObject(state).fittedSheet()
            }
            .sheet(item: $state.leadChat) { person in
                NavigationStack {
                    ChatThreadView(person: person)
                        .toolbar {
                            HeadItem(.topBarTrailing) {
                                Button { state.leadChat = nil } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen"))
                            }
                        }
                }
                .environment(\.closeable, true)
                .environmentObject(state).presentationDetents(Metrics.tall).schiftaSheet()
            }
            .task(id: due) {
                guard due else { return }
                try? await Task.sleep(for: .milliseconds(700))
                guard !Task.isCancelled else { return }
                // Das allgemeine „Du bist im Team" ist damit gesagt.
                if state.joinNews?.ref?.mine == true { state.joinNews = nil }
                welcome = true
                welcomed += (welcomed.isEmpty ? "" : "\n") + key
            }
    }
}
