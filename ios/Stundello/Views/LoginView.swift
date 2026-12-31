import SwiftUI

/// Anmelden mit E-Mail-Code (ohne Passwort). Für ein neues Konto fragt
/// der Server zusätzlich nach dem Namen.
struct LoginView: View {
    private enum Step {
        case email
        case code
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
    @State private var needName = false
    @State private var loading = false
    @State private var error: String?
    @State private var hint: String?
    @FocusState private var focus: Field?
    /// Nur wenn der Server Google wirklich eingerichtet hat.
    @State private var hasGoogle = false
    @State private var google = GoogleSignIn()
    @State private var hasApple = false

    private var cleanEmail: String { email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
    private var cleanCode: String { code.filter { $0.isNumber } }

    /// Die zuletzt benutzte Adresse, wenn die getippte ihr fast gleicht (ein oder zwei Zeichen anders). Ein fehlender Buchstabe schickte den
    /// Code ins Leere: „Ich kriege hier keine Mails mehr" (Stefan, 28.12.2026, 17:38).
    private var almost: String? {
        guard step == .email, let last = UserDefaults.standard.string(forKey: "loginMail"), !last.isEmpty,
              cleanEmail.contains("@"), cleanEmail != last else { return nil }
        let d = Self.distance(Array(cleanEmail), Array(last))
        return d >= 1 && d <= 2 ? last : nil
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
            return cleanCode.count == 6 && (!needName || !name.trimmingCharacters(in: .whitespaces).isEmpty)
        }
    }

