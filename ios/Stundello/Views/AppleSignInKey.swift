import AuthenticationServices
import CryptoKit
import SwiftUI

/// Eine flache Taste nur mit dem Zeichen des Anbieters. Apple und Google sehen gleich aus und sind gleich breit; antippbar ist sie etwas höher.
struct ProviderFace<C: View>: View {
    @Environment(\.colorScheme) private var scheme
    @ViewBuilder let mark: () -> C
    var body: some View {
        mark().frame(maxWidth: .infinity).frame(height: 40)
            .background(scheme == .dark ? Palette.fill : Color.white, in: Capsule())
            .shadow(color: .black.opacity(scheme == .dark ? 0 : 0.06), radius: 10, x: 0, y: 3)
            .padding(.vertical, 3).contentShape(Rectangle()).padding(.vertical, -3)
    }
}

struct AppleMark: View {
    var body: some View { Image(systemName: "apple.logo").font(.fixed(19, .medium)).foregroundStyle(Palette.ink).offset(y: -1) }
}

/// „Mit Apple anmelden“ (28.12.2026): Wer Google anbietet, muss das laut App-Store-Regel 4.8 gleichwertig dazustellen.
/// Nur mit dem Zeichen, wie es Apple für kleine Tasten erlaubt; das Blatt selbst kommt vom System. Der Server prüft das Token (`api/auth/native/apple`).
struct AppleSignInKey: View {
    struct Proof { let idToken: String; let code: String; let nonce: String; let name: String }
    /// Nimmt der Server die Anmeldung schon an? Wenn nicht, fragt das System gar nicht erst nach Face ID, und `notReady` sagt es.
    var ready: () -> Bool = { true }
    var notReady: () -> Void = {}
    let done: (Result<Proof, Error>) -> Void
    @Environment(\.authorizationController) private var controller
    @State private var busy = false

    var body: some View {
        Button { go() } label: {
            ProviderFace { AppleMark() }
        }
        .buttonStyle(PressStyle()).disabled(busy)
        .accessibilityLabel(T("Mit Apple anmelden"))
    }

    private func go() {
        guard !busy else { return }
        guard ready() else { Haptics.notify(.warning); notReady(); return }
        busy = true
        Haptics.tap()
        let nonce = Self.random()
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.fullName, .email]
        request.nonce = SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
        Task {
            defer { busy = false }
            do {
                guard case .appleID(let id) = try await controller.performRequest(request),
                      let token = id.identityToken.flatMap({ String(data: $0, encoding: .utf8) }),
                      let code = id.authorizationCode.flatMap({ String(data: $0, encoding: .utf8) }) else { done(.failure(Self.failed)); return }
                // Den Namen gibt Apple nur beim allerersten Mal mit.
                let name = [id.fullName?.givenName, id.fullName?.familyName].compactMap { $0 }.joined(separator: " ")
                done(.success(Proof(idToken: token, code: code, nonce: nonce, name: name)))
            } catch {
                // Selbst abgebrochen: keine Meldung.
                if (error as? ASAuthorizationError)?.code != .canceled { done(.failure(Self.failed)) }
            }
        }
    }

    private static var failed: APIError { .unauthorized(message: T("Die Anmeldung mit Apple hat nicht geklappt. Nimm kurz den Code per E-Mail.")) }

    private static func random() -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        return bytes.map { String(format: "%02x", $0) }.joined()
    }
}
