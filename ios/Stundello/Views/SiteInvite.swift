import SwiftUI

/// Wer beim Speichern des Objekts gleich eingeladen wird.
struct SiteGuest: Identifiable, Equatable {
    var email: String
    var role: String
    var id: String { email }

    static func clean(_ raw: String) -> String? {
        let mail = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let parts = mail.split(separator: "@", omittingEmptySubsequences: false)
        guard parts.count == 2, !parts[0].isEmpty, !mail.contains(" "), let end = parts[1].split(separator: ".", omittingEmptySubsequences: false).last,
              parts[1].contains("."), !parts[1].hasPrefix("."), end.count >= 2 else { return nil }
        return mail
    }
}

/// Einladung, deren Mail nicht raus ging: der Link wird direkt geteilt.
struct SiteGuestLink: Identifiable, Equatable {
    var email: String
    var url: URL
    var id: String { email }
}

/// Einladen direkt im Objekt (Stefan, 16.12.2026): Rolle wählen, E-Mail eintippen, fertig.
/// Die Einladungen gehen erst mit „Speichern" raus.
struct SiteInviteField: View {
    @EnvironmentObject private var state: AppState
    @Binding var guests: [SiteGuest]
    @Binding var text: String
    @State private var role = "worker"
    @State private var hint: String?
    @FocusState private var focus: Bool

    private var roles: [(String, String)] {
        [("worker", T("Mitarbeiter"))] + (state.company?.isOwner == true ? [("admin", T("Admin"))] : []) + [("client", T("Kunde"))]
    }
    private func label(_ r: String) -> String { roles.first { $0.0 == r }?.1 ?? T("Mitarbeiter") }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            WrapRow {
                ForEach(roles, id: \.0) { r in PickChip(r.1, on: role == r.0) { role = r.0 } }
            }
            HStack(spacing: 8) {
                TextField(T("E-Mail"), text: $text).keyboardType(.emailAddress).textContentType(.emailAddress)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().submitLabel(.done)
                    .focused($focus).onSubmit(add).fieldStyle()
                Button(action: add) {
                    Image(systemName: "plus").font(.mark(18, .heavy)).foregroundStyle(Palette.startGlyph)
                        .frame(width: 52, height: 52).background(Palette.action, in: Circle())
                }
                .buttonStyle(PressStyle()).disabled(SiteGuest.clean(text) == nil).opacity(SiteGuest.clean(text) == nil ? 0.35 : 1)
                .accessibilityLabel(T("Hinzufügen"))
            }
            if let hint { Text(hint).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
            ForEach(guests) { g in
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(g.email).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).truncationMode(.middle)
                        Text(label(g.role)).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                    Spacer(minLength: 0)
                    Button { Haptics.tap(); withAnimation(.schifta) { guests.removeAll { $0.id == g.id } } } label: {
                        Image(systemName: "xmark").font(.mark(13, .heavy)).foregroundStyle(Palette.soft).frame(width: 44, height: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Entfernen"))
                }
                .transition(.opacity)
            }
        }
        .onChange(of: text) { _, _ in hint = nil }
    }

    private func add() {
        guard let mail = SiteGuest.clean(text) else { hint = text.isEmpty ? nil : T("Diese E-Mail stimmt noch nicht."); return }
        if (state.company?.members?.items ?? []).contains(where: { $0.email.lowercased() == mail }) { hint = T("Ist schon in deinem Team."); return }
        Haptics.select()
        withAnimation(.schifta) {
            if !guests.contains(where: { $0.email == mail }) { guests.append(SiteGuest(email: mail, role: role)) }
            text = ""
        }
        focus = true
    }
}

