import SwiftUI

/// Anmeldung mit demselben Konto wie in der Web-App (Sitzungs-Cookie).
/// Darunter der ehrliche Vorschau-Einstieg ohne Konto (Beispiel-Daten).
struct LoginView: View {
    @EnvironmentObject private var state: AppState
    @State private var email = ""
    @State private var password = ""

    var body: some View {
        ScrollView {
            VStack(spacing: 28) {
                VStack(spacing: 16) {
                    LogoRing().frame(width: 84, height: 84)
                    Text("Anmelden")
                        .schiftaHeadline()
                        .foregroundStyle(SchiftaTheme.ink)
                }
                .padding(.top, 48)

                VStack(spacing: 12) {
                    TextField("E-Mail", text: $email)
                        .textContentType(.emailAddress)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .fieldStyle()
                    SecureField("Passwort", text: $password)
                        .textContentType(.password)
                        .fieldStyle()
                }

                SchiftaPrimaryButton(title: "Anmelden", isLoading: state.isBusy) {
                    Task { await state.login(email: email.trimmingCharacters(in: .whitespaces), password: password) }
                }
                .disabled(email.isEmpty || password.isEmpty)

                VStack(spacing: 14) {
                    Button {
                        state.enterPreview()
                    } label: {
                        Text("Vorschau ohne Konto ansehen")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(SchiftaTheme.ink)
                    }
                    Text("Noch kein Konto? Die Registrierung läuft in der Web-App.")
                        .schiftaCaption()
                        .foregroundStyle(SchiftaTheme.faint)
                        .multilineTextAlignment(.center)
                }
                .padding(.top, 6)
            }
            .padding(.horizontal, 24)
        }
        .background(SchiftaTheme.paper)
    }
}

private extension View {
    /// Eingabefeld im Schifta-System: Fill-Fläche, Composer-Radius, Haarlinie.
    func fieldStyle() -> some View {
        self
            .font(.system(size: 17))
            .padding(.horizontal, 18)
            .frame(height: 56)
            .background(SchiftaTheme.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(SchiftaTheme.line, lineWidth: 1)
            )
    }
}
