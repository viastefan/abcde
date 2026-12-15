import SwiftUI

/// Orts- und Adresssuche beim Schichtstart (wie im Web „Ort oder Kunde"):
/// Orte/PLZ für alle, Straßen und Firmen zusätzlich für die Leitung.
struct PlacePickerSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let onPick: (String) -> Void

    struct Hit: Identifiable { let id = UUID(); let title: String; let sub: String }
    private struct PlaceDTO: Decodable { let zip: String?; let place: String?; let state: String? }
    private struct AddrDTO: Decodable { let label: String; let name: String? }
    private struct Res: Decodable { let admin: Bool?; let results: [PlaceDTO]?; let addresses: [AddrDTO]? }

    @State private var query = ""
    @State private var hits: [Hit] = []
    @State private var searching = false
    @State private var job: Task<Void, Never>?
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            List {
                if hits.isEmpty && !searching {
                    Text(query.count < 2 ? T("Ort, PLZ oder Adresse eingeben.") : T("Nichts gefunden."))
                        .font(Typo.body).foregroundStyle(Palette.soft)
                        .listRowBackground(Color.clear)
                }
                ForEach(hits) { hit in
                    Button {
                        onPick(hit.title); dismiss()
                    } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "mappin.circle.fill").font(.mark(24, .regular)).foregroundStyle(Palette.live)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(hit.title).font(Typo.strong).foregroundStyle(Palette.ink)
                                if !hit.sub.isEmpty { Text(hit.sub).font(Typo.small).foregroundStyle(Palette.soft) }
                            }
                        }
                    }
                    .listRowBackground(Palette.surface)
                }
            }
            .scrollContentBackground(.hidden)
            .background(Palette.paper)
            .navigationTitle(T("Ort wählen"))
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: T("Ort, PLZ oder Adresse"))
            .onChange(of: query) { _, q in search(q) }
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button { dismiss() } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen")) } }
        }
        .presentationDetents(Metrics.tall)
    }

    private func search(_ q: String) {
        job?.cancel()
        let text = q.trimmingCharacters(in: .whitespaces)
        guard text.count >= 2 else { hits = []; return }
        job = Task {
            try? await Task.sleep(nanoseconds: 250_000_000)
            if Task.isCancelled { return }
            searching = true
            defer { searching = false }
            guard let res: Res = try? await state.api.get("api/places", query: ["q": text, "addr": "1"]) else { return }
            if Task.isCancelled { return }
            var out: [Hit] = (res.addresses ?? []).map { Hit(title: $0.label, sub: $0.name ?? "") }
            out += (res.results ?? []).map { Hit(title: [$0.zip, $0.place].compactMap { $0 }.joined(separator: " "), sub: $0.state ?? "") }
            hits = out
        }
    }
}
