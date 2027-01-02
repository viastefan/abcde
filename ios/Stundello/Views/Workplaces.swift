import SwiftUI
import UIKit

// Meine Firmen: bei welchen Firmen ich dabei bin, welche gerade gewählt ist, und wie eine dazukommt (Stefan, 02.01.2027:
// „Verbindung der Konten logischer, auch in der Anzeige", „Arbeitgeber hinzufügen mit Code: neuartig, modern, klar",
// „Einladungscode eingeben schöner, Fehler einzeilig in kleinem rundem Container").
// Server: `GET/POST api/employers` (Liste, wählen), `POST api/company` (beitreten), Regeln in `src/lib/employers.ts`.
// Welche Firma gewählt ist, entscheidet der Server; Rolle und Rechte kommen danach aus der Mitgliedschaft dort.

/// Eine Firma, bei der ich dabei bin. `role`: "owner" | "admin" | "client" | "worker".
struct Workplace: Decodable, Identifiable, Equatable {
    var id: String
    var name: String
    var role: String?
    var active: Bool?
    var contactName: String?
    var logoUrl: String?
}

// MARK: - Fehler in einer Zeile

/// Fehlermeldung in einer Zeile, im kleinen runden Feld mit 10 % Rot (Stefan, 02.01.2027).
struct ErrorPill: View {
    let text: String
    var body: some View {
        HStack(spacing: 7) {
            Image(systemName: "exclamationmark.circle").font(.mark(14, .semibold)).accessibilityHidden(true)
            Text(text).font(.pt(15, .semibold)).lineLimit(1).minimumScaleFactor(0.8)
        }
        .foregroundStyle(Palette.danger)
        .padding(.horizontal, 14).frame(minHeight: 36)
        .background(Palette.danger.opacity(0.1), in: Capsule())
        .accessibilityElement(children: .combine)
    }
}

/// Der Server antwortet in ganzen Sätzen. Für das kleine Feld steht dasselbe kurz da, in der Sprache der Person.
@MainActor enum JoinWords {
    static func short(_ error: Error) -> String {
        guard let e = error as? APIError else { return T("Hat nicht geklappt.") }
        switch e.httpStatus ?? 0 {
        case 0: return T("Keine Verbindung.")
        case 404: return T("Diesen Code gibt es nicht.")
        case 403: return T("Dein Zugang dort wurde beendet.")
        case 429: return T("Zu viele Versuche. Kurz warten.")
        default: return T("Hat nicht geklappt.")
        }
    }
}

// MARK: - Abschnitt im Profil

/// Alle Firmen, bei denen ich dabei bin: jede mit Zeichen, Name und meiner Rolle dort. Die gewählte trägt „Aktiv", eine andere wählt
/// ein Tipp. Darunter die Wege: mit Code beitreten, und für die Leitung der Team-Code zum Weitergeben.
struct WorkplacesSection: View {
    @EnvironmentObject private var state: AppState
    @State private var list: [Workplace] = []
    @State private var busy: String?
    @State private var adding = false
    @State private var founding = false
    @State private var sharing = false
    @State private var error: String?

    private struct Reply: Decodable { var employers: [Workplace]? }

