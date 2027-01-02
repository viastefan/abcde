import SwiftUI

/// Leitung am Objekt (Stefan, 02.01.2027: „Admin zum Objekt hinzufügen"). Wer die Firma führt, trägt hier ein, wer an diesem Objekt
/// Ansprechperson ist: die Inhaberin, eine eingeladene Leitung oder mehrere. Das ist eine Zuordnung, kein Recht: auswählen lässt sich
/// nur, wer die Firma ohnehin mitführt, und niemand darf danach mehr oder weniger als vorher (`src/lib/site-leads.ts`,
/// `POST api/company` mit `site.leads`). Eine ganz neue Leitung lädt die Inhaberin ein; nimmt sie an, steht sie gleich an diesem Objekt.
struct SiteLeadsSheet: View {
    @EnvironmentObject private var state: AppState
    let site: String
    @State private var chosen: Set<String>
    @State private var busy: String?
    @State private var error: String?
    @State private var inviting = false

    private struct Answer: Decodable { var leads: [String]? }

    /// `sample`: für den Prüfstand schon eingetragene Adressen.
    init(site: String, sample: [String]? = nil) {
        self.site = site
        _chosen = State(initialValue: Set((sample ?? []).map { $0.lowercased() }))
    }

    private var ownerMail: String { (state.company?.company?.ownerEmail ?? "").lowercased() }
    private var owner: Bool { state.company?.isOwner == true }

    /// Wer die Firma mitführt: die Inhaberin zuerst, dann die eingeladenen Leitungen.
    private var people: [Member] {
        let all = state.company?.members?.items ?? []
        let leads = all.filter { $0.memberRole == "admin" || $0.email.lowercased() == ownerMail }
        return leads.sorted { ($0.email.lowercased() == ownerMail ? 0 : 1) < ($1.email.lowercased() == ownerMail ? 0 : 1) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(T("Leitung am Objekt")).sheetTitle()
                    Text(site).font(Typo.body).foregroundStyle(Palette.soft).lineLimit(1)
                }
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(people) { m in row(m) }
                    // Admin-Zugang vergibt nur die Inhaberin (Regel am Server).
                    if owner {
                        Button { Haptics.tap(); inviting = true } label: {
                            HStack(spacing: 13) {
                                Image(systemName: "plus").font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 44, height: 27).accessibilityHidden(true)
                                Text(T("Weitere Leitung einladen")).font(Typo.row).foregroundStyle(Palette.ink).lineLimit(1)
                                Spacer(minLength: 0)
                            }
                            .frame(minHeight: 52).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .padding(.horizontal, 16).padding(.vertical, 8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .cardGround(22).environment(\.onCard, true)
                if let error { ErrorPill(text: error).transition(.opacity) }
                Text(owner ? T("Wer hier steht, ist Ansprechperson am Objekt. An den Rechten ändert das nichts.")
                           : T("Wer hier steht, ist Ansprechperson am Objekt. Neue Leitungen lädt der Inhaber ein."))
                    .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 24)
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround()
        .onAppear { if chosen.isEmpty { take() } }
        .sheet(isPresented: $inviting, onDismiss: { Task { await state.refreshCompany(); take() } }) {
            InviteSheet(site: site, role: "admin").environmentObject(state).schiftaSheet()
        }
    }

    /// Stand aus der Firma übernehmen.
    private func take() {
        let now = state.sites.first { $0.name.lowercased() == site.lowercased() }?.leads ?? []
        chosen = Set(now.map { $0.lowercased() })
    }

    private func row(_ m: Member) -> some View {
        let mail = m.email.lowercased(), on = chosen.contains(mail)
        return Button { toggle(m) } label: {
            HStack(spacing: 13) {
                Avatar(name: m.displayName, size: 44, email: m.email, url: m.avatarUrl, opens: false, live: false)
                VStack(alignment: .leading, spacing: 1) {
                    Text(Who.shown(m.displayName, m.email)).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink)
                    Text(m.accessState == "ausstehend" ? T("Eingeladen, noch nicht angemeldet") : roleWord(owner: mail == ownerMail, memberRole: "admin"))
                        .font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                }
                .lineLimit(1)
                Spacer(minLength: 8)
                if busy == mail { ProgressView().tint(Palette.ink).frame(width: 28, height: 28) }
                else {
                    Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.mark(22, .medium))
                        .foregroundStyle(on ? Palette.calm : Palette.faint).frame(width: 28, height: 28)
                }
            }
            .frame(minHeight: 58).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(busy != nil)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func toggle(_ m: Member) {
        let mail = m.email.lowercased(), on = !chosen.contains(mail)
        guard busy == nil else { return }
        Haptics.select()
        busy = mail
        withAnimation(.schifta) { error = nil }
        Task {
            do {
                let r: Answer = try await state.api.request("POST", "api/company", body: ["action": "site.leads", "site": site, "email": mail, "on": on])
                withAnimation(.schifta) { chosen = Set((r.leads ?? []).map { $0.lowercased() }) }
                Haptics.notify(.success)
                await state.refreshCompany()
            } catch {
                let text = state.handle(error)
                if !text.isEmpty {
                    // Die Gründe des Servers sind hier kurz genug für eine Zeile; sonst der allgemeine Satz.
                    withAnimation(.schifta) { self.error = text.count <= 44 ? text : T("Hat nicht geklappt.") }
                    Haptics.notify(.error)
                }
            }
            busy = nil
        }
    }
}
