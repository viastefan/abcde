import QuickLook
import SwiftUI

// Bausteine der Objekt-Seite (31.12.2026): eine Taste neben jeder Überschrift, die Blätter „Vor Ort" und „Auftraggeber" und alles,
// was am Objekt abgelegt ist (Stefan, 30.12.2026, 04:01: „Verträge und alles, was zum Objekt gehört, immer am Objekt ablegen").

/// Die eine kleine Taste rechts neben einer Abschnitts-Überschrift, auf der ganzen Objekt-Seite gleich
/// (Stefan, 31.12.2026, 00:03: „alles gleich gestalten").
struct SectionKeyLabel: View {
    let title: String
    var symbol: String? = nil
    var body: some View {
        HStack(spacing: 6) {
            if let symbol { Image(systemName: symbol).font(.mark(12, .bold)) }
            Text(title).font(.pt(15, .semibold)).lineLimit(1).fixedSize()
        }
        .foregroundStyle(Palette.ink).padding(.horizontal, 14).frame(minHeight: 36).background(Palette.fill, in: Capsule())
        .contentShape(Capsule())
    }
}

struct SectionKey: View {
    let title: String
    var symbol: String? = nil
    let go: () -> Void
    var body: some View {
        Button { Haptics.tap(); go() } label: { SectionKeyLabel(title: title, symbol: symbol) }.buttonStyle(PressStyle())
    }
}

/// Eine Zeile in einer Karte der Objekt-Seite: Linien-Zeichen, Wort, rechts leise ein Wert.
struct SiteLine: View {
    let symbol: String
    let title: String
    var value: String = ""
    var strong = false
    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: symbol).font(.mark(17, .regular)).foregroundStyle(Palette.ink).frame(width: 26)
            Text(title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
            Spacer(minLength: 8)
            if !value.isEmpty { Text(value).font(.pt(15, .medium)).foregroundStyle(strong ? Palette.danger : Palette.soft).lineLimit(1).minimumScaleFactor(0.85) }
        }
        .padding(.horizontal, 16).frame(minHeight: 54).contentShape(Rectangle())
    }
}

/// Ein Feld mit seinem Namen darüber.
private struct NamedField: View {
    let name: String
    let hint: String
    @Binding var text: String
    var lines = 4
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(name).sectionHead()
            TextField(name, text: $text, prompt: Text(hint).foregroundStyle(Palette.faint), axis: .vertical).lineLimit(1...lines).fieldStyle()
        }
    }
}

// MARK: - Vor Ort

