import QuickLook
import SwiftUI
import WebKit

// MARK: - Web-Bereich eingebettet

/// Öffnet einen Bereich der Web-App im selben Konto, ohne deren Kopf, Leiste und Seitenmenü.
/// Alles, was ein Browser sonst selbst macht, steht hier von Hand (Stefan, 16.12.2026, Durchgang
/// durch die Verwaltung): Rückfragen („Wirklich löschen?"), Dateien, fremde Links, Kamera und
/// Fehler beim Laden. Ohne das tut ein Tipp in der Web-Ansicht einfach nichts.
struct WebSectionView: View {
    let section: String?
    let tab: String?
    /// Gerät, das gleich offen sein soll.
    var device: String? = nil
    /// Unterseite der Leitung, zum Beispiel „firma".
    var view: String? = nil
    @StateObject private var model = WebSectionModel()

    var body: some View {
        SectionWeb(section: section, tab: tab, device: device, view: view, model: model)
            .opacity(model.ready && !model.failed ? 1 : 0)
            .overlay {
                if model.failed {
                    LoadFailed { model.retry() }.padding(.horizontal, Metrics.pagePadding)
                } else if !model.ready {
                    VStack { SkeletonCards(count: 3, height: 110); Spacer(minLength: 0) }
                        .padding(.horizontal, Metrics.pagePadding).padding(.top, 12).transition(.opacity)
                }
            }
            .animation(.easeOut(duration: 0.25), value: model.ready)
            .quickLookPreview($model.file)
    }
}

/// Wenn etwas nicht geladen werden konnte: sagen, dass es am Laden liegt, und noch einmal versuchen.
/// Nie „Noch keine Rechnungen" zeigen, nur weil das Netz weg war.
struct LoadFailed: View {
    let again: () -> Void
    var body: some View {
        VStack(spacing: 0) {
            Image(systemName: "wifi.slash").font(.mark(44, .bold)).foregroundStyle(Palette.faint).accessibilityHidden(true)
            Text(T("Das hat nicht geklappt")).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).multilineTextAlignment(.center).padding(.top, 20)
            Text(T("Keine Verbindung. Bitte prüfe dein Netz.")).font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center).padding(.top, 8)
            Button { Haptics.tap(); again() } label: {
                Text(T("Noch einmal")).font(Typo.strong).foregroundStyle(Palette.startGlyph)
                    .padding(.horizontal, 30).frame(minHeight: 54).background(Palette.action, in: Capsule())
            }
            .buttonStyle(PressStyle()).padding(.top, 24)
        }
        .frame(maxWidth: .infinity)
    }
}

@MainActor
final class WebSectionModel: ObservableObject {
    @Published var ready = false
    @Published var failed = false
    @Published var file: URL?
    weak var web: WKWebView?
    var start: URL?

    func retry() {
        failed = false; ready = false
        if let start { web?.load(URLRequest(url: start)) }
    }
}

private struct SectionWeb: UIViewRepresentable {
    let section: String?
    let tab: String?
    let device: String?
    let view: String?
    let model: WebSectionModel
    /// Die Web-Ansicht übernimmt immer hell oder dunkel der App.
    @Environment(\.colorScheme) private var scheme
    private var theme: String { scheme == .dark ? "dunkel" : "hell" }

    private var start: URL? {
        var c = URLComponents(url: AppConfig.baseURL.appendingPathComponent("app"), resolvingAgainstBaseURL: false)
        var q = [URLQueryItem(name: "embed", value: "1")]
        if let section { q.append(URLQueryItem(name: "section", value: section)) }
        if let tab { q.append(URLQueryItem(name: "tab", value: tab)) }
        if let view { q.append(URLQueryItem(name: "view", value: view)) }
        if let device, !device.isEmpty { q.append(URLQueryItem(name: "device", value: device)) }
        c?.queryItems = q
        return c?.url
    }

