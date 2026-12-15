import SwiftUI

/// Eine offene Einladung. Server: `GET /api/admin/invitations` (Liste) und `?email=` (mit Verlauf).
struct Invitation: Decodable, Identifiable, Equatable {
    struct Step: Decodable, Equatable {
        var at: String
        /// "created" | "resent"
        var kind: String
        var by: String?
        var mailSent: Bool?
    }
    var email: String
    var name: String?
    /// "worker" | "client" | "admin"
    var role: String?
    /// "konto" (Anmeldung mit Code) | "link" (Einladungslink per Mail)
    var via: String?
    var by: String?
    var createdAt: String?
    var lastSentAt: String?
    var mailSent: Bool?
    var expiresAt: String?
    /// "offen" | "abgelaufen"
    var state: String?
    var token: String?
    var phone: String?
    var startDate: String?
    var weeklyHours: Double?
    var steps: [Step]?

    var id: String { email.lowercased() }
    var title: String { (name?.isEmpty == false ? name : nil) ?? email }
    var expired: Bool { state == "abgelaufen" }
    var symbol: String { expired ? "clock.badge.exclamationmark" : mailSent == false ? "exclamationmark.triangle" : "hourglass" }
    var line: String {
        if expired { return T("Einladung abgelaufen") }
        if mailSent == false { return T("Mail nicht verschickt") }
        let when = Fmt.stamp(iso: lastSentAt ?? createdAt)
        return when.isEmpty ? T("Anmeldung offen") : T("Gesendet: %@", when)
    }
    var roleName: String {
        switch role {
        case "admin": return T("Admin")
        case "client": return T("Kunde")
        default: return T("Mitarbeiter")
        }
    }
}

struct InvitationsResponse: Decodable { var invitations: LossyList<Invitation>? }
private struct InvitationResponse: Decodable { var invitation: Invitation? }

