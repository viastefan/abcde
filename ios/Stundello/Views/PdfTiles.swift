import QuickLook
import SwiftUI

/// Alles als PDF (Stefan, 15.12.2026), gleich wie `PdfTiles.tsx`: ein Tipp lädt den Bericht
/// und öffnet ihn in der Vorschau des iPhones, von dort teilen, sichern oder drucken.
struct PdfTiles: View {
    struct Kind: Identifiable { let id: String; let title: String; let sub: String; let path: String; let query: [String: String]; let tone: Color }
    @EnvironmentObject private var state: AppState
    var kinds: [String] = ["times", "plan", "history", "pay", "all"]
    var title: String? = nil
    @State private var busy: String?
    @State private var file: URL?
    @State private var sharing: ShareFile?

    private var list: [Kind] {
        [
            Kind(id: "times", title: T("Stundenzettel"), sub: T("Dieser Monat"), path: "api/export/pdf", query: ["kind": "times"], tone: Color(hex: 0x1F7AF0)),
            Kind(id: "plan", title: T("Dienstplan"), sub: T("Kommende Einsätze"), path: "api/export/pdf", query: ["kind": "plan"], tone: Color(hex: 0x1F7AF0)),
            Kind(id: "history", title: T("Alle Schichten"), sub: T("Monat für Monat"), path: "api/export/pdf", query: ["kind": "history"], tone: Color(hex: 0x1F7AF0)),
            Kind(id: "pay", title: T("Lohnzettel"), sub: T("Letzter Stand"), path: "api/wages/pdf", query: [:], tone: Color(hex: 0x1F7AF0)),
            Kind(id: "all", title: T("Alles von mir"), sub: T("Plan, Zeiten, Löhne"), path: "api/export/pdf", query: ["kind": "all"], tone: Color(hex: 0x1F7AF0)),
        ].filter { kinds.contains($0.id) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            SectionTitle(text: title ?? T("Als PDF laden"))
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible())], spacing: 10) {
                ForEach(list) { k in
                    Button { load(k) } label: {
                        VStack(alignment: .leading, spacing: 14) {
                            PdfGlyph(tone: k.tone).overlay { if busy == k.id { ProgressView().tint(k.tone) } }
                            VStack(alignment: .leading, spacing: 1) {
                                Text(k.title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.92)
                                Text(k.sub).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.92)
                            }
                        }
                        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                        .cardGround(30)
                    }
                    .buttonStyle(PressStyle())
                    .contextMenu {
                        Button { load(k) } label: { Label(T("Ansehen"), systemImage: "doc.text.magnifyingglass") }
                        Button { load(k, share: true) } label: { Label(T("Teilen"), systemImage: "square.and.arrow.up") }
                    }.disabled(busy != nil)
                }
            }
        }
        .quickLookPreview($file)
        .sheet(item: $sharing) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
    }

    /// `share`: nicht ansehen, sondern gleich weitergeben (lange auf die Kachel drücken).
    private func load(_ k: Kind, share: Bool = false) {
        busy = k.id
        Task {
            defer { busy = nil }
            do {
                let url = try await state.api.download("GET", k.path, query: k.query, fallbackName: "\(k.id).pdf")
                Haptics.notify(.success)
                if share { sharing = ShareFile(url: url) } else { file = url }
            }
            catch { state.notice = state.handle(error) }
        }
    }
}

/// Eine Datei zum Teilen: öffnet das Teilen-Blatt des iPhones (AirDrop, Mail, WhatsApp, in Dateien sichern, drucken).
struct ShareFile: Identifiable { let url: URL; var id: String { url.path } }

/// Blatt mit Eselsohr in der Farbe des Berichts.
struct PdfGlyph: View {
    let tone: Color
    var body: some View {
        UnevenRoundedRectangle(topLeadingRadius: 8, bottomLeadingRadius: 8, bottomTrailingRadius: 8, topTrailingRadius: 15, style: .continuous)
            .fill(LinearGradient(colors: [tone.opacity(0.16), tone.opacity(0.34)], startPoint: .topLeading, endPoint: .bottomTrailing))
            .overlay(alignment: .bottom) { Text("PDF").font(.pt(14, .heavy)).foregroundStyle(tone).padding(.bottom, 8) }
            .frame(width: 44, height: 54)
            .accessibilityHidden(true)
    }
}
