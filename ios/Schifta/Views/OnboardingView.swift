import SwiftUI

/// Einführung nach dem ersten Anmelden – nativ, ohne Web: erst Hell oder Dunkel,
/// dann in drei Schritten, was die App kann. Einmal je Konto und Gerät.
struct OnboardingView: View {
    @EnvironmentObject private var state: AppState
    let onFinish: () -> Void
    @State private var page = 0
    @State private var importFrom: ImportSource?

    private struct Step { let symbol: String; let title: String; let text: String }

    private var steps: [Step] {
        state.lens == .admin
        ? [
            Step(symbol: "i3d-team", title: T("Dein Team live"), text: T("Sieh, wer gerade wo arbeitet – mit Karte, Fotos und Objekt.")),
            Step(symbol: "i3d-kalender", title: T("Planen mit Überblick"), text: T("Einsätze im Kalender einplanen, Überschneidungen werden markiert.")),
            Step(symbol: "BrandMark", title: T("KI verbinden"), text: T("Claude, ChatGPT oder Gemini arbeiten über den Konnektor mit Stundello.")),
        ]
        : [
            Step(symbol: "i3d-uhr", title: T("Schicht starten"), text: T("Ein Tipp startet die Zeit. Pause und Ende gehen genauso schnell.")),
            Step(symbol: "i3d-aufgaben", title: T("Aufgaben abhaken"), text: T("Alles, was heute zu tun ist, steht auf einen Blick da.")),
            Step(symbol: "i3d-chat", title: T("Team und Plan"), text: T("Nächste Schichten, Adresse, Route und Chat – alles an einem Ort.")),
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
                    Capsule().fill(i == page ? Palette.action : Palette.fill).frame(width: i == page ? 22 : 8, height: 8)
                }
            }
            .padding(.bottom, 18)
            Button {
                if page < last { withAnimation(.schifta) { page += 1 } } else { onFinish() }
            } label: {
                Text(page < last ? T("Weiter") : T("Los geht's"))
                    .font(.pt(19, .heavy)).foregroundStyle(Palette.startGlyph)
                    .frame(maxWidth: .infinity, minHeight: 58).background(Palette.action, in: Capsule())
            }
            .buttonStyle(PressStyle())
            .padding(.horizontal, Metrics.pagePadding)
            if page < last {
                Button(T("Überspringen")) { onFinish() }
                    .font(Typo.strong).foregroundStyle(Palette.soft).padding(.vertical, 14)
            } else { Color.clear.frame(height: 50) }
        }
        .padding(.bottom, 10)
        .pageBackground()
        .onChange(of: page) { _, _ in Haptics.select() }
        .sheet(item: $importFrom) { s in
            ImportFlow(start: s).environmentObject(state)
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
    }

    private func themeCard(_ theme: AppTheme, dark: Bool) -> some View {
        let selected = state.theme == theme
        return Button { withAnimation(.schifta) { state.setTheme(theme) } } label: {
            VStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 8) {
                    Capsule().fill(dark ? Color(hex: 0xC3CADB) : Color(hex: 0x3A3835)).frame(width: 70, height: 10)
                    RoundedRectangle(cornerRadius: 12, style: .continuous).fill(dark ? Color(hex: 0x131B2E) : .white).frame(height: 44)
                        .overlay(alignment: .leading) { Capsule().fill(dark ? Color(hex: 0x8A93A8) : Color(hex: 0x8F8F8F)).frame(width: 60, height: 8).padding(.leading, 12) }
                    RoundedRectangle(cornerRadius: 12, style: .continuous).fill(dark ? Color(hex: 0x131B2E) : .white).frame(height: 30)
                        .overlay(alignment: .leading) { Capsule().fill(Palette.live).frame(width: 40, height: 8).padding(.leading, 12) }
                    Spacer(minLength: 0)
                }
                .padding(14).frame(height: 190)
                .background(dark ? Color(hex: 0x03060F) : Color(hex: 0xF5F5F7), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                Text(theme.label).font(Typo.strong).foregroundStyle(Palette.ink)
            }
            .padding(10)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 32, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 32, style: .continuous).stroke(selected ? Palette.live : Color.clear, lineWidth: 3))
        }
        .buttonStyle(PressStyle())
    }

    private var themePage: some View {
        VStack(spacing: 18) {
            Spacer(minLength: 8)
            // Nur hier schreiben die Punkte ein Wort, danach sind es reine Zeichen (wie am Desktop).
            DotIcon(name: "i3d-home", size: 108, ambient: false, active: page == 0, intro: T("Hallo"), keepDots: true)
                .padding(.bottom, 4)
            Text(T("Hell oder dunkel?")).font(.pt(32, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
            Text(T("Such dir aus, wie Stundello für dich aussieht. Du kannst es jederzeit in den Einstellungen ändern."))
                .font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center).padding(.horizontal, 28)
            HStack(spacing: 14) {
                themeCard(.light, dark: false)
                themeCard(.dark, dark: true)
            }
            .padding(.horizontal, Metrics.pagePadding)
            Button { withAnimation(.schifta) { state.setTheme(.system) } } label: {
                Text(T("Wie mein Gerät")).font(Typo.strong).foregroundStyle(state.theme == .system ? Palette.startGlyph : Palette.ink)
                    .padding(.horizontal, 22).padding(.vertical, 12)
                    .background(state.theme == .system ? Palette.action : Palette.fill, in: Capsule())
            }
            .buttonStyle(PressStyle())
            Spacer(minLength: 10)
        }
    }

    private func stepPage(_ step: Step, active: Bool) -> some View {
        VStack(spacing: 34) {
            Spacer()
            DotIcon(name: step.symbol, size: 180, ambient: false, active: active, keepDots: true)
            headline(step.title, step.text)
            Spacer()
        }
    }

    /// Überschrift „fett + grau im selben Satz" wie überall.
    private func headline(_ strong: String, _ soft: String) -> some View {
        (Text(strong + (strong.hasSuffix("?") ? " " : ". ")).foregroundStyle(Palette.ink) + Text(soft).foregroundStyle(Palette.soft))
            .font(.pt(26, .heavy)).tracking(-0.6)
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, 28)
    }

    private var importPage: some View {
        VStack(spacing: 24) {
            Spacer(minLength: 8)
            DotIcon(name: "i3d-dokumente", size: 110, ambient: false, active: page == 1, keepDots: true)
            headline(T("Nutzt du schon eine andere App?"), T("Dann nehmen wir deine Daten einfach mit."))
            ImportSourceGrid { importFrom = $0 }.padding(.horizontal, Metrics.pagePadding)
            Spacer(minLength: 8)
        }
    }

    /// Erinnerungen gleich am Anfang einstellen.
    private var reminderPage: some View {
        ScrollView {
            VStack(spacing: 22) {
                DotIcon(name: "i3d-glocke", size: 100, ambient: false, active: page == last, keepDots: true)
                headline(T("Erinnerungen"), T("Schicht, Pause und offene Aufgaben, nur wenn es wirklich zählt."))
                ReminderSettings().padding(.horizontal, Metrics.pagePadding)
            }
            .padding(.top, 48).padding(.bottom, 36)
        }
        .scrollIndicators(.hidden)
        // Unten weich auslaufen, dann sieht man, dass es weitergeht.
        .mask { LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.93), .init(color: .clear, location: 1)], startPoint: .top, endPoint: .bottom) }
    }
}
