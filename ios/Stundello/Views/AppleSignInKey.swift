import AuthenticationServices
import CryptoKit
import SwiftUI

/// „Mit Apple anmelden“ (28.12.2026): Wer Google anbietet, muss das laut App-Store-Regel 4.8 gleichwertig dazustellen.
/// Die Taste kommt vom System, Apple schreibt Aussehen und Wortlaut vor. Der Server prüft das Token (`api/auth/native/apple`).
struct AppleSignInKey: View {
    struct Proof { let idToken: String; let code: String; let nonce: String; let name: String }
    let done: (Result<Proof, Error>) -> Void
    @Environment(\.colorScheme) private var scheme
    @State private var nonce = ""

    var body: some View {
        SignInWithAppleButton(.signIn) { request in
            nonce = Self.random()
            request.requestedScopes = [.fullName, .email]
            request.nonce = SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
        } onCompletion: { result in
            switch result {
            case .failure(let error):
                // Selbst abgebrochen: keine Meldung.
                if (error as? ASAuthorizationError)?.code != .canceled { done(.failure(Self.failed)) }
            case .success(let auth):
                guard let id = auth.credential as? ASAuthorizationAppleIDCredential,
                      let token = id.identityToken.flatMap({ String(data: $0, encoding: .utf8) }),
                      let code = id.authorizationCode.flatMap({ String(data: $0, encoding: .utf8) }) else { done(.failure(Self.failed)); return }
                // Den Namen gibt Apple nur beim allerersten Mal mit.
                let name = [id.fullName?.givenName, id.fullName?.familyName].compactMap { $0 }.joined(separator: " ")
                done(.success(Proof(idToken: token, code: code, nonce: nonce, name: name)))
            }
        }
        // Nirgendwo schwarze Tasten und keine Linien um Flächen: Apples weiße Fassung, im Hellen hebt ein weicher Schatten sie vom Grund ab.
        // (Die Fassung mit Kante zeigte in der Kapsel oben und unten schwarze Striche, Prüfstand 46.)
        .signInWithAppleButtonStyle(.white)
        .frame(maxWidth: .infinity).frame(height: 48).clipShape(Capsule())
        .shadow(color: .black.opacity(scheme == .dark ? 0 : 0.07), radius: 10, x: 0, y: 3)
    }

    private static var failed: APIError { .unauthorized(message: T("Die Anmeldung mit Apple hat nicht geklappt. Nimm kurz den Code per E-Mail.")) }

    private static func random() -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        return bytes.map { String(format: "%02x", $0) }.joined()
    }
}
