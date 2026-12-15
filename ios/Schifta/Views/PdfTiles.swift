import QuickLook
import SwiftUI

/// Alles als PDF (Stefan, 15.12.2026), gleich wie `PdfTiles.tsx`: ein Tipp lädt den Bericht
/// und öffnet ihn in der Vorschau des iPhones, von dort teilen, sichern oder drucken.
struct PdfTiles: View {
    struct Kind: Identifiable { let id: String; let title: String; let sub: String; let path: String; let query: [String: String]; let tone: Color }
    @EnvironmentObject private var state: AppState
    var kinds: [String] = ["times", "plan", "history", "pay", "all"]
    @State private var busy: String?
    @State private var file: URL?

    private var list: [Kind] {
        [
            Kind(id: "times", title: T("Stundenzettel"), sub: T("Dieser Monat"), path: "api/export/pdf", query: ["kind": "times"], tone: Color(hex: 0xC2581F)),
            Kind(id: "plan", title: T("Dienstplan"), sub: T("Kommende Einsätze"), path: "api/export/pdf", query: ["kind": "plan"], tone: Color(hex: 0x4C74A8)),
            Kind(id: "history", title: T("Alle Schichten"), sub: T("Monat für Monat"), path: "api/export/pdf", query: ["kind": "history"], tone: Color(hex: 0x4F8A6B)),
            Kind(id: "pay", title: T("Lohnzettel"), sub: T("Letzter Stand"), path: "api/wages/pdf", query: [:], tone: Color(hex: 0xB08A3C)),
            Kind(id: "all", title: T("Alles von mir"), sub: T("Plan, Zeiten, Löhne"), path: "api/export/pdf", query: ["kind": "all"], tone: Color(hex: 0x7A64A8)),
        ].filter { kinds.contains($0.id) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            SectionTitle(text: T("Als PDF laden"))
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible())], spacing: 10) {
                ForEach(list) { k in
                    Button { load(k) } label: {
                        VStack(alignment: .leading, spacing: 14) {
                            PdfGlyph(tone: k.tone).overlay { if busy == k.id { ProgressView().tint(k.tone) } }
                            VStack(alignment: .leading, spacing: 1) {
                                Text(k.title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                                Text(k.sub).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                            }
                        }
                        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                    }
                    .buttonStyle(PressStyle()).disabled(busy != nil)
                }
            }
        }
        .quickLookPreview($file)
    }

    private func load(_ k: Kind) {
        busy = k.id
        Task {
            defer { busy = nil }
            do { file = try await state.api.download("GET", k.path, query: k.query, fallbackName: "\(k.id).pdf"); Haptics.notify(.success) }
            catch { state.notice = state.handle(error) }
        }
    }
}

/// Blatt mit Eselsohr in der Farbe des Berichts.
struct PdfGlyph: View {
    let tone: Color
    var body: some View {
        UnevenRoundedRectangle(topLeadingRadius: 8, bottomLeadingRadius: 8, bottomTrailingRadius: 8, topTrailingRadius: 15, style: .continuous)
            .fill(LinearGradient(colors: [tone.opacity(0.16), tone.opacity(0.34)], startPoint: .topLeading, endPoint: .bottomTrailing))
            .overlay(alignment: .bottom) { Text("PDF").font(.system(size: 12, weight: .heavy)).foregroundStyle(tone).padding(.bottom, 8) }
            .frame(width: 44, height: 54)
            .accessibilityHidden(true)
    }
}