/// Objekt ist angelegt (Stefan, 16.12.2026): Bild, Name, was schon passiert ist, und der nächste Schritt.
struct SiteAddedView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var calm
    let name: String
    var fresh = true
    let invited: [String]
    let links: [SiteGuestLink]
    @State private var shown = false

    private var line: String {
        if !links.isEmpty { return T("Die Mail ging nicht raus. Teile den Link direkt.") }
        if invited.count == 1 { return T("Die Einladung an %@ ist unterwegs.", invited[0]) }
        if invited.count > 1 { return T("%d Einladungen sind unterwegs.", invited.count) }
        return T("Es steht jetzt bei Heute. Du kannst gleich loslegen.")
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                SitePhotoBadge(name: name, size: 124, mark: true)
                    .scaleEffect(shown || calm ? 1 : 0.7).opacity(shown ? 1 : 0)
                    .overlay(alignment: .topTrailing) {
                        Image(systemName: "checkmark").font(.mark(17, .heavy)).foregroundStyle(Palette.startGlyph)
                            .frame(width: 42, height: 42).background(Palette.action, in: Circle())
                            .overlay(Circle().stroke(Palette.paper, lineWidth: 4))
                            .offset(x: 13, y: -13).scaleEffect(shown || calm ? 1 : 0.2).opacity(shown ? 1 : 0)
                            .animation(calm ? nil : .spring(response: 0.45, dampingFraction: 0.6).delay(0.22), value: shown)
                    }
                    .padding(.top, 54)
                Text(fresh ? T("%@ ist angelegt.", name) : T("Gespeichert.")).font(.pt(30, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                    .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).padding(.top, 28).accessibilityAddTraits(.isHeader)
                Text(line).font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).padding(.top, 8)
                if !links.isEmpty {
                    VStack(spacing: 8) {
                        ForEach(links) { l in
                            ShareLink(item: l.url) {
                                HStack(spacing: 12) {
                                    Text(l.email).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).truncationMode(.middle)
                                    Spacer(minLength: 8)
                                    Text(T("Link teilen")).font(Typo.strong).foregroundStyle(Palette.link)
                                }
                                .padding(.horizontal, 20).frame(minHeight: 60).background(Palette.surface, in: Capsule())
                            }
                        }
                    }
                    .padding(.top, 22)
                }
            }
            .frame(maxWidth: .infinity).padding(.horizontal, 24).padding(.bottom, 16)
        }
        .scrollIndicators(.hidden).scrollBounceBehavior(.basedOnSize)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 2) {
                BigButton(title: fresh ? T("Zu Heute") : T("Fertig"), busy: false) { if fresh { state.selectedTab = 0 }; dismiss() }
                if fresh {
                    Button {
                        Haptics.tap(); dismiss()
                        // Erst dieses Fenster schließen lassen, dann das nächste öffnen.
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { state.noteTarget = .plan }
                    } label: {
                        Text(T("Schicht planen")).font(.pt(17, .bold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 50).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, 24).padding(.top, 10).padding(.bottom, 8).background(Palette.paper)
        }
        .pageBackground()
        .onAppear { withAnimation(calm ? nil : .spring(response: 0.5, dampingFraction: 0.72)) { shown = true } }
    }
}

/// Was einem frischen Objekt noch fehlt, auf der farbigen Karte bei „Heute". Jeder erledigte Schritt
/// verschwindet, mit der ersten geplanten Schicht ist es die normale Karte.
struct SiteSetupRows: View {
    @EnvironmentObject private var state: AppState
    let site: String
    let invitations: [Invitation]

    private var mates: [Member] {
        let me = state.me?.email.lowercased() ?? ""
        return (state.company?.members?.items ?? []).filter { $0.memberRole != "client" && $0.email.lowercased() != me && $0.accessState != "ausstehend" }
    }
    /// Erst die Einladungen aus diesem Objekt, sonst alle offenen.
    private var open: [Invitation] {
        let staff = invitations.filter { $0.role != "client" && !$0.expired }
        let here = staff.filter { ($0.site ?? "").lowercased() == site.lowercased() }
        return here.isEmpty ? (mates.isEmpty ? staff : []) : here
    }

    var body: some View {
        VStack(spacing: 8) {
            if !open.isEmpty {
                row("hourglass", open.count == 1 ? open[0].title : T("%d Personen", open.count), T("Einladung ausstehend")) {
                    UserDefaults.standard.set(0, forKey: "schifta.team.mode"); state.selectedTab = 1
                }
            } else if mates.isEmpty {
                row("person.fill", T("Mitarbeiter einladen"), T("Noch arbeitest du allein")) { state.noteTarget = .invite }
            }
            row("calendar", T("Schicht planen"), T("Noch keine Schicht")) { state.noteTarget = .plan }
        }
    }

    private func row(_ symbol: String, _ title: String, _ sub: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 12) {
                Image(systemName: symbol).font(.mark(16, .bold)).foregroundStyle(.white).frame(width: 40, height: 40).background(Color.white.opacity(0.18), in: Circle())
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(Typo.strong).foregroundStyle(.white).lineLimit(1).truncationMode(.middle)
                    Text(sub).font(Typo.small).foregroundStyle(.white.opacity(0.8)).lineLimit(1)
                }
                Spacer(minLength: 6)
                Image(systemName: "chevron.right").font(.mark(13, .bold)).foregroundStyle(.white.opacity(0.7))
            }
            .padding(.leading, 10).padding(.trailing, 18).frame(minHeight: 60)
            .background(Color.white.opacity(0.14), in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }
}
