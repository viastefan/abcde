import SwiftUI

/// Neu und noch ohne Firma: drei Wege, jeder mit genau einem nächsten Schritt
/// (Betrieb gründen, mit Code beitreten, auf eigene Rechnung arbeiten).
struct FirstWayView: View {
    private enum Way: String, CaseIterable { case company, join, free }

    @EnvironmentObject private var state: AppState
    @StateObject private var market = MarketModel()
    @State private var way: Way?
    @State private var text = ""
    @State private var busy = false
    @State private var error: String?
    @State private var showProfile = false
    @FocusState private var typing: Bool

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                (Text(Image(systemName: "hand.wave.fill")).foregroundStyle(Palette.sun) + Text(" ")
                    + Text((state.firstName.isEmpty ? T("Hallo") : T("Hallo %@", state.firstName)) + ". ").foregroundStyle(Palette.ink)
                    + Text(T("Wie arbeitest du?")).foregroundStyle(Palette.soft))
                    .font(.pt(34, .heavy)).tracking(-1.1).fixedSize(horizontal: false, vertical: true).padding(.bottom, 8)
                card(.company, "i3d-rolle-betrieb", T("Ich führe einen Betrieb"), T("Team, Schichten und Objekte an einem Ort."))
                card(.join, "i3d-rolle-team", T("Ich bin angestellt"), T("Mit dem Code deiner Leitung beitreten."))
                card(.free, "i3d-rolle-frei", T("Auf eigene Rechnung"), T("Aufträge in deiner Nähe annehmen, allein oder als Team."))
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 36).padding(.bottom, 80)
        }
        .scrollDismissesKeyboard(.interactively)
        .pageBackground()
        .refreshable { await state.reloadAccount() }
        .sheet(isPresented: $showProfile, onDismiss: { if market.data?.me != nil { Task { await state.refreshCompany() } } }) {
            MarketProfileSheet(model: market)
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
    }

    private func pick(_ w: Way) {
        Haptics.tap()
        error = nil
        text = ""
        if w == .free { way = nil; showProfile = true; return }
        withAnimation(.schifta) { way = way == w ? nil : w }
        if way == w { DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { typing = true } }
    }

    private func card(_ w: Way, _ icon: String, _ title: String, _ sub: String) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            Button { pick(w) } label: {
                HStack(spacing: 16) {
                    Image(icon).resizable().scaledToFit().frame(width: 62, height: 62)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(title).font(Typo.title).foregroundStyle(Palette.ink)
                        Text(sub).font(Typo.body).foregroundStyle(Palette.soft)
                    }
                    .multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            if way == w { form(w) }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
    }

    private func form(_ w: Way) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            TextField(w == .company ? T("Name deines Betriebs") : T("Code eingeben"), text: $text)
                .textInputAutocapitalization(w == .company ? .words : .characters)
                .autocorrectionDisabled().focused($typing).submitLabel(.done).onSubmit { send(w) }.fieldStyle()
            if let error { Text(error).font(Typo.strong).foregroundStyle(Palette.danger) }
            BigButton(title: w == .company ? T("Betrieb anlegen") : T("Beitreten"), busy: busy) { send(w) }
                .disabled(text.trimmingCharacters(in: .whitespaces).isEmpty)
        }
        .transition(.opacity)
    }

    private func send(_ w: Way) {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty, !busy else { return }
        busy = true
        error = nil
        let body: [String: Any] = w == .company ? ["action": "create", "name": t] : ["action": "join", "code": t.uppercased()]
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
