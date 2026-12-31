import SwiftUI

/// Neu und noch ohne Firma: drei Wege, jeder mit genau einem nächsten Schritt
/// (Betrieb gründen, mit Code beitreten, auf eigene Rechnung arbeiten). Wartet schon eine Einladung, steht sie zuerst da und ein Tipp genügt.
///
/// Stefan, 28.12.2026, 17:40 (E5): „Inhalt etwas höher, 3D-Bilder zu blau und nicht neuartig genug." Seit 31.12.2026 stehen statt der Zeichen
/// die Figuren aus der App da, groß und frei: der Chef im Anzug, die Kraft mit dem Wagen. Es sind dieselben, die man später als Bild bekommt.
struct FirstWayView: View {
    private enum Way: String { case company, join, free }

    @EnvironmentObject private var state: AppState
    @StateObject private var market = MarketModel()
    @State private var way: Way?
    @State private var text = ""
    @State private var busy = false
    /// Welche Einladung gerade angenommen wird.
    @State private var joining: String?
    @State private var error: String?
    @State private var inviteError: String?
    @State private var showProfile = false
    @FocusState private var typing: Bool

    private var invites: [OpenInvite] { state.company?.pendingInvites?.items ?? [] }

    var body: some View {
        ScrollViewReader { roll in
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    head.padding(.bottom, 6)
                    ForEach(invites) { invite($0) }
                    card(.company, "fig-anzug", T("Ich führe einen Betrieb"), T("Team, Schichten und Objekte an einem Ort."))
                    card(.join, "fig-wagen", T("Ich bin angestellt"), T("Mit dem Code deiner Leitung beitreten."))
                    if state.marketOn { card(.free, "fig-hut", T("Auf eigene Rechnung"), T("Aufträge in deiner Nähe annehmen, allein oder als Team.")) }
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 4).padding(.bottom, 40)
            }
            .scrollDismissesKeyboard(.interactively)
            // Die Tastatur verdeckt sonst Feld und Taste der unteren Karte.
            .onChange(of: typing) { _, now in
                guard now, let way else { return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { withAnimation(.schifta) { roll.scrollTo(way.rawValue, anchor: .bottom) } }
            }
        }
        .pageBackground()
        .refreshable { await state.reloadAccount() }
        .sheet(isPresented: $showProfile, onDismiss: { if market.data?.me != nil { Task { await state.refreshCompany() } } }) {
            MarketProfileSheet(model: market)
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
    }

    /// So groß wie Land und Geburtsdatum in der Einrichtung.
    private var head: some View {
        let hello = (state.firstName.isEmpty ? T("Hallo") : T("Hallo %@", state.firstName)) + ". "
        return Text("\(Text(Image(systemName: "hand.wave.fill")).foregroundStyle(Palette.sun)) \(Text(hello).foregroundStyle(Palette.ink))\(Text(T("Wie arbeitest du?")).foregroundStyle(Palette.soft))")
            .font(.fixed(38, .heavy)).tracking(-1.3).lineLimit(4).minimumScaleFactor(0.7)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
    }

    // MARK: Einladung

