import SwiftUI

// Firma, Rolle und Ansicht (Stefan, 02.01.2027). Die Regel dazu steht in docs/rollen-und-ansichten.md:
// Rollen vergibt nur der Server. Die Ansicht (`state.lens`) wählt die Person selbst, sie ändert nur, was zu sehen ist, nie die Rechte.
// In der Mitarbeitersicht steht nie etwas über andere Personen.

// MARK: - Zeichen der Firma

/// Zeichen der Firma: ihr Logo, sonst der Anfangsbuchstabe auf ruhiger Fläche. Überall dieselbe Form.
struct FirmMark: View {
    let name: String
    var logo: String? = nil
    var size: CGFloat = 52
    var ground: Color = Palette.fill

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: size * 0.3, style: .continuous)
        ZStack {
            shape.fill(ground)
            Text(String(name.trimmingCharacters(in: .whitespaces).prefix(1)).uppercased())
                .font(.fixed(size * 0.42, .heavy)).foregroundStyle(Palette.ink)
            if let u = absoluteURL(logo) {
                AsyncImage(url: u) { $0.image?.resizable().scaledToFill() }
            }
        }
        .frame(width: size, height: size).clipShape(shape).accessibilityHidden(true)
    }
}

// MARK: - Worte

/// Kurze Sätze zur eigenen Rolle in der Firma, überall gleich.
@MainActor enum EmployerWords {
    /// Die Rolle, die der Server vergeben hat. Sie hängt nicht an der gewählten Ansicht: wer die Firma führt, bleibt Inhaber oder
    /// Leitung, auch wenn er sich die App gerade wie das Team ansieht.
    static func realRole(_ state: AppState) -> String {
        if state.leads { return roleWord(owner: state.company?.isOwner == true, memberRole: "admin") }
        return state.myRoleWord
    }

    /// „Deine eigene Firma" oder „Deine Rolle: Reinigungskraft".
    static func mine(_ state: AppState) -> String {
        if state.company?.isOwner == true { return T("Deine eigene Firma") }
        return T("Deine Rolle: %@", realRole(state))
    }

    /// Rolle in einer der verbundenen Firmen, mit denselben Wörtern wie überall (M22): "owner" | "admin" | "client" | "worker".
    static func role(_ role: String?) -> String { roleWord(owner: role == "owner", memberRole: role) }
}

/// Kleine Marke „Mitarbeitersicht". Steht überall dort, wo jemand mit Leitungsrechten gerade die Ansicht des Teams sieht.
struct ViewTag: View {
    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: "eye").font(.mark(12, .semibold))
            Text(T("Mitarbeitersicht")).font(.pt(14, .semibold)).lineLimit(1)
        }
        .foregroundStyle(Palette.ink).padding(.horizontal, 10).frame(height: 26).background(Palette.wellKey, in: Capsule())
        .fixedSize()
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Ansicht wechseln

/// Der eine Ort für den Wechsel der Ansicht (Stefan, 02.01.2027: „Putzkraft und Admin zugleich: Wechsel besser, klare Logik"; vorher eine
/// lose Zeile „Zurück zur Leitung"). Nur wer die Firma führt, sieht ihn. Er zeigt immer, welche Ansicht gerade gilt, und sagt in einem
/// Satz, was sie bedeutet. Gewechselt wird nur, was die App zeigt: die Rechte kommen weiter vom Server.
struct LensSwitch: View {
    @EnvironmentObject private var state: AppState
    @State private var about = false

    var body: some View {
        if state.leads {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 8) {
                    Text(T("Ansicht")).font(Typo.row).foregroundStyle(Palette.ink)
                    Spacer(minLength: 8)
                    Button { Haptics.tap(); about = true } label: {
                        Image(systemName: "info.circle").font(.mark(18, .regular)).foregroundStyle(Palette.soft)
                            .frame(width: 44, height: 32, alignment: .trailing).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Was bedeutet die Ansicht?"))
                }
                SegmentBar(titles: [T("Leitung"), T("Mitarbeit")], at: Binding(get: { state.staffView ? 1 : 0 }, set: { pick($0 == 1) }))
                Text(state.staffView ? T("Du siehst nur deine eigenen Daten, wie dein Team.") : T("Du führst die Firma und siehst dein Team."))
                    .font(Typo.rowSmall).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).contentTransition(.opacity)
            }
            .padding(.horizontal, 18).padding(.vertical, 16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .cardGround()
            .environment(\.onCard, true)
            .accessibilityElement(children: .contain)
            .sheet(isPresented: $about) { LensAbout().fittedSheet() }
        }
    }

    private func pick(_ staff: Bool) {
        guard staff != state.staffView else { return }
        Haptics.select()
        withAnimation(.schifta) { state.staffView = staff }
        // Die Leiste unten hat je Ansicht andere Reiter: immer bei „Heute" anfangen.
        state.selectedTab = 0
        state.notice = staff ? T("Du siehst jetzt die Mitarbeitersicht.") : T("Du siehst jetzt die Leitung.")
    }
}

