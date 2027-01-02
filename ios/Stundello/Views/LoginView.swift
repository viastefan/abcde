import SwiftUI

/// Anmelden mit E-Mail-Code (ohne Passwort). Für ein neues Konto fragt
/// der Server zusätzlich nach dem Namen.
struct LoginView: View {
    private enum Step {
        case email
        case code
        /// Neues Konto: der Code stimmt, es fehlt nur noch der Name. Eigene Seite in großer Schrift (E2).
        case name
    }

    private enum Field {
        case email
        case code
        case name
    }

    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var step: Step = .email
    @State private var email = ""
    @State private var code = ""
    @State private var name = ""
    @State private var loading = false
    @State private var error: String?
    @State private var hint: String?
    @FocusState private var focus: Field?
    /// Was der Server eingerichtet hat. Beide Tasten stehen immer da (`GoogleSignIn.marksAlways`), und wer tippt, bevor die Schlüssel
    /// da sind, liest das in einem Satz. Mit `marksAlways = false` zeigt der Bau für den App Store wieder nur, was wirklich anmeldet.
    @State private var ready = GoogleSignIn.Providers()
    /// Hat der Server schon geantwortet? Ohne Antwort (kein Netz) wird die Anmeldung einfach versucht.
    @State private var asked = false
    @State private var hasGoogle = GoogleSignIn.marksAlways || !AppConfig.isStoreBuild
    @State private var google = GoogleSignIn()
    @State private var hasApple = GoogleSignIn.marksAlways || !AppConfig.isStoreBuild
    /// Kennung der Mail mit dem Code und die Nachfrage, ob sie ankam (A3).
    @State private var ticket: String?
    @State private var watch: Task<Void, Never>?
    @State private var bounced = false

    /// Für den Prüfstand: gleich auf der Code-Seite.
    init(sample: String? = nil) {
        if let sample { _step = State(initialValue: .code); _email = State(initialValue: sample) }
    }

