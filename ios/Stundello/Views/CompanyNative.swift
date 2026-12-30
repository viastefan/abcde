import PhotosUI
import SwiftUI

// MARK: - Firma (`GET/POST /api/company`, `GET/PUT /api/automations`), Web: AdminView „firma"

private struct FirmResponse: Decodable {
    struct Site: Decodable, Identifiable, Hashable { var id: String; var name: String; var clientEmail: String? }
    struct Firm: Decodable { var name: String?; var inviteCode: String?; var logoUrl: String?; var ownerEmail: String?; var sites: LossyList<Site>? }
    var company: Firm?
    var isOwner: Bool?
    var members: LossyList<Member>?
}

struct CompanyNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var res: FirmResponse?
    @State private var autos: [String: Bool] = [:]
    @State private var autosMine = false
    @State private var loaded = false
    @State private var failed = false
    @State private var name = ""
    @State private var logoItem: PhotosPickerItem?
    @State private var logo: Logo?
    @State private var choosingLogo = false
    @State private var mail = ""
    @State private var busy = false
    @State private var copied = false
    private struct Logo: Identifiable { let id = UUID(); let image: UIImage }
    private struct Ok: Decodable {}
    private struct Sent: Decodable { var mailSent: Bool?; var invitePath: String? }
    private struct Automations: Decodable {
        struct Values: Decodable { var shiftReminder: Bool?; var weeklyReport: Bool?; var invoiceReminder: Bool?; var correctionAutoCheck: Bool? }
        var automations: Values?
        var isAdmin: Bool?
    }

    private var firm: FirmResponse.Firm? { res?.company }
    private var sites: [FirmResponse.Site] { firm?.sites?.items ?? [] }
    private var clients: [Member] { (res?.members?.items ?? []).filter { $0.memberRole == "client" } }
    private var switches: [(String, String, String)] {
        [("shiftReminder", T("Schicht-Erinnerungen"), T("Kurz vor Beginn ans Team")),
         ("weeklyReport", T("Wochenbericht"), T("Freitags an dich")),
         ("invoiceReminder", T("Rechnungs-Erinnerungen"), T("Wenn eine Rechnung offen ist")),
         ("correctionAutoCheck", T("Nachträge prüfen"), T("Was zum Plan passt, geht sofort durch"))]
    }

    var body: some View {
        AreaShell(title: T("Firma"), loaded: loaded, isEmpty: firm == nil, failed: failed, icon: "i3d-einstellungen", emptyTitle: T("Noch keine Firma"), emptyText: T("Leg zuerst deine Firma an."), onRefresh: load) {
            head
            if let code = firm?.inviteCode, !code.isEmpty { codeCard(code) }
            if !autos.isEmpty {
                SectionTitle(text: T("Läuft von selbst")).padding(.top, 18)
                Card(padding: 8) {
                    VStack(spacing: 0) {
                        ForEach(switches, id: \.0) { s in
                            Toggle(isOn: Binding(get: { autos[s.0] == true }, set: { flip(s.0, $0) })) {
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(s.1).font(Typo.strong).foregroundStyle(Palette.ink)
                                    Text(s.2).font(Typo.small).foregroundStyle(Palette.soft)
                                }
                            }
                            .tint(Palette.switchOn).padding(.horizontal, 12).frame(minHeight: 66).disabled(!autosMine)
                        }
                    }
                }
                if !autosMine { Text(T("Nur wem die Firma gehört, kann das ändern.")).font(Typo.small).foregroundStyle(Palette.soft) }
            }
            clientSection
        }
        .photosPicker(isPresented: $choosingLogo, selection: $logoItem, matching: .images)
        .onChange(of: logoItem) { _, i in
            guard let i else { return }
            Task {
                if let d = try? await i.loadTransferable(type: Data.self), let ui = UIImage(data: d) { logo = Logo(image: ui) }
                logoItem = nil
            }
        }
        .sheet(item: $logo) { l in
            AvatarEditorSheet(image: l.image) { out in
                guard let url = PhotoEncoder.dataURL(from: out, maxSide: 480, quality: 0.82) else { return }
                post(["action": "update", "logoUrl": url])
            }.presentationDetents(Metrics.tall).schiftaSheet()
        }
        .task { await load() }
    }

    private var head: some View {
        Card {
            HStack(spacing: 16) {
                Button { Haptics.tap(); choosingLogo = true } label: {
                    Group {
                        if let u = absoluteURL(firm?.logoUrl) { AsyncImage(url: u) { $0.image?.resizable().scaledToFill() } }
                        else { Text(String((firm?.name ?? "S").prefix(1)).uppercased()).font(.pt(28, .heavy)).foregroundStyle(Palette.ink) }
                    }
                    .frame(width: 72, height: 72).background(Palette.fill).clipShape(Circle())
                    .overlay(alignment: .bottomTrailing) {
                        Image(systemName: "pencil").font(.mark(11, .heavy)).foregroundStyle(Palette.startGlyph).frame(width: 26, height: 26).background(Palette.calm, in: Circle())
                    }
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Logo ändern"))
                VStack(alignment: .leading, spacing: 8) {
                    TextField(T("Firmenname"), text: $name).font(.pt(22, .heavy)).foregroundStyle(Palette.ink).submitLabel(.done).onSubmit(rename)
                    if changed { small(T("Speichern"), rename) }
                }
            }
        }
    }
    private var changed: Bool { let n = name.trimmingCharacters(in: .whitespaces); return !n.isEmpty && n != firm?.name }
    private func rename() { if changed { post(["action": "update", "name": name.trimmingCharacters(in: .whitespaces)]) } }

    private func codeCard(_ code: String) -> some View {
        Card {
            VStack(alignment: .leading, spacing: 12) {
                Text(T("Beitritts-Code")).font(Typo.small).foregroundStyle(Palette.soft)
                Text(code).font(.pt(30, .heavy)).monospaced().tracking(4).foregroundStyle(Palette.ink).textSelection(.enabled)
                HStack(spacing: 8) {
                    small(copied ? T("Kopiert") : T("Kopieren")) {
                        UIPasteboard.general.string = code; Haptics.notify(.success); copied = true
                        Task { try? await Task.sleep(nanoseconds: 1_800_000_000); copied = false }
                    }
                    ShareLink(item: T("Komm in unser Team bei Stundello. Code: %@", code)) {
                        Text(T("Teilen")).font(.pt(15, .heavy)).foregroundStyle(Palette.ink).padding(.horizontal, 18).frame(minHeight: 44).background(Palette.fill, in: Capsule())
                    }
                }
            }
        }
    }

    // Auftraggeber: sehen nur ihre Objekte
    @ViewBuilder private var clientSection: some View {
        SectionTitle(text: T("Auftraggeber")).padding(.top, 18)
        Text(T("Sie sehen nur ihre Objekte mit Kontrollen und Berichten.")).font(Typo.body).foregroundStyle(Palette.soft)
        ForEach(clients) { c in
            Card {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 12) {
                        Avatar(name: c.displayName, size: 44, email: c.email)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(c.displayName).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(c.email).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                        }
                        Spacer(minLength: 0)
                        Menu {
                            Button(T("Als Mitarbeiter führen")) { post(["action": "member.role", "email": c.email, "memberRole": "worker"]) }
                        } label: { Image(systemName: "ellipsis").font(.mark(16, .bold)).foregroundStyle(Palette.soft).frame(width: 44, height: 44) }.accessibilityLabel(T("Mehr"))
                    }
                    WrapRow(spacing: 8) {
                        ForEach(sites) { s in
                            let on = s.clientEmail?.lowercased() == c.email.lowercased()
                            PickChip(s.name, on: on) { post(["action": "site.client", "siteId": s.id, "clientEmail": on ? "" : c.email]) }
                        }
                    }
                }
            }
        }
        Card {
            VStack(alignment: .leading, spacing: 12) {
                TextField(T("E-Mail des Auftraggebers"), text: $mail).keyboardType(.emailAddress).textContentType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().fieldStyle()
                BigButton(title: T("Einladen"), busy: busy, go: invite).disabled(SiteGuest.clean(mail) == nil)
            }
        }
    }

    private func small(_ t: String, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Text(t).font(.pt(15, .heavy)).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 18).frame(minHeight: 44).background(Palette.smallKey, in: Capsule())
        }.buttonStyle(PressStyle())
    }

    private func invite() {
        guard let address = SiteGuest.clean(mail), !busy else { return }
        busy = true
        Task {
            do {
                let s: Sent = try await state.api.request("POST", "api/company", body: ["action": "invite", "email": address, "client": true])
                Haptics.notify(.success)
                state.notice = s.mailSent == true ? T("Einladung an %@ ist raus.", address) : T("Keine Mail verschickt. Teile den Beitritts-Code direkt.")
                mail = ""
                await load()
            } catch { state.notice = state.handle(error) }
            busy = false
        }
    }

    private func flip(_ key: String, _ on: Bool) {
        let old = autos[key]
        autos[key] = on
        Task {
            do { let _: Ok = try await state.api.request("PUT", "api/automations", body: [key: on]); Haptics.select() }
            catch { autos[key] = old; state.notice = state.handle(error) }
        }
    }

    private func post(_ body: [String: Any]) {
        Task {
            do { let _: Ok = try await state.api.request("POST", "api/company", body: body); Haptics.notify(.success); await load(); await state.refreshCompany() }
            catch { state.notice = state.handle(error) }
        }
    }

    private func load() async {
        do {
            let r: FirmResponse = try await state.api.get("api/company")
            if name.isEmpty || name == firm?.name { name = r.company?.name ?? "" }
            withAnimation(.schifta) { res = r }
            failed = false
        } catch { failed = res == nil && !(error is CancellationError); state.handle(error) }
        if let a: Automations = try? await state.api.get("api/automations"), let v = a.automations {
            autos = ["shiftReminder": v.shiftReminder ?? false, "weeklyReport": v.weeklyReport ?? false, "invoiceReminder": v.invoiceReminder ?? false, "correctionAutoCheck": v.correctionAutoCheck ?? false]
            autosMine = a.isAdmin == true
        }
        loaded = true
    }
}
