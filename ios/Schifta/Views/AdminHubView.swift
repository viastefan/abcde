import SwiftUI
import WebKit

// MARK: - Web-Bereich eingebettet

/// Öffnet einen Bereich der echten Web-App im selben Konto (Sitzungs-Cookie wird
/// übernommen), ohne deren Kopf, Leiste und Seitenmenü. So steht jede Funktion der
/// Leitung in der App, auch die, die noch keine eigene native Ansicht hat.
struct WebSectionView: UIViewRepresentable {
    let section: String?
    let tab: String?
    /// Gerät, das gleich offen sein soll.
    var device: String? = nil
    /// Die Web-Ansicht übernimmt immer hell oder dunkel der App (Stefan, 15.12.2026:
    /// helle App mit schwarzem Kasten darin).
    @Environment(\.colorScheme) private var scheme
    private var theme: String { scheme == .dark ? "dunkel" : "hell" }

    func makeCoordinator() -> Coordinator { Coordinator(section: section, tab: tab, device: device) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        let css = """
        html.embed .glass-header, html.embed .fbar, html.embed aside, html.embed .live-pill { display: none !important; }
        html.embed body { padding-top: 0 !important; }
        """
        let js = "try{localStorage.setItem('schifta-theme','\(theme)')}catch(e){};document.documentElement.classList.add('embed');var s=document.createElement('style');s.textContent=`\(css)`;(document.head||document.documentElement).appendChild(s);"
        config.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
        context.coordinator.theme = theme
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        web.navigationDelegate = context.coordinator
        context.coordinator.web = web

        let store = config.websiteDataStore.httpCookieStore
        let cookies = HTTPCookieStorage.shared.cookies(for: AppConfig.baseURL) ?? []
        let group = DispatchGroup()
        for c in cookies { group.enter(); store.setCookie(c) { group.leave() } }
        group.notify(queue: .main) {
            var comps = URLComponents(url: AppConfig.baseURL.appendingPathComponent("app"), resolvingAgainstBaseURL: false)
            comps?.queryItems = [URLQueryItem(name: "embed", value: "1")]
            if let url = comps?.url { web.load(URLRequest(url: url)) }
        }
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        guard context.coordinator.theme != theme else { return }
        context.coordinator.theme = theme
        web.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
        web.evaluateJavaScript("try{localStorage.setItem('schifta-theme','\(theme)')}catch(e){};window.dispatchEvent(new Event('schifta:theme-change'))", completionHandler: nil)
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        let section: String?
        let tab: String?
        let device: String?
        weak var web: WKWebView?
        var theme = ""
        init(section: String?, tab: String?, device: String?) { self.section = section; self.tab = tab; self.device = device }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            let detail = section != nil ? "{section:'\(section!)'}" : "{tab:'\(tab ?? "home")'}"
            let id = String((device ?? "").filter { $0.isLetter || $0.isNumber || $0 == "-" })
            let open = id.isEmpty ? "" : "sessionStorage.setItem('schifta:device','" + id + "');"
            // Warten, bis die Web-App gestartet ist, dann das Ziel einmal öffnen.
            let js = """
            (function(){var n=0;var t=setInterval(function(){n++;
              if(document.querySelector('.glass-header')||n>40){clearInterval(t);
                \(open)
                window.dispatchEvent(new CustomEvent('schifta:go',{detail:\(detail)}));}
            },250);})();
            """
            webView.evaluateJavaScript(js, completionHandler: nil)
        }
    }
}

// MARK: - Verwaltung (nur Leitung)

/// Alle Bereiche der Leitung aus der Web-App an einem Ort (Stefan, 15.12.2026):
/// was nativ da ist, öffnet nativ, der Rest eingebettet.
struct AdminHubView: View {
    private struct Row: Identifiable {
        let id = UUID()
        let symbol: String
        let title: String
        let hint: String
        let destination: AnyView
    }

    private func web(_ title: String, section: String? = nil, tab: String? = nil) -> AnyView {
        AnyView(WebSectionView(section: section, tab: tab).ignoresSafeArea(edges: .bottom).background(Palette.paper).pageTitle(title))
    }