    private var cleanEmail: String { email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
    private var cleanCode: String { code.filter { $0.isNumber } }

    /// Die zuletzt benutzte Adresse, wenn die getippte ihr fast gleicht (ein oder zwei Zeichen anders). Ein fehlender Buchstabe schickte den
    /// Code ins Leere: „Ich kriege hier keine Mails mehr" (Stefan, 28.12.2026, 17:38).
    private var almost: String? {
        guard step == .email, cleanEmail.contains("@") else { return nil }
        if let last = UserDefaults.standard.string(forKey: "loginMail"), !last.isEmpty {
            if cleanEmail == last { return nil }
            let d = Self.distance(Array(cleanEmail), Array(last))
            if d >= 1 && d <= 2 { return last }
        }
        return Self.fixedDomain(cleanEmail)
    }

    /// Vertippte Anbieter (gmial.com, gmx.dee): nur ein Vorschlag, und nur, wenn die Endung fast eine der häufigen ist.
    private static let common = ["gmail.com", "googlemail.com", "gmx.de", "gmx.net", "gmx.at", "gmx.ch", "web.de", "t-online.de", "outlook.de", "outlook.com",
                                 "hotmail.com", "hotmail.de", "yahoo.de", "yahoo.com", "icloud.com", "freenet.de"]
    private static let known = Set(common + ["mail.com", "email.com", "ymail.com", "mail.de", "email.de", "gmx.com", "gmx.eu", "gmx.info", "me.com", "live.de", "live.com", "outlook.dk", "hotmail.dk", "yahoo.dk"])

    private static func fixedDomain(_ mail: String) -> String? {
        let parts = mail.split(separator: "@", omittingEmptySubsequences: false).map(String.init)
        guard parts.count == 2, !parts[0].isEmpty, let end = parts[1].split(separator: ".").last, parts[1].contains("."), end.count >= 2, !known.contains(parts[1]) else { return nil }
        let typed = Array(parts[1])
        let hit = common.first { slip(typed, Array($0)) }
        return hit.map { parts[0] + "@" + $0 }
    }

    /// Ein Zeichen anders oder zwei Nachbarn vertauscht.
    private static func slip(_ a: [Character], _ b: [Character]) -> Bool {
        if distance(a, b) == 1 { return true }
        guard a.count == b.count else { return false }
        let off = a.indices.filter { a[$0] != b[$0] }
        return off.count == 2 && off[1] == off[0] + 1 && a[off[0]] == b[off[1]] && a[off[1]] == b[off[0]]
    }

    /// Wie viele Zeichen man ändern müsste (Levenshtein), für kurze Adressen schnell genug.
    private static func distance(_ a: [Character], _ b: [Character]) -> Int {
        if abs(a.count - b.count) > 2 { return 9 }
        guard !a.isEmpty, !b.isEmpty else { return max(a.count, b.count) }
        var row = Array(0...b.count)
        for i in 1...a.count {
            var prev = row[0]
            row[0] = i
            for j in 1...b.count {
                let keep = row[j]
                row[j] = min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] == b[j - 1] ? 0 : 1))
                prev = keep
            }
        }
        return row[b.count]
    }

    private var canSubmit: Bool {
        switch step {
        case .email:
            return cleanEmail.contains("@") && cleanEmail.contains(".")
        case .code:
            return cleanCode.count == 6
        case .name:
            return name.trimmingCharacters(in: .whitespaces).count >= 2
        }
    }

    var body: some View {
        NavigationStack {
            // Wieder wie zuvor, links und oben beginnend (Stefan, 31.12.2026, 11:12: „Logik davor fand ich smoother").
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    // Das S liegt wie auf dem ersten Bildschirm im Grund; solange etwas lädt, wandert ein Licht darüber.
                    SunkIcon(name: "logo", size: 54, sweep: loading).id(loading).frame(width: 42, alignment: .leading)
                    .padding(.bottom, 4)
                    title

                    // Google links, Apple rechts daneben, ganz flach und nur mit Zeichen, direkt über dem E-Mail-Feld (Stefan, 01.01.2027, 12:05).
                    if step == .email, hasGoogle || hasApple {
                        HStack(spacing: 8) {
                            if hasGoogle {
                                Button { Haptics.tap(); viaWeb("google") } label: { ProviderFace { Image("brand-google").resizable().frame(width: 19, height: 19) } }
                                    .buttonStyle(PressStyle()).accessibilityLabel(T("Mit Google anmelden"))
                            }
                            if hasApple {
                                // Im Store das Blatt des Systems, im Testbau der Weg über den Browser: dort fehlt die Berechtigung von Apple.
                                if AppConfig.isStoreBuild { AppleSignInKey(ready: { !asked || ready.appleApp == true }, notReady: { notYet("apple") }, done: withApple) }
                                else {
                                    Button { Haptics.tap(); viaWeb("apple") } label: { ProviderFace { AppleMark() } }
                                        .buttonStyle(PressStyle()).accessibilityLabel(T("Mit Apple anmelden"))
                                }
                            }
                        }
                        .disabled(loading)
                        .padding(.bottom, -8)
                    }
                    field

                    if let almost {
                        Button { Haptics.select(); email = almost } label: {
                            (Text(T("Meinst du")) + Text(verbatim: " ") + Text(verbatim: almost).foregroundColor(Palette.link) + Text(verbatim: "?"))
                                .font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
                                .frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .transition(.opacity)
                    }
                    message

                    PrimaryButton(
                        title: step == .email ? T("Code senden") : step == .name ? T("Weiter") : T("Anmelden"),
                        isLoading: loading,
                        isEnabled: canSubmit
                    ) { submit() }
                    .padding(.top, 4)

                    if step != .email {
                        HStack(spacing: 24) {
                            if step == .code { Button(T("Neuen Code senden")) { resend() } }
                            Button(T("Andere E-Mail")) { otherMail() }
                        }
                        .font(.pt(15, .semibold))
                        .foregroundStyle(Palette.ink)
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .frame(minHeight: 44)
                        .disabled(loading)
                    }

                    LegalNote()
                    .padding(.top, 10)
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 12)
                .padding(.bottom, 32)
            }
            .scrollDismissesKeyboard(.interactively)
            .scrollContentBackground(.hidden)
            .containerBackground(.clear, for: .navigation)
            .toolbar {
                HeadItem(.topBarTrailing) {
                    Button {
                        dismiss()
                    } label: {
                        HeadIcon("xmark")
                    }
                    .accessibilityLabel(T("Schließen"))
                }
            }
            .task {
                if let p: GoogleSignIn.Providers = try? await state.api.get("api/auth/providers") { ready = p; asked = true }
                if AppConfig.isStoreBuild, !GoogleSignIn.marksAlways {
                    // Im App Store nie Google ohne Apple (Regel 4.8).
                    withAnimation(.schifta) { hasApple = ready.appleApp == true; hasGoogle = hasApple && ready.google == true }
                }
                if !hasGoogle, !hasApple { focus = .email }
            }
            .onDisappear { watch?.cancel() }
        }
    }

    @ViewBuilder private var title: some View {
        if step == .email {
            // Zwei Zeilen, links, so groß wie die Begrüßung auf „Heute" (Stefan, 26.12.2026, 12:42 und 01.01.2027, 12:07: „nur 2 Zeilen").
            VStack(alignment: .leading, spacing: 1) {
                Text(T("Anmelden")).foregroundStyle(Palette.ink)
                Text(T("Ganz ohne Passwort.")).foregroundStyle(Palette.soft)
            }
            .font(.pt(29, .heavy)).tracking(-0.9).lineLimit(1).minimumScaleFactor(0.7)
        } else if step == .name {
            VStack(alignment: .leading, spacing: 6) {
                Text(T("Wie heißt du?")).font(.pt(29, .heavy)).tracking(-0.9).foregroundStyle(Palette.ink)
                Text(T("So sieht dich dein Team.")).font(Typo.body).foregroundStyle(Palette.soft)
            }
        } else {
            // Zwei Zeilen: was zu tun ist und wohin der Code ging (Stefan, 01.01.2027, 12:07).
            VStack(alignment: .leading, spacing: 4) {
                Text(T("Code eingeben"))
                    .font(.pt(29, .heavy)).tracking(-0.9).foregroundStyle(Palette.ink)
                Text("\(Text(T("Gesendet an")).foregroundStyle(Palette.soft)) \(Text(verbatim: cleanEmail).foregroundStyle(Palette.ink))")
                    .font(Typo.strong).lineLimit(1).minimumScaleFactor(0.7)
            }
        }
    }

    @ViewBuilder private var field: some View {
        if step == .email {
            TextField(T("E-Mail"), text: $email, prompt: Text(T("E-Mail")).foregroundStyle(Palette.soft))
                .keyboardType(.emailAddress)
                .textContentType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.send)
                .focused($focus, equals: .email)
                .onSubmit { submit() }
                .fieldStyle()
        } else if step == .name {
            // Der eigene Name steht so groß da wie Land und Geburtsdatum in der Einrichtung, ohne Kasten drumherum.
            TextField(T("Dein Name"), text: $name, prompt: Text(T("Dein Name")).foregroundStyle(Palette.faint))
                .font(.fixed(40, .heavy)).tracking(-1.2).foregroundStyle(Palette.ink)
                .lineLimit(1).minimumScaleFactor(0.5)
                .textContentType(.name)
                .textInputAutocapitalization(.words)
                .autocorrectionDisabled()
                .submitLabel(.done)
                .focused($focus, equals: .name)
                .onSubmit { submit() }
                .frame(minHeight: 64)
        } else {
            CodeBoxes(code: cleanCode, active: focus == .code, failed: error != nil)
                .overlay {
                    // Das echte Feld liegt unsichtbar darüber: Tippen, Einsetzen
                    // und der Code-Vorschlag aus der Mail funktionieren wie gewohnt.
                    TextField("", text: $code)
                        .keyboardType(.numberPad)
                        .textContentType(.oneTimeCode)
                        .focused($focus, equals: .code)
                        .foregroundStyle(.clear)
                        .tint(.clear)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .contentShape(Rectangle())
                        .accessibilityLabel(T("Code"))
                }
                .onChange(of: code) { old, new in
                    let digits = String(new.filter(\.isNumber).prefix(6))
                    if digits != new { code = digits; return }
                    if error != nil, !digits.isEmpty { error = nil }
                    if digits.count > old.count { Haptics.select() }
                    // Sechs Ziffern: gleich anmelden.
                    if digits.count == 6 { submit() }
                }
        }
    }

    /// Höchstens eine Meldung auf einmal: die Mail kam zurück, ein Fehler oder ein Hinweis.
    @ViewBuilder private var message: some View {
        if bounced, step == .code {
            ErrorBox(text: T("An diese Adresse kommt keine Mail an. Schau, ob sie richtig geschrieben ist."), key: T("Adresse ändern")) { otherMail() }
                .transition(.opacity)
        } else if let error {
            ErrorBox(text: error)
        } else if let hint {
            Text(hint)
                .font(Typo.small)
                .foregroundStyle(Palette.soft)
        }
    }

    /// Zurück zur Adresse; was schon getippt ist, bleibt zum Verbessern stehen.
    private func otherMail() {
        watch?.cancel()
        bounced = false
        code = ""
        error = nil
        hint = nil
        withAnimation(.schifta) { step = .email }
        focus = .email
    }

    /// Kam die Mail zurück, sagt es die Seite (Stefan, 28.12.2026, 17:38: der Code ging an eine vertippte Adresse). Höchstens drei Nachfragen.
    private func watchMail() {
        watch?.cancel()
        bounced = false
        guard let ticket else { return }
        let mail = cleanEmail
        watch = Task {
            for wait in [6, 12, 25] {
                try? await Task.sleep(for: .seconds(wait))
                guard !Task.isCancelled, step == .code else { return }
                let now = await state.codeMailState(email: mail, ticket: ticket)
                guard !Task.isCancelled, step == .code else { return }
                if now == "unzustellbar" {
                    Haptics.notify(.warning)
                    withAnimation(.schifta) { bounced = true }
                    return
                }
                if now != "unterwegs" { return }
            }
        }
    }

    /// Der Server antwortet deutsch und lang. Hier steht dasselbe kurz und in der Sprache der Person.
    private func say(_ e: APIError) -> String {
        switch e.reason {
        case "wrong":
            let words = e.localizedDescription.split(separator: " ").map(String.init)
            var tries: Int?
            if let i = words.firstIndex(of: "Noch"), i + 1 < words.count { tries = Int(words[i + 1]) }
            guard let left = tries else { return T("Dieser Code stimmt nicht.") }
            return T("Dieser Code stimmt nicht.") + " " + (left == 1 ? T("Noch ein Versuch.") : T("Noch %d Versuche.", left))
        case "expired": return T("Der Code galt fünf Minuten und ist abgelaufen. Hol dir einen neuen.")
        case "none": return T("Dieser Code gilt nicht mehr. Hol dir einen neuen.")
        case "locked": return T("Zu viele Versuche. Warte zehn Minuten, dann geht es mit einem neuen Code weiter.")
        case "rate": return T("Das waren viele Codes in kurzer Zeit. Nimm den neuesten oder versuch es später noch einmal.")
        case "email": return T("Diese Adresse stimmt nicht. Schau noch einmal drüber.")
        case "invite-code": return T("Das ist der Code aus deiner Einladung. Zum Anmelden nimm den Code aus der Mail „Dein Anmelde-Code“.")
        default: return e.localizedDescription
        }
    }

    private func withApple(_ result: Result<AppleSignInKey.Proof, Error>) {
        guard !loading else { return }
        error = nil
        switch result {
        case .failure(let e): error = e.localizedDescription
        case .success(let proof):
            loading = true
            Task {
                do { try await state.signInApple(proof) } catch { self.error = error.localizedDescription }
                loading = false
            }
        }
    }

    /// Der Anbieter ist auf dem Server noch nicht eingerichtet: ein Satz statt einer Taste, die nichts tut.
    private func notYet(_ provider: String) {
        withAnimation(.schifta) { error = T(provider == "google" ? "Google ist noch nicht freigeschaltet. Nimm kurz den Code per E-Mail." : "Apple ist noch nicht freigeschaltet. Nimm kurz den Code per E-Mail.") }
    }

    /// Google und Apple über das sichere Browser-Fenster des Systems.
    private func viaWeb(_ provider: String) {
        guard !loading else { return }
        error = nil
        // Hat der Server geantwortet und den Anbieter nicht gemeldet, steht das gleich da. Ohne Antwort wird es versucht.
        guard !asked || (provider == "google" ? ready.google == true : ready.apple == true) else {
            Haptics.notify(.warning)
            notYet(provider)
            return
        }
        loading = true
        Task {
            do { try await state.signInWeb(google, provider: provider) }
            catch is GoogleSignIn.Cancelled {}
            catch { self.error = error.localizedDescription }
            loading = false
        }
    }

    private func submit() {
        guard canSubmit, !loading else { return }
        loading = true
        error = nil
        Task {
            do {
                switch step {
                case .email:
                    ticket = try await state.requestCode(email: cleanEmail)
                    withAnimation(.schifta) { step = .code }
                    hint = nil
                    focus = .code
                    watchMail()
                case .code, .name:
                    try await state.verifyCode(email: cleanEmail, code: cleanCode, name: step == .name ? name : "")
                    watch?.cancel()
                    UserDefaults.standard.set(cleanEmail, forKey: "loginMail")
                }
            } catch let apiError as APIError {
                if apiError.reason == "name" {
                    // Der Code stimmt, das Konto ist neu.
                    watch?.cancel()
                    hint = nil
                    withAnimation(.schifta) { step = .name }
                    focus = .name
                } else {
                    // Beim Namen zu lange überlegt: der Code gilt nicht mehr, also zurück zur Code-Seite.
                    if step == .name, let r = apiError.reason, ["wrong", "expired", "none", "locked"].contains(r) {
                        withAnimation(.schifta) { step = .code }
                        code = ""
                        focus = .code
                    }
                    error = say(apiError)
                    Haptics.notify(.warning)
                }
            } catch {
                self.error = error.localizedDescription
            }
            loading = false
        }
    }

    private func resend() {
        guard !loading else { return }
        loading = true
        error = nil
        Task {
            do {
                ticket = try await state.requestCode(email: cleanEmail)
                code = ""
                hint = T("Ein neuer Code ist unterwegs.")
                focus = .code
                watchMail()
            } catch {
                self.error = (error as? APIError).map { say($0) } ?? error.localizedDescription
            }
            loading = false
        }
    }
}