    private var hasOwn: Bool { list.contains { $0.role == "owner" } }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(list.count > 1 ? T("Meine Firmen") : T("Meine Firma")).sectionHead()
            VStack(alignment: .leading, spacing: 2) {
                ForEach(list) { e in row(e) }
                way("plus", list.isEmpty ? T("Firma beitreten") : T("Firma hinzufügen")) { adding = true }
                // Nur wer die gewählte Firma führt, gibt ihren Code weiter.
                if state.leads { way("square.and.arrow.up", T("Team-Code teilen")) { sharing = true } }
            }
            .padding(.horizontal, 16).padding(.vertical, 8)
            .frame(maxWidth: .infinity, alignment: .leading)
            .cardGround(28).environment(\.onCard, true)
            if let error { ErrorPill(text: error).transition(.opacity) }
            Text(T("Du kannst bei mehreren Firmen arbeiten. Jede sieht nur ihre eigenen Schichten.")).font(Typo.small).foregroundStyle(Palette.soft)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .sheet(isPresented: $adding, onDismiss: { Task { await load() } }) {
            AddFirmSheet(canFound: !hasOwn && !state.isDemo) { founding = true }.environmentObject(state).fittedSheet()
        }
        .sheet(isPresented: $founding, onDismiss: { Task { await load() } }) { OwnCompanySheet().environmentObject(state).fittedSheet() }
        .sheet(isPresented: $sharing) { FirmCodeSheet().environmentObject(state).fittedSheet() }
        .task { await load() }
    }

    /// Zweite Zeile: meine Rolle dort, bei einer Anstellung dazu die Ansprechperson.
    private func line(_ e: Workplace) -> String {
        let word = EmployerWords.role(e.role)
        guard e.role == "worker", let c = e.contactName, !c.isEmpty else { return word }
        return word + ", " + c
    }

    private func row(_ e: Workplace) -> some View {
        let active = e.active == true
        return Button { choose(e) } label: {
            HStack(spacing: 13) {
                FirmMark(name: e.name, logo: e.logoUrl, size: 44)
                VStack(alignment: .leading, spacing: 1) {
                    Text(e.name).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink)
                    Text(line(e)).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                }
                .lineLimit(1)
                Spacer(minLength: 8)
                if busy == e.id { ProgressView().tint(Palette.ink) }
                else if active {
                    HStack(spacing: 5) {
                        Image(systemName: "checkmark").font(.mark(13, .bold))
                        Text(T("Aktiv")).font(.pt(15, .semibold))
                    }
                    .foregroundStyle(Palette.live).fixedSize()
                } else if list.count > 1 {
                    // Grau: bei drei Firmen standen sonst zwei blaue Tasten untereinander.
                    Text(T("Wechseln")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph).fixedSize()
                        .padding(.horizontal, 14).frame(height: 36).background(Palette.smallKey, in: Capsule())
                }
            }
            .frame(minHeight: 58).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(active || busy != nil)
        .accessibilityLabel(e.name + ", " + line(e) + (active ? ", " + T("Aktiv") : ""))
        .accessibilityHint(active ? "" : T("Wechselt zu dieser Firma"))
    }

    /// Ein Weg unter der Liste: Zeichen und Wort wie die Zeilen in „Mehr".
    private func way(_ symbol: String, _ title: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 13) {
                Image(systemName: symbol).font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 44, height: 27).accessibilityHidden(true)
                Text(title).font(Typo.row).foregroundStyle(Palette.ink).lineLimit(1)
                Spacer(minLength: 0)
            }
            .frame(minHeight: 50).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(busy != nil)
    }

    private func load() async {
        // Erst der letzte Stand: ohne Netz stand hier „Firma beitreten", als gäbe es keine.
        if list.isEmpty, let c = state.api.cached(Reply.self, key: "employers") { list = c.employers ?? [] }
        if let r: Reply = try? await state.api.get("api/employers", cacheKey: "employers") { withAnimation(.schifta) { list = r.employers ?? [] } }
    }

    private func choose(_ e: Workplace) {
        guard e.active != true, busy == nil else { return }
        Haptics.tap()
        busy = e.id
        withAnimation(.schifta) { error = nil }
        Task {
            do {
                let r: Reply = try await state.api.request("POST", "api/employers", body: ["id": e.id])
                Haptics.notify(.success)
                withAnimation(.schifta) { list = r.employers ?? list }
                await state.reloadAccount()
            } catch {
                // Abgemeldet meldet sich an anderer Stelle; alles andere steht kurz hier.
                if !state.handle(error).isEmpty { withAnimation(.schifta) { self.error = JoinWords.short(error) }; Haptics.notify(.error) }
            }
            busy = nil
        }
    }
}