    func makeCoordinator() -> Coordinator { Coordinator(model: model) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        let js = "try{localStorage.setItem('schifta-theme','\(theme)')}catch(e){};document.documentElement.classList.add('embed');"
        config.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        context.coordinator.theme = theme
        model.web = web
        model.start = start

        let store = config.websiteDataStore.httpCookieStore
        let cookies = HTTPCookieStorage.shared.cookies(for: AppConfig.baseURL) ?? []
        let group = DispatchGroup()
        for c in cookies { group.enter(); store.setCookie(c) { group.leave() } }
        let target = start
        group.notify(queue: .main) { [weak web] in
            if let target { web?.load(URLRequest(url: target)) }
        }
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        guard context.coordinator.theme != theme else { return }
        context.coordinator.theme = theme
        web.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
        web.evaluateJavaScript("try{localStorage.setItem('schifta-theme','\(theme)')}catch(e){};window.dispatchEvent(new Event('schifta:theme-change'))", completionHandler: nil)
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
        let model: WebSectionModel
        var theme = ""
        private var targets: [ObjectIdentifier: URL] = [:]
        init(model: WebSectionModel) { self.model = model }

        private func ours(_ url: URL?) -> Bool { url?.host == AppConfig.baseURL.host }

        // MARK: Laden

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { model.ready = true }

        private func broke(_ error: Error) {
            let e = error as NSError
            // Abgebrochen oder zur Datei geworden ist kein Fehler.
            if e.code == NSURLErrorCancelled || (e.domain == "WebKitErrorDomain" && e.code == 102) { return }
            model.failed = true
        }
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { broke(error) }
        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { broke(error) }
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { model.retry() }

        // MARK: Links und Dateien

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard let url = navigationAction.request.url else { return .cancel }
            if navigationAction.shouldPerformDownload { return .download }
            // Karten im Rahmen dürfen fremd sein; die Seite selbst bleibt bei Schifta.
            guard let frame = navigationAction.targetFrame, frame.isMainFrame else { return .allow }
            let scheme = (url.scheme ?? "").lowercased()
            if ["mailto", "tel", "sms"].contains(scheme) || (scheme == "https" && !ours(url)) {
                _ = await UIApplication.shared.open(url)
                return .cancel
            }
            // Anmeldung abgelaufen: nie die Login-Seite der Website in der App zeigen.
            if ours(url), url.path.hasPrefix("/login") { model.failed = true; return .cancel }
            return .allow
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse) async -> WKNavigationResponsePolicy {
            let head = (navigationResponse.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")?.lowercased() ?? ""
            return !navigationResponse.canShowMIMEType || head.hasPrefix("attachment") ? .download : .allow
        }

        /// Links, die im Browser einen neuen Tab öffnen: Dateien von uns zeigt die App, alles andere Safari.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            guard let url = navigationAction.request.url else { return nil }
            if ours(url), url.path.hasPrefix("/api/") || url.path.hasPrefix("/uploads/") {
                webView.startDownload(using: navigationAction.request) { [weak self] d in d.delegate = self }
            } else if url.scheme == "data" || url.scheme == "blob" {
                webView.startDownload(using: navigationAction.request) { [weak self] d in d.delegate = self }
            } else if ["https", "mailto", "tel"].contains(url.scheme ?? "") {
                UIApplication.shared.open(url)
            }
            return nil
        }

        func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
        func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

        func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
            let dir = FileManager.default.temporaryDirectory.appendingPathComponent("web-" + UUID().uuidString, isDirectory: true)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let to = dir.appendingPathComponent(suggestedFilename.replacingOccurrences(of: "/", with: "-"))
            targets[ObjectIdentifier(download)] = to
            return to
        }
        func downloadDidFinish(_ download: WKDownload) { model.file = targets.removeValue(forKey: ObjectIdentifier(download)) }
        func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
            targets.removeValue(forKey: ObjectIdentifier(download))
            Task { _ = await ask(T("Die Datei konnte nicht geladen werden."), no: T("Schließen"), yes: nil) }
        }

        // MARK: Rückfragen

        private func ask(_ text: String, no: String, yes: String?) async -> Bool {
            var top = model.web?.window?.rootViewController
            while let next = top?.presentedViewController, !next.isBeingDismissed { top = next }
            guard let host = top else { return false }
            return await withCheckedContinuation { (done: CheckedContinuation<Bool, Never>) in
                let a = UIAlertController(title: text, message: nil, preferredStyle: .alert)
                a.addAction(UIAlertAction(title: no, style: .cancel) { _ in done.resume(returning: false) })
                if let yes { a.addAction(UIAlertAction(title: yes, style: .destructive) { _ in done.resume(returning: true) }) }
                host.present(a, animated: true)
            }
        }
        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
            _ = await ask(message, no: T("Verstanden"), yes: nil)
        }
        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
            await ask(message, no: T("Abbrechen"), yes: T("Ja"))
        }

        /// Das iPhone fragt selbst nach Kamera und Mikrofon; die Seite fragt nicht ein zweites Mal.
        func webView(_ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin, initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
            origin.host == AppConfig.baseURL.host ? .grant : .deny
        }
    }
}