/// Fehler im ruhigen Kasten in 10 % Rot, auf Wunsch mit einer kleinen Taste für den nächsten Schritt.
struct ErrorBox: View {
    let text: String
    var key: String? = nil
    var go: () -> Void = {}

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(text).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
            if let key {
                Button { Haptics.tap(); go() } label: {
                    Text(key).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 16).frame(minHeight: 38).background(Palette.lift, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading).padding(16)
        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

/// Sechs ruhige Felder für den Code, wie auf der Website. Das nächste Feld
/// ist neutral hervorgehoben, ein falscher Code färbt alle leise rot. Auch für den Code der Leitung (Buchstaben und Ziffern).
struct CodeBoxes: View {
    let code: String
    let active: Bool
    let failed: Bool
    /// Auf einer weißen Karte wären weiße Felder unsichtbar: dort grau.
    var ground: Color = Palette.lift

    var body: some View {
        let digits = Array(code)
        HStack(spacing: 8) {
            // Sechs gleich breite Felder ohne Rahmen; das nächste ist etwas dunkler, ohne Farbe (Stefan, 30.12.2026).
            ForEach(0..<6, id: \.self) { i in
                let next = active && !failed && i == min(digits.count, 5)
                let filled = i < digits.count
                // Zwei Dreiergruppen wie in der Mail: 123 456.
                if i == 3 { Color.clear.frame(width: 2, height: 1) }
                Text(filled ? String(digits[i]) : "")
                    .font(.pt(28, .heavy))
                    .monospacedDigit()
                    .foregroundStyle(failed ? Palette.danger : Palette.ink)
                    .frame(maxWidth: .infinity, minHeight: 62)
                    .background(ground, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                    .overlay { if failed || next { RoundedRectangle(cornerRadius: 20, style: .continuous).fill(failed ? Palette.danger.opacity(0.10) : Palette.ink.opacity(0.08)) } }
            }
        }
        .animation(.schifta, value: code)
        .animation(.schifta, value: failed)
        .accessibilityHidden(true)
    }
}
