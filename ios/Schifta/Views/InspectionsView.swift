import SwiftUI

/// KONTROLLE: Historie aller Rundgänge (Admin) und Auftraggeber-Kontrollen
/// (Client) je Objekt — plus Einstieg für eine neue Kontrolle.
/// Arbeitskräfte sehen hier bewusst nichts: Kontrollen sind Sache von
/// Admin und Auftraggeber (so entscheidet auch die API, 403).
struct InspectionsView: View {
    @EnvironmentObject private var state: AppState
    @State private var showForm = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if state.isPreview { PreviewBanner() }

                    if state.lens != .worker {
                        SchiftaPrimaryButton(title: "Neue Kontrolle", systemImage: "plus") {
                            showForm = true
                        }
                    }

                    if state.inspections.isEmpty {
                        EmptyState(
                            symbol: "clipboard",
                            title: state.lens == .worker
                                ? "Kontrollen sind Sache von Admin und Auftraggeber."
                                : "Noch keine Kontrolle eingetragen."
                        )
                    } else {
                        ForEach(state.inspections) { inspection in
                            InspectionCard(inspection: inspection)
                        }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 16)
                .padding(.bottom, 24)
            }
            .background(SchiftaTheme.paper)
            .navigationTitle("Kontrolle")
            .navigationBarTitleDisplayMode(.large)
            .refreshable { await state.reload() }
            .sheet(isPresented: $showForm) {
                InspectionFormView(preselectedSite: state.sites.first?.name)
            }
        }
    }
}
