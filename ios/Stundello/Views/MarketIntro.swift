import SwiftUI

// Einführung in den Marktplatz (Stefan, 30.12.2026, 14:12): er ist erst einmal aus. Hier steht kurz, was er ist.
// Einschalten geht nur mit einem bezahlten Tarif; danach steht er überall in der App, groß und mit allem.
struct MarketIntro: View {
    @EnvironmentObject private var state: AppState

    private var points: [(String, String)] {
        state.lens == .admin
            ? [(T("Aufträge vergeben"), T("Fällt jemand aus, fragst du Selbstständige in deiner Nähe an.")),
               (T("Leute finden"), T("Mit Bewertung, Erfahrung und Entfernung. Sie entscheiden selbst.")),
               (T("Alles an einem Ort"), T("Zusage, Zeiten und Abrechnung laufen über Stundello."))]
            : [(T("Aufträge in deiner Nähe"), T("Du siehst, was Firmen vergeben, und sagst zu, was passt.")),
               (T("Deine Karte"), T("Erfahrung, Bewertungen und was du kannst, auf einen Blick.")),
               (T("Du entscheidest"), T("Kein Auftrag ohne deine Zusage."))]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                Text(T("Aufträge vergeben und annehmen, wenn im Team jemand fehlt.")).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                VStack(alignment: .leading, spacing: 18) {
                    ForEach(Array(points.enumerated()), id: \.offset) { i, p in
                        HStack(alignment: .top, spacing: 14) {
                            Text("\(i + 1)").font(.fixed(15, .bold)).foregroundStyle(Palette.link).frame(width: 30, height: 30)
                                .background(Palette.link.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            VStack(alignment: .leading, spacing: 3) {
                                Text(p.0).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                                Text(p.1).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                }
                .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(28)

                if !state.paidPlan {
                    Text(T("Der Marktplatz gehört zu Plus und Ultra. Den Tarif wählt die Leitung in ihrem Konto.")).font(Typo.body).foregroundStyle(Palette.soft)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 140)
        }
        .pageBackground()
        .pageTitle(T("Marktplatz"))
        .safeAreaInset(edge: .bottom) {
            // Gebucht wird in der App nichts. Ohne bezahlten Tarif steht hier deshalb keine Taste, nur der Hinweis oben.
            if state.paidPlan {
                PrimaryButton(title: T("Marktplatz einschalten")) {
                    Haptics.notify(.success)
                    withAnimation(.schifta) { state.marketChosen = true }
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 96)
            }
        }
    }
}