/// Was die beiden Ansichten bedeuten, in drei Zeilen.
private struct LensAbout: View {
    private struct Line: Identifiable { let symbol: String; let title: String; let text: String; var id: String { title } }
    private var lines: [Line] {
        [Line(symbol: "person.2", title: T("Leitung"), text: T("Du planst, gibst frei und siehst dein Team.")),
         Line(symbol: "person", title: T("Mitarbeit"), text: T("Nur deine eigenen Schichten, Zeiten und dein Lohn. Nichts über andere.")),
         Line(symbol: "lock", title: T("Deine Rechte bleiben"), text: T("Der Wechsel ändert nur, was du siehst. Rollen vergibt die Firma, nie die Ansicht."))]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text(T("Zwei Ansichten, ein Konto")).sheetTitle().fixedSize(horizontal: false, vertical: true)
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(lines) { l in
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: l.symbol).font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27).accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(l.title).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text(l.text).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(.vertical, 8)
                        .accessibilityElement(children: .combine)
                    }
                }
                .padding(.horizontal, 16).padding(.vertical, 8).cardGround(22)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 24)
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround()
    }
}

// MARK: - Die Firma im Fenster

/// Die Firma, bei der ich arbeite: Zeichen, Name, meine Rolle dort, wie viele Objekte ich habe und wer erreichbar ist. Öffnet sich mit
/// einem Tipp auf die Karte „Arbeitgeber". Zeigt nur, was die Person ohnehin wissen darf: keine Zahlen zu anderen.
struct EmployerSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    @State private var person: Member?
    @State private var chat: ChatPerson?

    private var firm: CompanyInfo? { state.company?.company }
    private var ownerMail: String { (firm?.ownerEmail ?? "").lowercased() }
    private var myMail: String { (state.me?.email ?? "").lowercased() }
    private var staffLook: Bool { state.leads && state.lens == .worker }

    private var contacts: [Member] {
        let all = state.company?.members?.items ?? []
        let leads = all.filter { ($0.memberRole == "admin" || $0.email.lowercased() == ownerMail) && $0.email.lowercased() != myMail }
        return leads.sorted { ($0.email.lowercased() == ownerMail ? 0 : 1) < ($1.email.lowercased() == ownerMail ? 0 : 1) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                head
                HStack(spacing: 8) {
                    fact(EmployerWords.realRole(state), T("Deine Rolle"))
                    fact("\(state.sites.count)", state.sites.count == 1 ? T("Objekt") : T("Objekte"))
                    if state.lens != .client { fact(TarifTag.word(firm?.mine), T("Tarif")) }
                }
                if !contacts.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(contacts.count == 1 ? T("Ansprechperson") : T("Ansprechpersonen")).sectionHead()
                        VStack(alignment: .leading, spacing: 4) { ForEach(contacts) { row($0) } }
                            .padding(.horizontal, 16).padding(.vertical, 10)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .cardGround(22).environment(\.onCard, true)
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 24)
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround()
        .sheet(item: $person) { m in
            NavigationStack {
                PersonProfileView(member: m)
                    .toolbar { HeadItem(.topBarTrailing) { Button { person = nil } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen")) } }
            }
            // Halb hoch reicht für die Karte; wer schreibt, zieht das Fenster hoch.
            .environmentObject(state).presentationDetents([.medium, .large]).schiftaSheet()
        }
        .sheet(item: $chat) { p in NavigationStack { ChatThreadView(person: p) }.environmentObject(state).schiftaSheet() }
    }

    private var head: some View {
        HStack(alignment: .center, spacing: 16) {
            FirmMark(name: firm?.name ?? "", logo: firm?.logoUrl, size: 72, ground: Palette.surface)
            VStack(alignment: .leading, spacing: 3) {
                Text(firm?.name ?? "").sheetTitle().lineLimit(2).minimumScaleFactor(0.75)
                Text(EmployerWords.mine(state)).font(Typo.body).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                if staffLook { ViewTag().padding(.top, 5) }
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }

    private func fact(_ value: String, _ label: String) -> some View {
        VStack(spacing: 1) {
            Text(value).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
            Text(label).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
        }
        .padding(.horizontal, 8).padding(.vertical, 14)
        .frame(maxWidth: .infinity)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func reach(_ symbol: String) -> some View {
        Image(systemName: symbol).font(.mark(16, .medium)).foregroundStyle(Palette.ink)
            .frame(width: 44, height: 44).background(Palette.fill, in: Circle()).contentShape(Circle())
    }

    private func row(_ m: Member) -> some View {
        HStack(spacing: 8) {
            Button { Haptics.tap(); person = m } label: {
                HStack(spacing: 13) {
                    Avatar(name: m.displayName, size: 44, email: m.email, url: m.avatarUrl, opens: false)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(m.displayName).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink)
                        Text(roleWord(owner: m.email.lowercased() == ownerMail, memberRole: "admin")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    }
                    .lineLimit(1)
                    Spacer(minLength: 0)
                }
                .frame(minHeight: 52).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityHint(T("Öffnet das Profil"))
            Button { Haptics.tap(); chat = ChatPerson(name: m.name, email: m.email, role: m.role) } label: { reach("bubble.left") }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Nachricht schreiben"))
            Button { Haptics.tap(); if let url = URL(string: "mailto:\(m.email)") { openURL(url) } } label: { reach("envelope") }
                .buttonStyle(PressStyle()).accessibilityLabel(T("E-Mail"))
        }
    }
}