    var body: some View {
        NavigationStack {
            // Kleiner und mittig (Stefan, 31.12.2026, 05:41): eine schmale Spalte in der Mitte des Bildschirms, Titel und Zeichen mittig.
            GeometryReader { room in
            ScrollView {
                VStack(alignment: .center, spacing: 14) {
                    // Das S liegt wie auf dem ersten Bildschirm im Grund; solange etwas lädt, wandert ein Licht darüber.
                    SunkIcon(name: "logo", size: 46, sweep: loading).id(loading)
                    .padding(.bottom, 2)
                    if step == .email {
                        Text("\(Text(T("Mit E-Mail anmelden") + ". ").foregroundStyle(Palette.ink))\(Text(T("Wir schicken dir einen Code, ganz ohne Passwort.")).foregroundStyle(Palette.soft))")
                            .font(.pt(23, .heavy))
                            .tracking(-0.6)
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                    } else {
                        // Kurze Überschrift, die Adresse steht klein und ganz in einer Zeile (Stefan, 17.12.2026, 21:45 Uhr).
                        VStack(alignment: .center, spacing: 8) {
                            Text(T("Code eingeben"))
                                .font(.pt(23, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink)
                            Text(T("Wir haben dir einen 6-stelligen Code geschickt an"))
                                .font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                                .fixedSize(horizontal: false, vertical: true)
                            Text(cleanEmail)
                                .font(Typo.strong).foregroundStyle(Palette.ink)
                                .lineLimit(1).minimumScaleFactor(0.8)
                        }
                    }

                    if step == .email, hasApple {
                        AppleSignInKey(done: withApple).disabled(loading)
                    }
                    if step == .email, hasGoogle {
                        Button { withGoogle() } label: {
                            HStack(spacing: 11) {
                                Image("brand-google").resizable().frame(width: 22, height: 22)
                                Text(T("Mit Google anmelden")).font(Typo.strong).foregroundStyle(Palette.ink)
                            }
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                        }
                        .buttonStyle(PressStyle()).disabled(loading)
                    }
                    if step == .email, hasGoogle || hasApple {
                        Text(T("oder mit E-Mail")).font(Typo.small).foregroundStyle(Palette.soft).frame(maxWidth: .infinity)
                    }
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
                                if error != nil { error = nil }
                                if digits.count > old.count { Haptics.select() }
                                // Sechs Ziffern: gleich anmelden.
                                if digits.count == 6, !needName { submit() }
                            }
                        if needName {
                            TextField(T("Dein Name"), text: $name, prompt: Text(T("Dein Name")).foregroundStyle(Palette.soft))
                                .textContentType(.name)
                                .submitLabel(.done)
                                .focused($focus, equals: .name)
                                .onSubmit { submit() }
                                .fieldStyle()
                        }
                    }

                    if let almost {
                        Button { Haptics.select(); email = almost } label: {
                            (Text(T("Meinst du")) + Text(verbatim: " ") + Text(verbatim: almost).foregroundColor(Palette.link) + Text(verbatim: "?"))
                                .font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
                                .frame(maxWidth: .infinity, alignment: .center).contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .transition(.opacity)
                    }
                    if let error {
                        Text(error)
                            .font(.pt(15, .semibold))
                            .foregroundStyle(Palette.danger).multilineTextAlignment(.center)
                    } else if let hint {
                        Text(hint)
                            .font(Typo.small)
                            .foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                    }

                    PrimaryButton(
                        title: step == .email ? T("Code senden") : T("Anmelden"),
                        isLoading: loading,
                        isEnabled: canSubmit
                    ) { submit() }
                    .padding(.top, 4)

                    if step == .code {
                        HStack(spacing: 24) {
                            Button(T("Neuen Code senden")) { resend() }
                            Button(T("Andere E-Mail")) {
                                step = .email
                                code = ""
                                needName = false
                                error = nil
                                hint = nil
                                focus = .email
                            }
                        }
                        .font(.pt(15, .semibold))
                        .foregroundStyle(Palette.ink)
                        .disabled(loading)
                    }

                    LegalNote().multilineTextAlignment(.center)
                    .padding(.top, 8)
                }
                .frame(maxWidth: 360)
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.vertical, 20)
                .frame(maxWidth: .infinity, minHeight: room.size.height, alignment: .center)
            }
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
                let p: GoogleSignIn.Providers? = try? await state.api.get("api/auth/providers")
                var apple = AppConfig.isStoreBuild && p?.appleApp == true
                #if DEBUG
                if Szenen.aktiv != nil { apple = true }
                #endif
                // Im App Store nie Google ohne Apple (Regel 4.8).
                let googleToo = p?.google == true && (apple || !AppConfig.isStoreBuild)
                withAnimation(.schifta) { hasApple = apple; hasGoogle = googleToo }
                if !hasGoogle, !hasApple { focus = .email }
            }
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

    private func withGoogle() {
        guard !loading else { return }
        loading = true
        error = nil
        Task {
            do { try await state.signInGoogle(google) }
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
                    try await state.requestCode(email: cleanEmail)
                    step = .code
                    hint = nil
                    focus = .code
                case .code:
                    try await state.verifyCode(email: cleanEmail, code: cleanCode, name: name)
                    UserDefaults.standard.set(cleanEmail, forKey: "loginMail")
                }
            } catch let apiError as APIError {
                if apiError.reason == "name" {
                    needName = true
                    hint = apiError.localizedDescription
                    focus = .name
                } else {
                    error = apiError.localizedDescription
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
                try await state.requestCode(email: cleanEmail)
                code = ""
                hint = T("Ein neuer Code ist unterwegs.")
            } catch {
                self.error = error.localizedDescription
            }
            loading = false
        }
    }
}

/// Sechs ruhige Felder für den Code, wie auf der Website. Das nächste Feld
/// ist neutral hervorgehoben, ein falscher Code färbt alle leise rot.
private struct CodeBoxes: View {
    let code: String
    let active: Bool
    let failed: Bool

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
                    .background(Palette.lift, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                    .overlay { if failed || next { RoundedRectangle(cornerRadius: 20, style: .continuous).fill(failed ? Palette.danger.opacity(0.10) : Palette.ink.opacity(0.08)) } }
            }
        }
        .animation(.schifta, value: code)
        .animation(.schifta, value: failed)
        .accessibilityHidden(true)
    }
}