/// Zugang, Alarm, WLAN, Parken, wer da ist. Sehen dürfen es nur die Leitung und wer hier eingeteilt ist, das prüft der Server.
struct SiteHintsSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let siteId: String
    let hints: ObjectDetailResponse.Hints?
    @State private var access = ""
    @State private var alarm = ""
    @State private var parking = ""
    @State private var onSite = ""
    @State private var wifi = ""
    @State private var wifiKey = ""
    @State private var materials = ""
    @State private var todo = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    var body: some View {
        FormSheet(title: T("Vor Ort"), button: T("Speichern"), ready: true, busy: busy, error: error, go: save) {
            NamedField(name: T("Zugang"), hint: T("Schlüssel im Kasten am Hintereingang"), text: $access)
            NamedField(name: T("Alarm"), hint: T("Erst Alarm ausschalten"), text: $alarm)
            NamedField(name: T("Zu tun"), hint: T("Worauf es hier ankommt"), text: $todo, lines: 8)
            NamedField(name: T("Ansprechperson"), hint: T("Name und Nummer"), text: $onSite)
            NamedField(name: T("Parken"), hint: T("Im Hof, Platz 3"), text: $parking)
            NamedField(name: T("Material"), hint: T("Im Abstellraum links"), text: $materials)
            VStack(alignment: .leading, spacing: 8) {
                Text(T("WLAN")).sectionHead()
                HStack(spacing: 8) {
                    TextField(T("Name"), text: $wifi).autocorrectionDisabled().textInputAutocapitalization(.never).fieldStyle()
                    TextField(T("Passwort"), text: $wifiKey).autocorrectionDisabled().textInputAutocapitalization(.never).fieldStyle()
                }
            }
        }
        .onAppear {
            guard let h = hints else { return }
            access = h.access ?? ""; alarm = h.alarmHint ?? ""; parking = h.parking ?? ""; onSite = h.onSite ?? ""
            wifi = h.wifiName ?? ""; wifiKey = h.wifiPassword ?? ""; materials = h.materials ?? ""; todo = h.todo ?? ""
        }
    }

    private func save() {
        guard !busy else { return }
        busy = true; error = nil
        let h: [String: String] = ["access": access, "alarmHint": alarm, "parking": parking, "onSite": onSite, "wifiName": wifi, "wifiPassword": wifiKey, "materials": materials, "todo": todo]
        let body: [String: Any] = ["action": "file.save", "siteId": siteId, "hints": h]
        Task {
            do {
                let _: Ok = try await state.api.request("POST", "api/objects", body: body)
                Haptics.notify(.success)
                dismiss()
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}

// MARK: - Auftraggeber

/// Wer den Auftrag gibt: Firma, Mensch, Telefon, E-Mail, Rechnungsadresse. Sieht nur die Leitung. Eine Einladung geht hier nicht raus.
struct SiteCustomerSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let siteId: String
    let customer: ObjectDetailResponse.Customer?
    @State private var company = ""
    @State private var person = ""
    @State private var phone = ""
    @State private var mail = ""
    @State private var bill = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    private var cleanMail: String { mail.trimmingCharacters(in: .whitespaces) }
    private var mailOk: Bool { cleanMail.isEmpty || SiteGuest.clean(cleanMail) != nil }
    private var some: Bool { ![company, person, phone, cleanMail, bill].allSatisfy { $0.trimmingCharacters(in: .whitespaces).isEmpty } }

    var body: some View {
        FormSheet(title: T("Auftraggeber"), button: T("Speichern"), ready: some || customer != nil, busy: busy, error: error, go: save) {
            NamedField(name: T("Firma"), hint: T("Praxis Dr. Sommer"), text: $company, lines: 2)
            NamedField(name: T("Ansprechperson"), hint: T("Vor- und Nachname"), text: $person, lines: 2)
            VStack(alignment: .leading, spacing: 8) {
                Text(T("Telefon")).sectionHead()
                TextField(T("Telefon"), text: $phone).keyboardType(.phonePad).textContentType(.telephoneNumber).fieldStyle()
            }
            VStack(alignment: .leading, spacing: 8) {
                Text(T("E-Mail")).sectionHead()
                TextField(T("E-Mail"), text: $mail).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().fieldStyle()
            }
            NamedField(name: T("Rechnungsadresse"), hint: T("Straße, Postleitzahl, Ort"), text: $bill)
        }
        .onAppear {
            guard let c = customer else { return }
            company = c.company ?? ""; person = c.contactName ?? ""; phone = c.phone ?? ""; mail = c.email ?? ""; bill = c.billingAddress ?? ""
        }
    }

    private func save() {
        guard !busy else { return }
        guard mailOk else { error = T("Diese E-Mail-Adresse stimmt nicht."); Haptics.notify(.error); return }
        busy = true; error = nil
        let c: [String: String] = ["company": company, "contactName": person, "phone": phone, "email": cleanMail, "billingAddress": bill]
        let body: [String: Any] = ["action": "file.save", "siteId": siteId, "customer": c]
        Task {
            do {
                let _: Ok = try await state.api.request("POST", "api/objects", body: body)
                Haptics.notify(.success)
                dismiss()
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}

// MARK: - Am Objekt abgelegt

/// Verträge und Dateien, die zu diesem Objekt gehören, für die Leitung mit „Ablegen". Darunter, was sonst an diesem Objekt steht:
/// Kontrollen, Beanstandungen, Formulare und Schlüssel. Was man sehen darf, entscheidet der Server.
struct SiteDocsSection: View {
    @EnvironmentObject private var state: AppState
    let site: String
    /// Anzahl je Bereich aus der Objekt-Akte (nur Leitung).
    var filed: ObjectDetailResponse.Filed? = nil
    @State private var docs: [DocRow] = []
    @State private var res: AgreementsResponse?
    @State private var openId: String?
    @State private var file: URL?
    @State private var loading: String?
    @State private var writing = false
    @State private var scanning = false
    @State private var removing: DocRow?
    private struct Pick: Identifiable { var id: String }
    private struct Ignore: Decodable {}

    private var lead: Bool { state.lens == .admin }
    private var signs: [AgreementItem] { (res?.agreements?.items ?? []).filter { ($0.siteName ?? "").lowercased() == site.lowercased() } }
    private var people: [AgreementsResponse.Person] { res?.people?.items ?? [] }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if lead || !docs.isEmpty || !signs.isEmpty {
                HStack {
                    Text(T("Dokumente")).sectionHead()
                    Spacer(minLength: 8)
                    if lead, !(docs.isEmpty && signs.isEmpty) { fileMenu { SectionKeyLabel(title: T("Ablegen"), symbol: "plus") } }
                }
                if docs.isEmpty && signs.isEmpty {
                    fileMenu { SiteLine(symbol: "doc.badge.plus", title: T("Vertrag oder Datei ablegen")).cardGround(26).environment(\.onCard, true) }
                } else {
                    VStack(spacing: 0) {
                        ForEach(signs) { a in
                            row("signature", a.title, status(a), red: a.status == "declined", busy: false) { openId = a.id }
                        }
                        ForEach(docs) { d in
                            let name = d.fileName ?? d.title ?? ""
                            row(SiteFiles.symbol(name), d.title ?? name, who(d), red: false, busy: loading == d.id) { open(d, name) }
                                .contextMenu { if lead { actions(d) } }
                        }
                    }
                    .padding(.vertical, 4).cardGround(26).environment(\.onCard, true)
                }
            }
            if lead { others }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .quickLookPreview($file)
        .sheet(item: Binding(get: { openId.map { Pick(id: $0) } }, set: { openId = $0?.id }), onDismiss: { Task { await load() } }) { p in
            AgreementSheet(id: p.id).presentationDetents([.large]).schiftaSheet()
        }
        .sheet(isPresented: $writing, onDismiss: { Task { await load() } }) {
            AgreementNewSheet(people: people, templates: res?.templates?.items ?? [], lead: res?.lead == true, company: res?.company, preset: site) { id in after(id) }
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
        .sheet(isPresented: $scanning, onDismiss: { Task { await load() } }) {
            DocScanSheet(lead: res?.lead == true, people: people, site: site) { id in if let id { after(id) } }
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
        .alert(T("Dokument löschen?"), isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } })) {
            Button(T("Löschen"), role: .destructive) { if let d = removing { remove(d) } }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(removing?.title ?? removing?.fileName ?? "") }
        .task(id: site) { await load() }
    }

    private func fileMenu<L: View>(@ViewBuilder label: () -> L) -> some View {
        Menu {
            Button { writing = true } label: { Label(T("Vertrag schreiben"), systemImage: "square.and.pencil") }
            Button { scanning = true } label: { Label(T("Dokument ablegen"), systemImage: "doc.viewfinder") }
        } label: { label() }
        .buttonStyle(PressStyle()).disabled(res == nil)
    }

    /// Kontrollen, Beanstandungen, Formulare, Schlüssel: nur, was es hier wirklich gibt.
    @ViewBuilder private var others: some View {
        let f = filed
        let checks = f?.inspections?.count ?? 0, faults = f?.complaints?.count ?? 0, open = f?.complaints?.open ?? 0
        let forms = f?.forms?.count ?? 0, keys = f?.keys?.count ?? 0
        if checks + faults + forms + keys > 0 {
            VStack(spacing: 0) {
                if checks > 0 { NavigationLink { InspectionsNativeView(only: site) } label: { SiteLine(symbol: "checklist.checked", title: T("Kontrollen"), value: "\(checks)") }.buttonStyle(PressStyle()) }
                if faults > 0 {
                    NavigationLink { ComplaintsNativeView(only: site) } label: { SiteLine(symbol: "exclamationmark.bubble", title: T("Beanstandungen"), value: open > 0 ? T("%d offen", open) : "\(faults)", strong: open > 0) }.buttonStyle(PressStyle())
                }
                if forms > 0 { NavigationLink { FormsNativeView(only: site) } label: { SiteLine(symbol: "list.bullet.clipboard", title: T("Formulare"), value: "\(forms)") }.buttonStyle(PressStyle()) }
                if keys > 0 { NavigationLink { KeysView(only: site) } label: { SiteLine(symbol: "key", title: T("Schlüssel"), value: "\(keys)") }.buttonStyle(PressStyle()) }
            }
            .padding(.vertical, 4).cardGround(26).environment(\.onCard, true)
        }
    }

    @ViewBuilder private func actions(_ d: DocRow) -> some View {
        // Ein persönliches Dokument bleibt bei der Person und der Leitung.
        if (d.ownerEmail ?? "").isEmpty {
            let team = d.visibility != "lead"
            Button { share(d) } label: { Label(team ? T("Nur für die Leitung") : T("Dem Team zeigen"), systemImage: team ? "lock" : "person.2") }
        }
        Button(role: .destructive) { removing = d } label: { Label(T("Löschen"), systemImage: "trash") }
    }

    private func who(_ d: DocRow) -> String? {
        guard lead else { return nil }
        if let mail = d.ownerEmail, !mail.isEmpty {
            let name = state.company?.members?.items.first { $0.email.lowercased() == mail.lowercased() }?.displayName ?? mail
            return Who.shown(name, mail)
        }
        return d.visibility == "lead" ? T("Nur Leitung") : T("Fürs Team")
    }

    private func status(_ a: AgreementItem) -> String {
        let name = lead ? Who.shown(a.person.name, a.person.email) : ""
        let word: String
        switch a.status {
        case "signed": word = T("Unterschrieben")
        case "declined": word = T("Abgelehnt")
        case "withdrawn": word = T("Zurückgezogen")
        default: word = a.myTurn ? T("Du bist dran") : T("Offen")
        }
        return [name, word].filter { !$0.isEmpty }.joined(separator: ", ")
    }

    private func row(_ symbol: String, _ title: String, _ text: String?, red: Bool, busy: Bool, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 14) {
                Group { if busy { ProgressView() } else { Image(systemName: symbol).font(.mark(17, .regular)).foregroundStyle(Palette.ink) } }.frame(width: 26)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                    if let text { Text(text).font(Typo.small).foregroundStyle(red ? Palette.danger : Palette.soft).lineLimit(1) }
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 16).padding(.vertical, 9).frame(minHeight: 58).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    /// Erst das eine Blatt schließen lassen, dann das nächste öffnen.
    private func after(_ id: String) {
        Task { try? await Task.sleep(for: .milliseconds(450)); openId = id }
    }

    private func open(_ d: DocRow, _ name: String) {
        guard loading == nil else { return }
        loading = d.id
        Task {
            do { file = try await SiteFiles.open(d.id, name: name, api: state.api) } catch { state.notice = state.handle(error) }
            loading = nil
        }
    }

    private func share(_ d: DocRow) {
        let next = d.visibility == "lead" ? "team" : "lead"
        Task {
            do {
                let _: Ignore = try await state.api.request("PATCH", "api/documents", body: ["action": "visibility", "id": d.id, "visibility": next])
                if let i = docs.firstIndex(where: { $0.id == d.id }) { withAnimation(.schifta) { docs[i].visibility = next } }
                Haptics.notify(.success)
            } catch { state.notice = state.handle(error) }
        }
    }

    private func remove(_ d: DocRow) {
        Task {
            do {
                let _: Ignore = try await state.api.request("PATCH", "api/documents", body: ["action": "delete", "id": d.id])
                withAnimation(.schifta) { docs.removeAll { $0.id == d.id } }
                Haptics.notify(.success)
            } catch { state.notice = state.handle(error) }
        }
    }

    private func load() async {
        let key = site.lowercased()
        do {
            let r: DocsResponse = try await state.api.get("api/documents")
            withAnimation(.schifta) { docs = (r.documents?.items ?? []).filter { ($0.siteName ?? "").lowercased() == key } }
            let a: AgreementsResponse = try await state.api.get("api/agreements")
            withAnimation(.schifta) { res = a }
        } catch {
            // Ohne Netz sagt es schon die Seite selbst, hier bleibt einfach stehen, was da war.
        }
    }
}
