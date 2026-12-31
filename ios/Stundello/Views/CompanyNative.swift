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
    /// Einladungs-Link des Auftraggebers, wenn die Mail nicht rausging.
    @State private var shared: SharedFile?
    /// Rechte ändern oder Zugang beenden fragt immer vorher.
    @State private var asking: ApproveAsk?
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
    private var switches: [(String, String, String, String)] {
        [("shiftReminder", T("Schicht-Erinnerungen"), T("Kurz vor Beginn ans Team"), "bell"),
         ("weeklyReport", T("Wochenbericht"), T("Freitags an dich"), "chart.bar"),
         ("invoiceReminder", T("Rechnungs-Erinnerungen"), T("Wenn eine Rechnung offen ist"), "doc.text"),
         ("correctionAutoCheck", T("Nachträge prüfen"), T("Was zum Plan passt, geht sofort durch"), "clock.arrow.circlepath")]
    }
    /// Das Team ohne Auftraggeber, für die Gesichter im Kopf.
    private var team: [Member] { (res?.members?.items ?? []).filter { $0.memberRole != "client" } }

    var body: some View {
        AreaShell(title: T("Firma"), loaded: loaded, isEmpty: firm == nil, failed: failed, icon: "i3d-einstellungen", emptyTitle: T("Noch keine Firma"), emptyText: T("Leg zuerst deine Firma an."), onRefresh: load) {
            head
            if let code = firm?.inviteCode, !code.isEmpty { codeCard(code) }
            if !autos.isEmpty {
                SectionTitle(text: T("Läuft von selbst")).padding(.top, 18)
                // Jede Zeile mit Zeichen, gleichem Abstand und Text, der umbricht statt zu drängen (Stefan, 31.12.2026, 03:45).
                VStack(spacing: 0) {
                    ForEach(switches, id: \.0) { s in
                        Toggle(isOn: Binding(get: { autos[s.0] == true }, set: { flip(s.0, $0) })) {
                            HStack(spacing: 14) {
                                Image(systemName: s.3).font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(s.1).font(Typo.row).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                                    Text(s.2).font(Typo.rowSmall).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                                }
                            }
                        }
                        .tint(Palette.switchOn).padding(.horizontal, 16).padding(.vertical, 11).frame(minHeight: 64).disabled(!autosMine)
                    }
                }
                .padding(.vertical, 4).cardGround(26).environment(\.onCard, true)
                if !autosMine { Text(T("Nur wem die Firma gehört, kann das ändern.")).font(Typo.small).foregroundStyle(Palette.soft) }
            }
            // Regel der Firma (Stefan, 30.12.2026, J4): ohne unterschriebenen Vertrag startet keine Schicht. Steht nur da, wenn der Server sie kennt.
            if let on = signRule {
                SectionTitle(text: T("Regeln")).padding(.top, 18)
                Toggle(isOn: Binding(get: { on }, set: { setSignRule($0) })) {
                    HStack(spacing: 14) {
                        Image(systemName: "signature").font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(T("Start erst nach Unterschrift")).font(Typo.row).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                            Text(T("Ohne unterschriebenen Vertrag startet keine Schicht")).font(Typo.rowSmall).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
                .tint(Palette.switchOn).padding(.horizontal, 16).padding(.vertical, 11).frame(minHeight: 64)
                .padding(.vertical, 4).cardGround(26).environment(\.onCard, true)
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
        .sheet(item: $shared) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
        .approveSheet($asking)
        .task { await load() }
    }

    /// Der Kopf der Firma (Stefan, 31.12.2026, 03:45: „richtig geil darstellen"): Logo groß wie ein App-Zeichen, der Name als
    /// Überschrift, darunter in einer Zeile, wie groß die Firma ist, und die Gesichter des Teams. Grund wie die eigene Karte:
    /// dezentes weißes Liquid mit der Figur der Leitung.
    private var head: some View {
        let plan = state.company?.company?.mine ?? "free"
        let facts = [team.count == 1 ? T("1 Person") : T("%d Personen", team.count), sites.count == 1 ? T("1 Objekt") : T("%d Objekte", sites.count)]
        return VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .top, spacing: 12) {
                Button { Haptics.tap(); choosingLogo = true } label: {
                    Group {
                        if let u = absoluteURL(firm?.logoUrl) { AsyncImage(url: u) { $0.image?.resizable().scaledToFill() } }
                        else { Text(String((firm?.name ?? "S").prefix(1)).uppercased()).font(.pt(34, .heavy)).foregroundStyle(Palette.ink) }
                    }
                    .frame(width: 84, height: 84).background(Palette.surface).clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                    .shadow(color: .black.opacity(0.08), radius: 14, y: 6)
                    .overlay(alignment: .bottomTrailing) {
                        Image(systemName: "pencil").font(.mark(11, .heavy)).foregroundStyle(Palette.ink).frame(width: 28, height: 28)
                            .background(Palette.surface, in: Circle()).shadow(color: .black.opacity(0.12), radius: 5, y: 2).offset(x: 6, y: 6)
                    }
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Logo ändern"))
                Spacer(minLength: 0)
                if plan != "free" { TarifTag(tarif: plan, onCard: true) }
            }
            VStack(alignment: .leading, spacing: 4) {
                TextField(T("Firmenname"), text: $name).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(PlanGround.ink(plan)).tint(PlanGround.ink(plan)).submitLabel(.done).onSubmit(rename)
                Text(facts.joined(separator: " · ")).font(.pt(15, .medium)).foregroundStyle(PlanGround.soft(plan)).lineLimit(2).multilineTextAlignment(.leading)
                if changed { small(T("Speichern"), rename).padding(.top, 6) }
            }
            if team.count > 1 {
                HStack(spacing: -8) {
                    ForEach(team.prefix(7)) { m in Avatar(name: m.displayName, size: 34, email: m.email, live: false) }
                    if team.count > 7 {
                        Text("+\(team.count - 7)").font(.pt(14, .semibold)).foregroundStyle(Palette.ink).frame(height: 34).padding(.horizontal, 11)
                            .background(Palette.surface, in: Capsule()).padding(.leading, 14)
                    }
                }
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        // Dieselbe Farbe wie die Karte: Free grau, Plus blau, Ultra lebendig.
        .background { PlanGround(tarif: plan) }
        .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
    }
    private var changed: Bool { let n = name.trimmingCharacters(in: .whitespaces); return !n.isEmpty && n != firm?.name }
    private func rename() { if changed { post(["action": "update", "name": name.trimmingCharacters(in: .whitespaces)]) } }

    /// Der Code in einzelnen Feldern, darunter zwei gleich breite Tasten.
    private func codeCard(_ code: String) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(T("Beitritts-Code")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
            HStack(spacing: 6) {
                ForEach(Array(code.enumerated()), id: \.offset) { _, letter in
                    Text(String(letter)).font(.pt(24, .heavy)).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 54).background(Palette.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
            }
            .textMenu(code)
            .accessibilityElement(children: .ignore).accessibilityLabel(T("Beitritts-Code") + " " + code)
            HStack(spacing: 8) {
                Button {
                    UIPasteboard.general.string = code; Haptics.notify(.success); copied = true
                    Task { try? await Task.sleep(nanoseconds: 1_800_000_000); copied = false }
                } label: { codeKey(copied ? "checkmark" : "doc.on.doc", copied ? T("Kopiert") : T("Kopieren")) }
                .buttonStyle(PressStyle())
                ShareLink(item: T("Komm in unser Team bei Stundello. Code: %@", code)) { codeKey("square.and.arrow.up", T("Teilen")) }
                    .buttonStyle(PressStyle())
            }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(26).environment(\.onCard, true)
    }

    private func codeKey(_ symbol: String, _ title: String) -> some View {
        HStack(spacing: 7) {
            Image(systemName: symbol).font(.mark(14, .semibold)).contentTransition(.symbolEffect(.replace))
            Text(title).font(.pt(15, .semibold)).lineLimit(1)
        }
        .foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 44).background(Palette.fill, in: Capsule()).contentShape(Capsule())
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
                            Button { asking = toTeam(c) } label: { Label(T("Als Mitarbeiter führen"), systemImage: "person.2") }
                            Button(role: .destructive) { asking = goodbye(c) } label: { Label(T("Zugang beenden"), systemImage: "xmark.circle") }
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

    private func toTeam(_ c: Member) -> ApproveAsk {
        ApproveAsk(title: T("Als Mitarbeiter führen?"), name: c.displayName, email: c.email, line: T("Auftraggeber"),
                   effects: [T("Sieht danach Team, Plan und Chat."), T("Die Objekte als Auftraggeber fallen weg.")], button: T("Ändern")) {
            post(["action": "member.role", "email": c.email, "memberRole": "worker"])
        }
    }
    private func goodbye(_ c: Member) -> ApproveAsk {
        ApproveAsk(title: T("Zugang beenden?"), name: c.displayName, email: c.email, line: T("Auftraggeber"),
                   effects: [T("Sieht ab sofort nichts mehr von deiner Firma."), T("Zurück geht es nur mit einer neuen Einladung.")], button: T("Zugang beenden")) {
            post(["action": "member.remove", "email": c.email, "plan": ["mode": "cancel"]])
        }
    }

    private func invite() {
        guard let address = SiteGuest.clean(mail), !busy else { return }
        busy = true
        Task {
            do {
                let s: Sent = try await state.api.request("POST", "api/company", body: ["action": "invite", "email": address, "client": true])
                Haptics.notify(.success)
                // Ohne Mail den Link teilen, nie den Beitritts-Code: mit dem käme der Auftraggeber als Mitarbeiter ins Team.
                if s.mailSent != true, let u = absoluteURL(s.invitePath) { shared = SharedFile(url: u) } else { state.notice = T("Einladung an %@ ist raus.", address) }
                mail = ""
                await load()
            } catch { state.notice = state.handle(error) }
            busy = false
        }
    }

    @State private var signRule: Bool?
    private struct SignRule: Decodable { var role: String?; var startNachUnterschrift: Bool? }

    private func setSignRule(_ on: Bool) {
        let old = signRule
        signRule = on
        Task {
            do {
                let r: SignRule = try await state.api.request("POST", "api/employment", body: ["action": "startRule", "startNachUnterschrift": on])
                if let now = r.startNachUnterschrift { signRule = now; Haptics.select() } else { signRule = old }
            } catch { signRule = old; state.notice = state.handle(error) }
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
        if let r: SignRule = try? await state.api.get("api/employment"), r.role == "lead" { signRule = r.startNachUnterschrift }
        loaded = true
    }
}
