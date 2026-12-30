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
        VStack(spacing: 0) {
            EmptyState(symbol: "building.2", title: state.firmName.isEmpty ? T("Noch kein Objekt zugeteilt") : T("%@ hat dir noch kein Objekt zugeteilt", state.firmName))
            if state.leadPerson != nil {
                ClientMessageKey()
            }
        }
    }
}

struct ClientMessageKey: View {
    @EnvironmentObject private var state: AppState

    var body: some View {
        Button { state.writeLead() } label: {
            Text(T("Nachricht an %@", state.leadFirstName)).font(.pt(18, .bold)).foregroundStyle(Palette.keyGlyph).lineLimit(1).minimumScaleFactor(0.8)
                .padding(.horizontal, 16).frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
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
                Text(T("Du bist bei %@ dabei", state.firmName)).sheetTitle().fixedSize(horizontal: false, vertical: true).padding(.bottom, 12)
                if state.sites.isEmpty {
                    EmptyState(symbol: "building.2", title: T("%@ hat dir noch kein Objekt zugeteilt", state.firmName))
                }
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
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 32).padding(.bottom, 16)
        }
        .scrollBounceBehavior(.basedOnSize)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 2) {
                if state.sites.isEmpty && state.leadPerson != nil {
                    Button { dismiss(); write() } label: {
                        Text(T("Nachricht an %@", state.leadFirstName)).font(.pt(18, .bold)).foregroundStyle(Palette.keyGlyph).lineLimit(1).minimumScaleFactor(0.8)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                    Button { dismiss() } label: {
                        Text(T("Später")).font(.pt(17, .bold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 50).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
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
                ClientWelcome { writeAfter = true }.environmentObject(state).presentationDetents(Metrics.tall).schiftaSheet()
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
