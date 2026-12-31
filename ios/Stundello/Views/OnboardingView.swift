import SwiftUI

/// Einführung nach dem ersten Anmelden – nativ, ohne Web: erst Hell oder Dunkel,
/// dann in drei Schritten, was die App kann. Einmal je Konto und Gerät.
struct OnboardingView: View {
    @EnvironmentObject private var state: AppState
    /// Nur für den Prüfstand: gleich auf dieser Seite beginnen.
    var startPage = 0
    let onFinish: () -> Void
    @State private var page = 0
    @State private var importFrom: ImportSource?

    private struct Step { let symbol: String; let title: String; let text: String }

    private var steps: [Step] {
        // Auftraggeber starten keine Schicht: eigene drei Sätze.
        if state.lens == .client {
            return [
                Step(symbol: "objekte", title: T("Deine Objekte"), text: T("Adresse, Termine und Stand stehen beisammen.")),
                Step(symbol: "kontrolle", title: T("Kontrollen und Berichte"), text: T("Du siehst, was geprüft und für dich abgelegt ist.")),
                Step(symbol: "chat", title: T("Direkt schreiben"), text: T("Deine Nachricht geht an die Leitung.")),
            ]
        }
        return state.lens == .admin
        ? [
            Step(symbol: "team", title: T("Dein Team live"), text: T("Du siehst, wer gerade wo arbeitet.")),
            Step(symbol: "kalender", title: T("Planen mit Überblick"), text: T("Einsätze eintragen, Überschneidungen fallen sofort auf.")),
            Step(symbol: "nello", title: T("KI verbinden"), text: T("Claude, ChatGPT oder Gemini planen für dich mit.")),
        ]
        : [
            Step(symbol: "uhr", title: T("Schicht starten"), text: T("Ein Tipp startet die Zeit, Pause und Ende genauso.")),
            Step(symbol: "aufgaben", title: T("Aufgaben abhaken"), text: T("Was heute zu tun ist, steht auf einen Blick da.")),
            Step(symbol: "chat", title: T("Team und Plan"), text: T("Schichten, Adressen und Chat an einem Ort.")),
        ]
    }

    /// Die Leitung wird zuerst gefragt, ob es schon Daten in einer anderen App gibt.
    private var asksImport: Bool { state.lens == .admin }
    private var first: Int { asksImport ? 3 : 1 }
    private var last: Int { steps.count + first }

    var body: some View {
        VStack(spacing: 0) {
            TabView(selection: $page) {
                themePage.tag(0)
                if asksImport { RegionPage().tag(1); importPage.tag(2) }
                ForEach(Array(steps.enumerated()), id: \.offset) { i, step in stepPage(step, active: page == i + first).tag(i + first) }
                reminderPage.tag(last)
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            HStack(spacing: 7) {
                ForEach(0...last, id: \.self) { i in
                    Capsule().fill(i == page ? Palette.ink : Palette.ink.opacity(0.22)).frame(width: i == page ? 24 : 8, height: 8)
                }
            }
            .padding(.bottom, 18)
            Button {
                if page < last { withAnimation(.schifta) { page += 1 } } else { onFinish() }
            } label: {
                Text(page < last ? T("Weiter") : T("Los geht's"))
                    .font(.pt(19, .heavy)).foregroundStyle(Palette.keyGlyph)
                    .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
            }
            .buttonStyle(PressStyle())
            .padding(.horizontal, Metrics.pagePadding)
            if page < last {
                Button { onFinish() } label: { Text(T("Überspringen")).font(.pt(17, .medium)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 48).contentShape(Rectangle()) }
                    .padding(.top, 12)
            } else { Color.clear.frame(height: 60) }
        }
        .padding(.bottom, 2)
        .pageBackground()
        .onAppear { if startPage > 0 { page = startPage } }
        .onChange(of: page) { _, _ in Haptics.select() }
        .sheet(item: $importFrom) { s in
            ImportFlow(start: s).environmentObject(state)
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
    }

    private var themePage: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 8)
            SunkIcon(name: "logo", size: 118, sweep: true, active: page == 0)
            headline(T("Hell oder dunkel?"), T("Du kannst es jederzeit ändern.")).padding(.top, 34)
            HStack(spacing: 10) {
                ForEach([AppTheme.light, .dark, .system], id: \.self) { t in ThemeTile(theme: t, on: state.theme == t) { state.setTheme(t) } }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 34)
            Spacer(minLength: 10)
        }
    }

    private func stepPage(_ step: Step, active: Bool) -> some View {
        VStack(spacing: 38) {
            Spacer()
            // Zeichen grau in den Grund eingelassen, ein Licht wandert darüber; bei der KI bewegen sich die Punkte von Nello
            // (Stefan, 26.12.2026, 12:46: „Icons oben 3D eingebettet, grau, animiert. Punkte animieren").
            if step.symbol == "nello" { AvenIris(size: 132, mood: active ? .speaking : .idle, morphs: true).frame(width: 150, height: 150) }
            else { SunkIcon(name: step.symbol, size: 150, sweep: true, active: active) }
            headline(step.title, step.text)
            Spacer()
        }
    }

    /// Zwei Zeilen, zwei Stufen: groß in Tinte, worum es geht, darunter im Grau der App der Satz dazu. So bricht nichts mehr mitten
    /// im Gedanken um.
    private func headline(_ strong: String, _ soft: String) -> some View {
        VStack(spacing: 6) {
            Text(strong).font(.pt(29, .heavy)).tracking(-0.9).foregroundStyle(Palette.ink).lineLimit(2).minimumScaleFactor(0.85)
            Text(soft).font(.pt(19, .medium)).tracking(-0.2).foregroundStyle(Palette.soft)
        }
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.horizontal, 32)
        .accessibilityElement(children: .combine)
    }

    private var importPage: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 8)
            SunkIcon(name: "dokumente", size: 112, sweep: true, active: page == 2)
            headline(T("Schon eine andere App?"), T("Wir nehmen deine Daten einfach mit.")).padding(.top, 26)
            ImportSourceGrid { importFrom = $0 }.padding(.horizontal, Metrics.pagePadding).padding(.top, 26)
            Spacer(minLength: 8)
        }
    }

    /// Erinnerungen gleich am Anfang einstellen.
    private var reminderPage: some View {
        ScrollView {
            VStack(spacing: 24) {
                SunkIcon(name: "glocke", size: 104, sweep: true, active: page == last)
                headline(T("Erinnerungen"), T("Nur, wenn es wirklich zählt."))
                ReminderSettings().padding(.horizontal, Metrics.pagePadding)
            }
            .padding(.top, 48).padding(.bottom, 36)
        }
        .scrollIndicators(.hidden)
        // Unten weich auslaufen, dann sieht man, dass es weitergeht.
        .mask { LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.93), .init(color: .clear, location: 1)], startPoint: .top, endPoint: .bottom) }
    }
}