    private func invite(_ i: OpenInvite) -> some View {
        let by = (i.inviterName ?? "").split(separator: " ").first.map(String.init) ?? ""
        let role = i.role == "admin" ? T("Als Leitung") : i.role == "client" ? T("Als Auftraggeber") : T("Im Team")
        return VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 3) {
                Text(i.companyName).font(.pt(25, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
                Text(by.isEmpty ? T("Du bist eingeladen.") + " " + role + "." : T("%@ lädt dich ein.", by) + " " + role + ".")
                    .font(.pt(17, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            if let inviteError { ErrorBox(text: inviteError) }
            // Nur eine blaue Taste: ist unten ein Feld offen, führt dessen Taste, und bei mehreren Einladungen nur die erste.
            if way == nil, i.id == invites.first?.id {
                BigButton(title: T("Beitreten"), busy: joining == i.id) { accept(i) }
            } else {
                QuietButton(title: T("Beitreten"), isLoading: joining == i.id) { accept(i) }
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(26).environment(\.onCard, true)
        .disabled(joining != nil || busy)
        .transition(.opacity)
    }

    private func accept(_ i: OpenInvite) {
        guard joining == nil else { return }
        joining = i.id
        inviteError = nil
        Haptics.tap()
        Task {
            do {
                _ = try await state.api.raw("POST", "api/invite/\(i.token)")
                Haptics.notify(.success)
                await state.reloadAccount()
            } catch {
                inviteError = state.handle(error)
                Haptics.notify(.error)
                // Zurückgezogen oder abgelaufen: der frische Stand räumt sie weg.
                await state.refreshCompany()
            }
            joining = nil
        }
    }

    // MARK: Wege

    private func pick(_ w: Way) {
        Haptics.tap()
        error = nil
        text = ""
        if w == .free { way = nil; showProfile = true; return }
        withAnimation(.schifta) { way = way == w ? nil : w }
        if way == w { DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { typing = true } } else { typing = false }
    }

    private func card(_ w: Way, _ figure: String, _ title: String, _ sub: String) -> some View {
        let on = way == w
        return VStack(alignment: .leading, spacing: 16) {
            Button { pick(w) } label: {
                HStack(alignment: .center, spacing: 8) {
                    VStack(alignment: .leading, spacing: 5) {
                        Text(title).font(.pt(25, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                        Text(sub).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                    }
                    .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                    // Offen wird die Figur kleiner, damit Feld und Taste über der Tastatur Platz haben.
                    Image(figure).resizable().interpolation(.high).scaledToFit()
                        .frame(width: on ? 72 : 124, height: on ? 72 : 124)
                        .accessibilityHidden(true)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
            if on { form(w) }
        }
        .padding(.leading, 20).padding(.trailing, on ? 20 : 12).padding(.vertical, on ? 18 : 14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(26).environment(\.onCard, true)
        .id(w.rawValue)
        .disabled(busy || joining != nil)
    }

    private var letters: String { String(text.uppercased().filter { $0.isLetter || $0.isNumber }.prefix(6)) }

    private func form(_ w: Way) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            if w == .company {
                // Der Name des Betriebs groß, ohne Kasten: so wird er später überall stehen.
                TextField(T("Name deines Betriebs"), text: $text, prompt: Text(T("Name deines Betriebs")).foregroundStyle(Palette.faint))
                    .font(.fixed(30, .heavy)).tracking(-0.9).foregroundStyle(Palette.ink)
                    .lineLimit(1).minimumScaleFactor(0.5)
                    .textInputAutocapitalization(.words).textContentType(.organizationName)
                    .autocorrectionDisabled().focused($typing).submitLabel(.done).onSubmit { send(w) }
                    .frame(minHeight: 48)
            } else {
                // Sechs Zeichen: der Code der Leitung oder die sechs Ziffern aus der Einladungs-Mail, beides gilt (M15).
                CodeBoxes(code: letters, active: typing, failed: error != nil, ground: Palette.fill)
                    .overlay {
                        TextField("", text: $text)
                            .textInputAutocapitalization(.characters).keyboardType(.asciiCapable).textContentType(.oneTimeCode)
                            .autocorrectionDisabled().focused($typing).submitLabel(.done).onSubmit { send(w) }
                            .foregroundStyle(.clear).tint(.clear)
                            .frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(Rectangle())
                            .accessibilityLabel(T("Code eingeben"))
                    }
                    .onChange(of: text) { old, _ in
                        let now = letters
                        if text != now { text = now; return }
                        if error != nil, !now.isEmpty { error = nil }
                        if now.count > old.count { Haptics.select() }
                        if now.count == 6 { send(w) }
                    }
                Text(T("Er steht in deiner Einladung oder kommt von deiner Leitung.")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            if let error { ErrorBox(text: error) }
            BigButton(title: w == .company ? T("Betrieb anlegen") : T("Beitreten"), busy: busy) { send(w) }
                .disabled(w == .company ? text.trimmingCharacters(in: .whitespaces).isEmpty : letters.count < 6)
        }
        .transition(.opacity)
    }

    private func send(_ w: Way) {
        let t = w == .company ? text.trimmingCharacters(in: .whitespacesAndNewlines) : letters
        guard !t.isEmpty, w == .company || t.count == 6, !busy else { return }
        busy = true
        error = nil
        typing = false
        let body: [String: Any] = w == .company ? ["action": "create", "name": t] : ["action": "join", "code": t]
        Task {
            do {
                _ = try await state.api.raw("POST", "api/company", body: body)
                Haptics.notify(.success)
                await state.reloadAccount()
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
            busy = false
        }
    }
}