    private var groups: [(String, [Row])] {
        [
            (T("Betrieb"), [
                Row(symbol: "dot.radiowaves.left.and.right", title: T("Team live"), hint: T("Wer arbeitet gerade wo"), destination: AnyView(LiveView(embedded: true))),
                Row(symbol: "checklist", title: T("Aufgaben"), hint: T("Verteilen und abhaken"), destination: AnyView(TasksView(embedded: true))),
                Row(symbol: "calendar", title: T("Plan"), hint: T("Einsätze und Überschneidungen"), destination: AnyView(PlanView(embedded: true))),
                Row(symbol: "calendar.badge.exclamationmark", title: T("Ausfall und Planung"), hint: T("Aven plant um, wenn jemand krank ist"), destination: AnyView(PlanningView())),
                Row(symbol: "figure.walk", title: T("Rundgang"), hint: T("Punkte mit Foto festhalten"), destination: AnyView(WalkNativeView())),
                Row(symbol: "hand.raised", title: T("Kontrollen"), hint: T("Qualität prüfen"), destination: AnyView(InspectionsNativeView())),
                Row(symbol: "shippingbox", title: T("Material"), hint: T("Bestand und Bedarf"), destination: AnyView(MaterialNativeView())),
                Row(symbol: "list.clipboard", title: T("Formulare"), hint: T("Checklisten und Berichte"), destination: web(T("Formulare"), section: "forms")),
            ]),
            (T("Team und Zeit"), [
                Row(symbol: "hourglass", title: T("Stunden"), hint: T("Stundenzettel prüfen"), destination: AnyView(TimesheetView())),
                Row(symbol: "airplane", title: T("Abwesenheiten"), hint: T("Urlaub und Krank"), destination: AnyView(AbsencesView())),
                Row(symbol: "eurosign.circle", title: T("Löhne"), hint: T("Freigeben, auszahlen, Export"), destination: AnyView(PayrollAdminView())),
                Row(symbol: "chart.bar", title: T("Verdienst"), hint: T("Lohn mit Zuschlägen"), destination: AnyView(EarningsView())),
                Row(symbol: "key", title: T("Schlüssel"), hint: T("Wer hat welchen"), destination: AnyView(KeysView())),
                Row(symbol: "book", title: T("Wissen"), hint: T("Kurse, Regeln und Feiertage"), destination: web(T("Wissen"), section: "learn")),
                Row(symbol: "trophy", title: T("Fortschritt"), hint: T("Belohnungen und Verlauf"), destination: AnyView(RewardsView())),
            ]),
            (T("Verwaltung"), [
                Row(symbol: "checkmark.shield", title: T("Protokoll"), hint: T("Alles, was passiert ist, lückenlos"), destination: AnyView(ProtocolView())),
                Row(symbol: "doc.text", title: T("Verträge"), hint: T("Verträge mit Kunden"), destination: AnyView(ContractsNativeView())),
                Row(symbol: "doc.plaintext", title: T("Rechnungen"), hint: T("Schreiben und versenden"), destination: AnyView(InvoicesNativeView())),
                Row(symbol: "folder", title: T("Dokumente"), hint: T("Ablage"), destination: AnyView(DocumentsNativeView())),
                Row(symbol: "wrench.and.screwdriver", title: T("Geräte"), hint: T("Wo sie stehen, Anleitung, Defekte"), destination: web(T("Geräte"), section: "devices")),
                Row(symbol: "link.badge.plus", title: T("KI verbinden"), hint: T("Claude, ChatGPT, Muse, Master-Prompt"), destination: AnyView(ConnectorsNativeView())),
                Row(symbol: "gearshape.2", title: T("Admin und System"), hint: T("Lohn-Export, Spesen, Einladungen, Konnektoren"), destination: web(T("Admin und System"), tab: "admin")),
            ]),
        ]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                ForEach(Array(groups.enumerated()), id: \.offset) { _, group in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(group.0).font(Typo.section).foregroundStyle(Palette.ink)
                        Card(padding: 8) {
                            VStack(spacing: 0) {
                                ForEach(group.1) { row in
                                    NavigationLink { row.destination } label: {
                                        HStack(spacing: 14) {
                                            Image(systemName: row.symbol)
                                                .font(.mark(17, .semibold))
                                                .foregroundStyle(Palette.ink)
                                                .frame(width: 38, height: 38)
                                                .background(Palette.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                                            VStack(alignment: .leading, spacing: 1) {
                                                Text(row.title).font(Typo.strong).foregroundStyle(Palette.ink)
                                                Text(row.hint).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                                            }
                                            Spacer(minLength: 0)
                                            Image(systemName: "chevron.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
                                        }
                                        .padding(.vertical, 8).padding(.horizontal, 10)
                                        .contentShape(Rectangle())
                                    }
                                    .buttonStyle(PressStyle())
                                }
                            }
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 40)
        }
        .pageBackground()
        .pageTitle(T("Verwaltung"))
    }
}