// MARK: - Mit Code beitreten

/// Eine Firma mit Code hinzufügen: sechs Felder, nichts sonst. Der Code der Leitung und die sechs Ziffern aus der Einladungs-Mail gelten
/// beide (M15). Nach dem sechsten Zeichen geht es von selbst los; stimmt etwas nicht, steht es in einer Zeile darunter.
struct AddFirmSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    /// „Eigene Firma gründen" anbieten (wer schon eine führt oder die Demo sieht, bekommt die Taste nicht).
    var canFound = false
    /// Öffnet das Blatt zum Gründen, nachdem dieses hier zu ist.
    var found: () -> Void = {}
    @State private var text: String
    @State private var busy = false
    @State private var error: String?
    @FocusState private var typing: Bool

    private struct Joined: Decodable { struct Firm: Decodable { var name: String? }; var company: Firm? }

    /// Für den Prüfstand: vorgefüllt, auf Wunsch mit Fehler.
    init(canFound: Bool = false, sample: String = "", sampleError: String? = nil, found: @escaping () -> Void = {}) {
        self.canFound = canFound
        self.found = found
        _text = State(initialValue: sample)
        _error = State(initialValue: sampleError)
    }

    private var letters: String { String(text.uppercased().filter { $0.isLetter || $0.isNumber }.prefix(6)) }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(T("Firma hinzufügen")).sheetTitle()
                    Text(T("Mit dem Code deiner Leitung.")).font(Typo.body).foregroundStyle(Palette.soft)
                }
                CodeBoxes(code: letters, active: typing, failed: error != nil, ground: Palette.surface)
                    .overlay {
                        // Das echte Feld liegt unsichtbar darüber: Tippen und Einsetzen gehen wie gewohnt.
                        TextField("", text: $text)
                            .textInputAutocapitalization(.characters).keyboardType(.asciiCapable).textContentType(.oneTimeCode)
                            .autocorrectionDisabled().focused($typing).submitLabel(.done).onSubmit { send() }
                            .foregroundStyle(.clear).tint(.clear)
                            .frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(Rectangle())
                            .accessibilityLabel(T("Code eingeben"))
                    }
                    .onChange(of: text) { old, _ in
                        let now = letters
                        if text != now { text = now; return }
                        if error != nil, !now.isEmpty, now.count < 6 || now != old { withAnimation(.schifta) { error = nil } }
                        if now.count > old.count { Haptics.select() }
                        if now.count == 6, now != old { send() }
                    }
                // Höchstens eine Zeile: der Fehler oder woher der Code kommt.
                if let error { ErrorPill(text: error).transition(.opacity) }
                else { Text(T("Sechs Zeichen, aus der Einladung oder von deiner Leitung.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 20)
        } foot: {
            BigButton(title: T("Beitreten"), busy: busy) { send() }.disabled(letters.count < 6)
            if canFound {
                QuietButton(title: T("Eigene Firma gründen")) { Haptics.tap(); dismiss(); DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { found() } }
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .sheetGround()
        .onAppear { if error == nil { DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { typing = true } } }
    }

    private func send() {
        let code = letters
        guard code.count == 6, !busy else { return }
        busy = true
        withAnimation(.schifta) { error = nil }
        Task {
            do {
                let _: Joined = try await state.api.request("POST", "api/company", body: ["action": "join", "code": code])
                Haptics.notify(.success)
                typing = false
                dismiss()
                await state.reloadAccount()
            } catch {
                if !state.handle(error).isEmpty {
                    withAnimation(.schifta) { self.error = JoinWords.short(error) }
                    Haptics.notify(.error)
                }
            }
            busy = false
        }
    }
}

// MARK: - Team-Code der Leitung

/// Der Code der eigenen Firma zum Weitergeben (nur für die Leitung): groß in sechs Feldern, kopieren oder teilen. Wer ihn eingibt,
/// tritt als Mitarbeit bei. Eine weitere Leitung kommt nie über den Code, sondern nur über eine Einladung an genau ihre Adresse;
/// die vergibt allein die Inhaberin (Regel am Server).
struct FirmCodeSheet: View {
    @EnvironmentObject private var state: AppState
    @State private var code: String
    @State private var failed = false
    @State private var shared: String?
    @State private var inviting: String?

    private struct Envelope: Decodable { struct Firm: Decodable { var inviteCode: String? }; var company: Firm? }
    private struct Share: Identifiable { let text: String; var id: String { text } }

    /// Für den Prüfstand: der Code steht schon da.
    init(sample: String = "") { _code = State(initialValue: sample) }

    private var firm: String { state.company?.company?.name ?? "" }
    private var owner: Bool { state.company?.isOwner == true }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(T("Team-Code")).sheetTitle()
                    Text(T("Wer ihn eingibt, gehört zu deinem Team.")).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                if failed, code.isEmpty {
                    LoadFailed { Task { await load() } }.padding(.vertical, 12)
                } else {
                    CodeBoxes(code: code, active: false, failed: false, ground: Palette.surface)
                        .redacted(reason: code.isEmpty ? .placeholder : [])
                        .accessibilityElement().accessibilityLabel(T("Team-Code") + " " + code.map(String.init).joined(separator: " "))
                    HStack(spacing: 8) {
                        key("doc.on.doc", T("Kopieren")) { UIPasteboard.general.string = code; Haptics.notify(.success); state.notice = T("Kopiert") }
                        key("square.and.arrow.up", T("Teilen")) { shared = T("Unser Team-Code bei Stundello: %@", code) }
                    }
                    .disabled(code.isEmpty)
                }
                VStack(alignment: .leading, spacing: 10) {
                    Text(T("Gezielt einladen")).sectionHead()
                    VStack(alignment: .leading, spacing: 2) {
                        way("person.badge.plus", T("Mitarbeit per E-Mail")) { inviting = "worker" }
                        // Admin-Zugang vergibt nur die Inhaberin, nie ein Code und nie ein offener Link.
                        if owner { way("person.2.badge.key", T("Weitere Leitung")) { inviting = "admin" } }
                    }
                    .padding(.horizontal, 16).padding(.vertical, 8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .cardGround(22).environment(\.onCard, true)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 24)
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround()
        .task { if code.isEmpty { await load() } }
        .sheet(item: Binding(get: { shared.map { Share(text: $0) } }, set: { if $0 == nil { shared = nil } })) { s in
            ShareSheet(items: [s.text]).presentationDetents([.medium, .large])
        }
        .sheet(item: Binding(get: { inviting.map { Share(text: $0) } }, set: { if $0 == nil { inviting = nil } })) { r in
            InviteSheet(role: r.text).environmentObject(state).schiftaSheet()
        }
    }

    private func key(_ symbol: String, _ title: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 7) {
                Image(systemName: symbol).font(.mark(14, .semibold))
                Text(title).font(.pt(15, .semibold)).lineLimit(1)
            }
            .foregroundStyle(Palette.ink).frame(maxWidth: .infinity).frame(height: 44).background(Palette.surface, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private func way(_ symbol: String, _ title: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 10) {
                Image(systemName: RowLabel.line(symbol: symbol, image: nil)).font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27).accessibilityHidden(true)
                Text(title).font(Typo.row).foregroundStyle(Palette.ink).lineLimit(1)
                Spacer(minLength: 0)
            }
            .frame(minHeight: 50).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func load() async {
        do {
            let r: Envelope = try await state.api.get("api/company")
            withAnimation(.schifta) { code = r.company?.inviteCode ?? ""; failed = (r.company?.inviteCode ?? "").isEmpty }
        } catch {
            if !state.handle(error).isEmpty { withAnimation(.schifta) { failed = true } }
        }
    }
}
