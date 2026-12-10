import SwiftUI

/// MEHR: Konto, Firma, Rolle — und Abmelden. Bewusst ruhig:
/// Die Verwaltung (Firma anlegen, Team, Dienstplan) läuft in der Web-App,
/// die native App zeigt den Stand und verlinkt nichts vor, was es nicht gibt.
struct SettingsView: View {
    @EnvironmentObject private var state: AppState

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    // Konto-Karte
                    SchiftaCard {
                        HStack(spacing: 16) {
                            LogoRing().frame(width: 52, height: 52)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(state.userName.isEmpty ? "Dein Konto" : state.userName)
                                    .font(.system(size: 18, weight: .semibold))
                                    .foregroundStyle(SchiftaTheme.ink)
                                if !state.userEmail.isEmpty {
                                    Text(state.userEmail)
                                        .schiftaCaption()
                                        .foregroundStyle(SchiftaTheme.soft)
                                }
                                Text(lensLabel)
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundStyle(SchiftaTheme.accent)
                            }
                        }
                    }

                    if let company = state.companyName {
                        SchiftaCard {
                            VStack(alignment: .leading, spacing: 6) {
                                Text("Firma")
                                    .font(.system(size: 15, weight: .semibold))
                                    .foregroundStyle(SchiftaTheme.soft)
                                Text(company)
                                    .font(.system(size: 18, weight: .semibold))
                                    .foregroundStyle(SchiftaTheme.ink)
                                if !state.sites.isEmpty {
                                    Text(state.sites.map { $0.name }.joined(separator: " · "))
                                        .schiftaCaption()
                                        .foregroundStyle(SchiftaTheme.soft)
                                }
                            }
                        }
                    }

                    if state.isPreview {
                        SchiftaCard {
                            VStack(alignment: .leading, spacing: 6) {
                                Text("Vorschau-Modus")
                                    .font(.system(size: 17, weight: .semibold))
                                    .foregroundStyle(SchiftaTheme.ink)
                                Text("Du siehst Beispiel-Daten. Nichts davon wird an den Server geschickt.")
                                    .schiftaBody()
                                    .foregroundStyle(SchiftaTheme.soft)
                            }
                        }
                    }

                    SchiftaSecondaryButton(title: "Aktualisieren", systemImage: "arrow.clockwise") {
                        Task { await state.reload() }
                    }

                    Button(role: .destructive) {
                        Task { await state.logout() }
                    } label: {
                        HStack(spacing: 8) {
                            Image(systemName: "rectangle.portrait.and.arrow.right")
                            Text(state.isPreview ? "Vorschau verlassen" : "Abmelden")
                                .font(.system(size: 17, weight: .semibold))
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 54)
                    }
                    .background(SchiftaTheme.fill, in: Capsule())

                    Text("\(AppConfig.brandName) — \(AppConfig.tagline) Die native App spricht dieselbe API wie die Web-App.")
                        .schiftaCaption()
                        .foregroundStyle(SchiftaTheme.faint)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 8)
                }
                .padding(.horizontal, 20)
                .padding(.top, 16)
                .padding(.bottom, 24)
            }
            .background(SchiftaTheme.paper)
            .navigationTitle("Mehr")
            .navigationBarTitleDisplayMode(.large)
        }
    }

    private var lensLabel: String {
        switch state.lens {
        case .worker: return "Arbeitskraft"
        case .admin: return "Admin"
        case .client: return "Auftraggeber"
        }
    }
}
