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

    private var cleanEmail: String { email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
    private var cleanCode: String { code.filter { $0.isNumber } }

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
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    // Das S begleitet die Anmeldung und malt sich neu, solange etwas lädt.
                    Group {
                        if loading { LogoLoader(height: 58) } else { LogoMark(height: 58) }
                    }
                    .frame(height: 62)
                    .padding(.bottom, 6)
                    (Text((step == .email ? T("Mit E-Mail anmelden") : T("Code eingeben")) + ". ").foregroundStyle(Palette.ink)
                        + Text(step == .email ? T("Wir schicken dir einen Code, ganz ohne Passwort.") : T("Der Code ist unterwegs an %@.", cleanEmail)).foregroundStyle(Palette.soft))
                        .font(.pt(34, .heavy))
                        .tracking(-1.1)
                        .fixedSize(horizontal: false, vertical: true)

                    if step == .email, hasGoogle {
                        Button { withGoogle() } label: {
                            HStack(spacing: 11) {
                                Image("brand-google").resizable().frame(width: 22, height: 22)
                                Text(T("Mit Google anmelden")).font(Typo.strong).foregroundStyle(Palette.ink)
                            }
                            .frame(maxWidth: .infinity, minHeight: 60).background(Palette.fill, in: Capsule())
                        }
                        .buttonStyle(PressStyle()).disabled(loading)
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

                    if let error {
                        Text(error)
                            .font(Typo.small.weight(.semibold))
                            .foregroundStyle(Palette.danger)
                    } else if let hint {
                        Text(hint)
                            .font(Typo.small)
                            .foregroundStyle(Palette.soft)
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
                        .font(Typo.small.weight(.semibold))
                        .foregroundStyle(Palette.ink)
                        .disabled(loading)
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        Text(T("Mit der Anmeldung gelten unsere Hinweise zum Datenschutz."))
                            .font(Typo.small)
                            .foregroundStyle(Palette.soft)
                        Link(T("Datenschutz lesen"), destination: AppConfig.privacyURL)
                            .font(Typo.small.weight(.semibold))
                            .foregroundStyle(Palette.primary)
                    }
                    .padding(.top, 10)
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 12)
                .padding(.bottom, 32)
            }
            .scrollDismissesKeyboard(.interactively)
            .scrollContentBackground(.hidden)
            .background(Verlauf(veil: 0.55))
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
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
                withAnimation(.schifta) { hasGoogle = p?.google == true }
                if !hasGoogle { focus = .email }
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
/// ist hervorgehoben, ein falscher Code färbt alle leise rot.
private struct CodeBoxes: View {
    let code: String
    let active: Bool
    let failed: Bool

    var body: some View {
        let digits = Array(code)
        HStack(spacing: 8) {
            ForEach(0..<6, id: \.self) { i in
                let next = active && i == min(digits.count, 5)
                Text(i < digits.count ? String(digits[i]) : "")
                    .font(.pt(26, .heavy))
                    .monospacedDigit()
                    .foregroundStyle(failed ? Palette.danger : Palette.ink)
                    .frame(maxWidth: .infinity, minHeight: 64)
                    .background(failed ? Palette.danger.opacity(0.08) : Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay {
                        RoundedRectangle(cornerRadius: 22, style: .continuous)
                            .strokeBorder(Palette.ink, lineWidth: next && !failed ? 2 : 0)
                    }
            }
        }
        .animation(.schifta, value: code)
        .animation(.schifta, value: failed)
        .accessibilityHidden(true)
    }
}