/// Alle Einzelheiten einer Einladung (Stefan, 16.12.2026, 0:43 Uhr): wann, worüber, von wem,
/// Stand und Verlauf. Darunter erneut senden, Link teilen, zurückziehen.
struct InvitationSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var invitation: Invitation
    let changed: () async -> Void
    @State private var busy = false
    @State private var asking = false
    @State private var note: String?
    @State private var error: String?
    @State private var shared: SharedFile?

    fileprivate struct Answer: Decodable { var mailSent: Bool? }

    init(invitation: Invitation, changed: @escaping () async -> Void) {
        _invitation = State(initialValue: invitation)
        self.changed = changed
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                head
                facts
                if let steps = invitation.steps, !steps.isEmpty { history(steps) }
                if let error { Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 30).padding(.bottom, 16)
        }
        .overlay(alignment: .top) { Capsule().fill(Palette.ink.opacity(0.2)).frame(width: 38, height: 5).padding(.top, 5).allowsHitTesting(false).accessibilityHidden(true) }
        .scrollBounceBehavior(.basedOnSize)
        .safeAreaInset(edge: .bottom, spacing: 0) { actions }
        .pageBackground()
        .task { await load() }
        .sheet(item: $shared) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
        .confirmationDialog(T("Einladung zurückziehen?"), isPresented: $asking, titleVisibility: .visible) {
            Button(T("Zurückziehen"), role: .destructive) { revoke() }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: {
            Text(T("%@ kann danach nicht mehr beitreten. Du kannst jederzeit neu einladen.", invitation.title))
        }
    }

    private var head: some View {
        HStack(spacing: 16) {
            Avatar(name: invitation.title, size: 64, email: invitation.email)
            VStack(alignment: .leading, spacing: 4) {
                Text(invitation.title).font(.pt(26, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink).lineLimit(2).minimumScaleFactor(0.7)
                Label(note ?? (invitation.expired ? T("Einladung abgelaufen") : invitation.mailSent == false ? T("Mail nicht verschickt") : T("Wartet auf die erste Anmeldung")),
                      systemImage: note == nil ? invitation.symbol : "checkmark")
                    .font(Typo.body.weight(.semibold)).foregroundStyle(Palette.soft)
                    .contentTransition(.opacity)
            }
        }
    }

    private var rows: [(String, String)] {
        var out: [(String, String)] = [(T("Rolle"), invitation.roleName)]
        if invitation.title != invitation.email { out.append((T("E-Mail"), invitation.email)) }
        if let v = invitation.via { out.append((T("Worüber"), v == "link" ? T("E-Mail mit Einladungslink") : T("E-Mail, Anmeldung mit Code"))) }
        if let by = invitation.by, !by.isEmpty { out.append((T("Eingeladen von"), by)) }
        let first = full(invitation.createdAt)
        if !first.isEmpty { out.append((T("Eingeladen am"), first)) }
        let last = full(invitation.lastSentAt)
        if !last.isEmpty, last != first { out.append((T("Zuletzt gesendet"), last)) }
        if let sent = invitation.mailSent { out.append((T("Mail"), sent ? T("Verschickt") : T("Nicht verschickt"))) }
        let until = full(invitation.expiresAt)
        if !until.isEmpty { out.append((T("Link gültig bis"), until)) }
        if let p = invitation.phone, !p.isEmpty { out.append((T("Telefon"), p)) }
        if let h = invitation.weeklyHours, h > 0 { out.append((T("Wochenstunden"), h.formatted(.number.locale(Locale(identifier: L10n.shared.localeIdentifier))))) }
        return out
    }

    private func full(_ iso: String?) -> String {
        guard let d = ISODate.parse(iso) else { return "" }
        return Fmt.date(d) + ", " + Fmt.time(d)
    }

    private var facts: some View {
        VStack(spacing: 0) {
            ForEach(rows, id: \.0) { r in
                HStack(alignment: .firstTextBaseline, spacing: 16) {
                    Text(r.0).font(Typo.body).foregroundStyle(Palette.soft)
                    Spacer(minLength: 8)
                    Text(r.1).font(Typo.strong).foregroundStyle(Palette.ink).multilineTextAlignment(.trailing).textSelection(.enabled)
                }
                .padding(.vertical, 12)
                .accessibilityElement(children: .combine)
            }
        }
        .padding(.horizontal, 20).padding(.vertical, 8)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
    }

    private func history(_ steps: [Invitation.Step]) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(T("Verlauf")).font(.pt(20, .heavy)).foregroundStyle(Palette.ink)
            ForEach(Array(steps.enumerated()), id: \.offset) { _, s in
                HStack(alignment: .top, spacing: 14) {
                    Image(systemName: s.kind == "created" ? "paperplane.fill" : "arrow.clockwise").font(.mark(14, .bold)).foregroundStyle(Palette.ink)
                        .frame(width: 38, height: 38).background(Palette.fill, in: Circle())
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.kind == "created" ? T("Eingeladen") : T("Erneut gesendet")).font(Typo.strong).foregroundStyle(Palette.ink)
                        Text([full(s.at), s.by ?? "", s.mailSent == false ? T("Mail nicht verschickt") : ""].filter { !$0.isEmpty }.joined(separator: " · "))
                            .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
        }
    }

    private var actions: some View {
        VStack(spacing: 4) {
            Button(action: resend) {
                Group { if busy { ProgressView().tint(Palette.startGlyph) } else { Text(T("Erneut senden")) } }
                    .font(.pt(18, .heavy)).foregroundStyle(Palette.startGlyph)
                    .frame(maxWidth: .infinity, minHeight: 58).background(Palette.ink, in: Capsule())
            }
            .buttonStyle(PressStyle()).disabled(busy)
            HStack(spacing: 8) {
                if let t = invitation.token, !invitation.expired {
                    quiet(T("Link teilen"), Palette.soft) { if let u = absoluteURL("/einladung/" + t) { shared = SharedFile(url: u) } }
                }
                quiet(T("Zurückziehen"), Palette.danger) { asking = true }
            }
            .disabled(busy)
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.top, 10).padding(.bottom, 8)
        .background(Palette.paper)
    }

    private func quiet(_ t: String, _ tint: Color, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Text(t).font(.pt(17, .bold)).foregroundStyle(tint).frame(maxWidth: .infinity, minHeight: 50).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func load() async {
        if let r: InvitationResponse = try? await state.api.get("api/admin/invitations", query: ["email": invitation.email]), let i = r.invitation {
            withAnimation(.schifta) { invitation = i }
        }
    }

    private func resend() {
        guard !busy else { return }
        busy = true; error = nil
        Task {
            defer { busy = false }
            do {
                let a: Answer
                if let t = invitation.token {
                    a = try await state.api.request("POST", "api/company", body: ["action": "invite.resend", "token": t])
                } else {
                    a = try await state.api.request("PATCH", "api/admin/members", body: ["action": "resetAccess", "email": invitation.email])
                }
                Haptics.notify(a.mailSent == false ? .warning : .success)
                await load()
                withAnimation(.schifta) { note = a.mailSent == false ? nil : T("Einladung ist raus") }
                await changed()
            } catch {
                Haptics.notify(.error)
                self.error = error.localizedDescription
            }
        }
    }

    private func revoke() {
        guard !busy else { return }
        busy = true; error = nil
        Task {
            defer { busy = false }
            do {
                var body: [String: Any] = ["action": "member.remove", "email": invitation.email]
                if let t = invitation.token { body = ["action": "invite.revoke", "token": t] }
                let _: Answer = try await state.api.request("POST", "api/company", body: body)
                Haptics.notify(.success)
                await changed()
                dismiss()
            } catch {
                Haptics.notify(.error)
                self.error = error.localizedDescription
            }
        }
    }
}
