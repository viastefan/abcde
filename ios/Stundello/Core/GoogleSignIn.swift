import AuthenticationServices
import CryptoKit
import SwiftUI

/// Anmelden mit Google (im Testbau auch Apple) über das sichere Browser-Fenster des Systems. Zurück kommt
/// ein Einmal-Code, den nur diese App einlösen kann (Schlüssel bleibt hier).
@MainActor
final class GoogleSignIn: NSObject, ASWebAuthenticationPresentationContextProviding {
    private var session: ASWebAuthenticationSession?

    /// `apple` ist der Weg über den Browser, `appleApp` das Blatt des Systems.
    struct Providers: Decodable { var google: Bool?; var apple: Bool?; var appleApp: Bool? }

    /// Google und Apple stehen immer nebeneinander über dem E-Mail-Feld, in jedem Bau (Stefan, 02.01.2027: „Warum noch nicht drin?").
    /// Bis dahin blendete der Bau für TestFlight und App Store beide aus, solange der Server sie nicht meldete, und der meldet sie erst,
    /// wenn die Schlüssel in Vercel stehen. Jetzt sagt ein Tipp in einem Satz, dass es noch nicht freigeschaltet ist, statt dass nichts da ist.
    /// Auf `false` gilt wieder die alte Regel: nur zeigen, was der Server annimmt. Vor der Einreichung im App Store müssen die Schlüssel
    /// stehen oder dieser Wert auf `false`: eine Anmelde-Taste, die nur eine Meldung zeigt, kann die Prüfung beanstanden.
    nonisolated static let marksAlways = true
    struct Cancelled: Error {}

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.flatMap(\.windows).first(where: \.isKeyWindow) ?? ASPresentationAnchor()
    }

    /// Liefert Code und Schlüssel für `POST /api/auth/native`.
    func run(_ provider: String = "google") async throws -> (code: String, verifier: String) {
        var bytes = [UInt8](repeating: 0, count: 32)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        let verifier = Self.base64url(Data(bytes))
        let challenge = Self.base64url(Data(SHA256.hash(data: Data(verifier.utf8))))
        var parts = URLComponents(url: AppConfig.baseURL.appendingPathComponent("api/auth/oauth/" + provider), resolvingAgainstBaseURL: false)
        parts?.queryItems = [URLQueryItem(name: "from", value: "app"), URLQueryItem(name: "ch", value: challenge)]
        guard let url = parts?.url else { throw Cancelled() }
        let back: URL = try await withCheckedThrowingContinuation { done in
            let s = ASWebAuthenticationSession(url: url, callbackURLScheme: "schifta") { result, _ in
                if let result { done.resume(returning: result) } else { done.resume(throwing: Cancelled()) }
            }
            s.presentationContextProvider = self
            s.prefersEphemeralWebBrowserSession = false
            session = s
            if !s.start() { done.resume(throwing: Cancelled()) }
        }
        let items = URLComponents(url: back, resolvingAgainstBaseURL: false)?.queryItems ?? []
        guard let code = items.first(where: { $0.name == "code" })?.value else {
            throw APIError.unauthorized(message: T(provider == "apple" ? "Die Anmeldung mit Apple hat nicht geklappt. Nimm kurz den Code per E-Mail." : "Die Anmeldung mit Google hat nicht geklappt. Nimm kurz den Code per E-Mail."))
        }
        return (code, verifier)
    }

    private static func base64url(_ d: Data) -> String {
        d.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}
