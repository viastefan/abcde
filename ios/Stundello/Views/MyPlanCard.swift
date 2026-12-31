import SwiftUI

/// Dein Tarif für Mitarbeitende (Stefan, 17.12.2026): Bucht die Leitung, ist das Team automatisch
/// dabei und sieht das auch. Preise, Kauf und die Bitte an die Leitung, Plus zu buchen, gibt es in der App
/// bewusst nicht (App-Store-Regel 3.1.1, siehe STORE.md). Die Bitte bleibt im Web (`api/me/plan`).
struct MyPlanCard: View {
    @EnvironmentObject private var state: AppState
    @State private var showWhat = false

    private var plan: String { state.company?.company?.mine ?? "free" }
    private var name: String { plan == "ultra" ? "Ultra" : "Plus" }

    private var paid: Bool { plan != "free" }

    var body: some View {
        if paid {
            // Die Karte lässt sich antippen und zeigt, was im Tarif steckt (Stefan, 26.12.2026, 07:39). Ohne Preise und Kauf.
            // Sie trägt die Farbe des Tarifs wie Karte, Schild und Firma (Stefan, 31.12.2026, 10:50 bis 11:15).
            Button { Haptics.tap(); showWhat = true } label: { card }.buttonStyle(PressStyle())
                .sheet(isPresented: $showWhat) { PlanWhatSheet(ultra: plan == "ultra").schiftaSheet() }
        } else { card }
    }

    private var card: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(paid ? T("Du hast %@", name) : T("Deine Firma nutzt Free")).font(Typo.title).tracking(-0.4).foregroundStyle(PlanGround.ink(plan))
            // „selbst" heißt: Inhaberin in der Ansicht fürs Team. Sie zahlt ja, also steht der Satz dort nicht.
            if state.company?.company?.tarifVon != "selbst" {
                Text(paid ? T("Läuft über deine Firma. Du zahlst nichts.") : T("Bucht deine Leitung Plus, bist du automatisch dabei."))
                    .font(Typo.body).foregroundStyle(PlanGround.soft(plan)).fixedSize(horizontal: false, vertical: true)
            }
        }
        .multilineTextAlignment(.leading)
        .padding(.trailing, paid ? 72 : 0).padding(22).frame(maxWidth: .infinity, minHeight: 104, alignment: .leading)
        .background { PlanGround(tarif: plan) }
        .overlay(alignment: .topTrailing) { if paid { PlanMark(size: 116) } }
        .clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// Das S von Stundello groß auf der Farbe des Tarifs, ein Viertel über die Ecke hinaus wie jedes große Zeichen. Der Rand der Karte schneidet es ab.
private struct PlanMark: View {
    let size: CGFloat
    var body: some View {
        Image("StundelloS").renderingMode(.template).resizable().scaledToFit().foregroundStyle(.white.opacity(0.2))
            .frame(width: size, height: size).offset(x: size * 0.25, y: -size * 0.25).allowsHitTesting(false).accessibilityHidden(true)
    }
}

/// Was im Tarif steckt, ohne Preise (E10, Stefan, 29.12.2026, 18:31: „viel besser bauen"): oben die Karte in der Farbe des Tarifs, darunter
/// als Kacheln, was es nur hier gibt, dann in Zeilen, was dazugehört. Steht nur da, was der Server je Tarif wirklich freigibt
/// (`lib/ai/plan.ts`, `api/automations`). Das Blatt ist so hoch wie sein Inhalt.
struct PlanWhatSheet: View {
    let ultra: Bool
    @State private var tall: CGFloat = 560

    private struct Point: Identifiable { let symbol: String; let title: String; var sub = ""; var id: String { title } }

    private var name: String { ultra ? "Ultra" : "Plus" }
    private var plusTiles: [Point] {
        [Point(symbol: "text.bubble", title: T("In einem Satz"), sub: T("Einsätze und Aufgaben anlegen")),
         Point(symbol: "waveform", title: T("Mit Nello sprechen"), sub: T("Hände frei")),
         Point(symbol: "person.2", title: T("Ersatz"), sub: T("Nello schlägt jemanden vor")),
         Point(symbol: "square.grid.2x2", title: T("Räume"), sub: T("Nach Priorität, mit Schild"))]
    }
    private var ultraTiles: [Point] {
        [Point(symbol: "calendar", title: T("Wochenplan"), sub: T("Schreibt sich von selbst")),
         Point(symbol: "person.2", title: T("Ausfall"), sub: T("Ersatz rückt gleich nach")),
         Point(symbol: "text.bubble", title: T("Viele Tage planen"), sub: T("Ein Satz genügt")),
         Point(symbol: "lightbulb", title: T("Wünsche"), sub: T("Kommen zuerst dran"))]
    }
    private var plusRows: [Point] {
        [Point(symbol: "text.bubble", title: T("Einsätze und Aufgaben in einem Satz")),
         Point(symbol: "waveform", title: T("Mit Nello sprechen")),
         Point(symbol: "square.grid.2x2", title: T("Räume nach Priorität"))]
    }
    private var baseRows: [Point] {
        [Point(symbol: "calendar", title: T("Plan mit Tausch und Absage")),
         Point(symbol: "clock", title: T("Stundenzettel als PDF")),
         Point(symbol: "bubble.left.and.bubble.right", title: T("Chat mit dem Team"))]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                head
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                    ForEach(ultra ? ultraTiles : plusTiles) { tile($0) }
                }
                if ultra { group(T("Aus Plus dabei"), plusRows) }
                group(T("Für alle dabei"), baseRows)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 26)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround()
        .presentationDetents([.height(min(tall + Metrics.gripSpace, UIScreen.main.bounds.height * 0.88))])
    }

    private var head: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(T("Das steckt in %@", name)).font(.pt(28, .heavy)).tracking(-0.7).lineLimit(2).minimumScaleFactor(0.8)
                .accessibilityAddTraits(.isHeader)
            Text(ultra ? T("Der Betrieb plant sich selbst.") : T("Ein Satz, und Nello macht den Rest.")).font(Typo.body).foregroundStyle(PlanGround.soft(ultra ? "ultra" : "team"))
        }
        .foregroundStyle(.white).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        .padding(.trailing, 96).padding(22).frame(maxWidth: .infinity, minHeight: 148, alignment: .bottomLeading)
        .background { PlanGround(tarif: ultra ? "ultra" : "team") }
        .overlay(alignment: .topTrailing) { PlanMark(size: 168) }
        .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
    }

    private func tile(_ p: Point) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Image(systemName: p.symbol).font(.mark(20, .regular)).foregroundStyle(Palette.ink).frame(height: 26)
            Spacer(minLength: 14)
            Text(p.title).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink)
            Text(p.sub).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
        }
        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        .padding(16).frame(maxWidth: .infinity, minHeight: 124, maxHeight: .infinity, alignment: .topLeading).cardGround(22)
        .accessibilityElement(children: .combine)
    }

    private func group(_ title: String, _ rows: [Point]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).sectionHead()
            VStack(spacing: 0) {
                ForEach(rows) { r in
                    HStack(spacing: 12) {
                        Image(systemName: r.symbol).font(.mark(17, .regular)).foregroundStyle(Palette.ink).frame(width: 26).accessibilityHidden(true)
                        Text(r.title).font(.pt(17, .medium)).foregroundStyle(Palette.ink).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 8).frame(minHeight: 46)
                }
            }
            .padding(.vertical, 4).cardGround(22)
        }
    }
}
