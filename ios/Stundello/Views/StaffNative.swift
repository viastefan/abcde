import QuickLook
import SwiftUI

// MARK: - Versicherung und Lohndaten (`GET/POST /api/staff`)

/// Gegenstück zu StaffView.tsx (Stefan, 27.12.2026, 15:20). Jede Person füllt ihre Lohndaten einmal selbst aus, die Leitung sieht,
/// wem etwas fehlt, vermerkt die Sofortmeldung und lädt alles fürs Lohnbüro. Dazu die Versicherungen der Firma.
/// Nichts davon wird auf dem Gerät gemerkt (kein cacheKey), und Nello ist hier bewusst nicht dabei.
struct StaffForm: Codable, Hashable {
    var birth = "", street = "", zip = "", city = "", healthKind = "gesetzlich", healthName = "", social = ""
    var socialNone = false
    var birthName = "", birthPlace = "", birthCountry = "", other = "", taxId = "", iban = ""
    var idNote = false

    /// Zum Speichern; mit E-Mail trägt die Leitung für jemanden ein.
    func send(_ email: String? = nil) -> [String: Any] {
        var b: [String: Any] = ["action": "save", "birth": birth, "street": street, "zip": zip, "city": city, "healthKind": healthKind, "healthName": healthName, "social": social, "socialNone": socialNone,
         "birthName": birthName, "birthPlace": birthPlace, "birthCountry": birthCountry, "other": other, "taxId": taxId, "iban": iban, "idNote": idNote]
        if let email { b["email"] = email }
        return b
    }
}

struct StaffResponse: Decodable {
    struct Mark: Decodable, Hashable { var at: String; var by: String? }
    struct Ends: Decodable, Hashable { var social: String?; var taxId: String?; var iban: String? }
    struct Mine: Decodable, Hashable { var form: StaffForm; var missing: [String]; var at: String?; var ends: Ends?; var idNoteAt: String? }
    struct Person: Decodable, Hashable, Identifiable { var email: String; var name: String; var missing: [String]; var at: String?; var sofort: Mark?; var id: String { email } }
    struct Gone: Decodable, Hashable, Identifiable { var email: String; var name: String; var id: String { email } }
    struct Policy: Decodable, Hashable, Identifiable { var id: String; var kind: String; var name: String; var number: String?; var until: String?; var phone: String? }
    struct Firm: Decodable, Hashable { var betriebsnummer: String; var policies: [Policy] }
    var role: String
    var country: String
    var demo: Bool?
    var me: Mine?
    var people: [Person]?
    var gone: [Gone]?
    var firm: Firm?
    var sent: Int?
}

struct StaffPersonFull: Decodable, Hashable, Identifiable {
    var email: String; var name: String; var form: StaffForm; var missing: [String]; var at: String?
    var sofort: StaffResponse.Mark?; var idNoteAt: String?; var startDate: String?
    var id: String { email }
}

@MainActor final class StaffModel: ObservableObject {
    @Published var data: StaffResponse?
    @Published var failed = false
    @Published var busy = false
    @Published var error: String?

    /// In der Mitarbeitersicht („Putzkonto") fragt die App nur nach den eigenen Angaben (`mine=1`): der Server schickt dann auch einer
    /// Leitung keine Liste des Teams (Stefan, 02.01.2027: „im Putzkonto nur die eigenen").
    private func view(_ state: AppState) -> [String: String] { state.lens == .admin ? [:] : ["mine": "1"] }

    func load(_ state: AppState) async {
        do { let r: StaffResponse = try await state.api.get("api/staff", query: view(state)); withAnimation(.schifta) { data = r }; failed = false } catch { failed = data == nil }
    }
    @discardableResult func call(_ state: AppState, _ body: [String: Any]) async -> StaffResponse? {
        busy = true; error = nil
        defer { busy = false }
        do {
            let r: StaffResponse = try await state.api.request("POST", "api/staff", query: view(state), body: body)
            withAnimation(.schifta) { data = r }
            Haptics.notify(.success)
            return r
        } catch { self.error = state.handle(error); Haptics.notify(.error); return nil }
    }
}

enum StaffSay {
    static func field(_ k: String) -> String {
        switch k {
        case "birth": return T("Geburtsdatum")
        case "address": return T("Anschrift")
        case "healthName": return T("Krankenkasse")
        case "social": return T("Versicherungsnummer")
        case "origin": return T("Geburtsort und -land")
        case "other": return T("Weitere Arbeit")
        case "taxId": return T("Steuer-ID")
        case "idNote": return T("Hinweis zum Ausweis")
        default: return "IBAN"
        }
    }
    /// Kurz halten: bis drei Angaben beim Namen, sonst nur die Zahl.
    static func gap(_ m: [String], _ at: String?) -> String {
        if m.isEmpty { return T("Alles da") }
        if (at ?? "").isEmpty { return T("Noch nicht ausgefüllt") }
        return m.count > 3 ? T("%d Angaben fehlen", m.count) : T("Fehlt: %@", m.map(field).joined(separator: ", "))
    }
    static let kinds = ["haftpflicht", "unfall", "schluessel", "fahrzeug", "rechtsschutz", "andere"]
    static func kind(_ k: String) -> String {
        switch k {
        case "haftpflicht": return T("Betriebshaftpflicht")
        case "unfall": return T("Berufsgenossenschaft")
        case "schluessel": return T("Schlüsselverlust")
        case "fahrzeug": return T("Fahrzeug")
        case "rechtsschutz": return T("Rechtsschutz")
        default: return T("Andere")
        }
    }
    static func days(_ key: String) -> Int? {
        guard let d = Fmt.date(fromDayKey: key) else { return nil }
        let c = Calendar.current
        return c.dateComponents([.day], from: c.startOfDay(for: Date()), to: c.startOfDay(for: d)).day
    }
    static func until(_ key: String) -> String {
        guard let n = days(key) else { return "" }
        return n < 0 ? T("abgelaufen") : n == 0 ? T("läuft heute ab") : n <= 30 ? T("läuft in %d Tagen ab", n) : T("gültig bis %@", Say.day(key))
    }
    /// Tag aus einem Zeitstempel.
    static func date(_ iso: String) -> String { ISODate.parse(iso).map { Say.day(Fmt.dayKey($0)) } ?? "" }
}

struct StaffView: View {
    @EnvironmentObject private var state: AppState
    @StateObject private var model = StaffModel()
    @State private var open: StaffPersonFull?
    @State private var own = false
    @State private var policy: PolicyDraft?
    @State private var file: URL?
    @State private var loading: String?
    @State private var drop: StaffResponse.Gone?
    @State private var number = ""

    struct PolicyDraft: Identifiable { var id = UUID(); var policy: StaffResponse.Policy?; var kind: String }
    private var data: StaffResponse? { model.data }
    private var people: [StaffResponse.Person] { data?.people ?? [] }
    private var ready: Int { people.filter { $0.missing.isEmpty }.count }

    /// Die Übersicht des Teams gibt es nur in der Leitungssicht.
    private var leadView: Bool { state.lens == .admin }

    var body: some View {
        Group {
            if let d = data, d.role != "lead" || !leadView {
                if d.me == nil, state.leads {
                    // Inhaber in der Mitarbeitersicht: eigene Lohndaten gibt es für sie nicht, und die des Teams gehören nicht hierher.
                    ScrollView {
                        EmptyState(title: T("Hier stehen nur eigene Angaben"), text: T("Als Inhaber brauchst du keine Lohndaten. Die Angaben deines Teams siehst du in der Leitungssicht."))
                            .padding(.horizontal, Metrics.pagePadding)
                    }
                } else {
                    StaffFields(model: model, title: T("Deine Lohndaten"), form: d.me?.form ?? StaffForm(), ends: d.me?.ends, idNoteAt: d.me?.idNoteAt, country: d.country, demo: d.demo == true, own: true) { await model.call(state, $0.send())?.me?.missing }
                }
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 26) {
                        if let d = data { lead(d) }
                        else if model.failed { EmptyState(title: T("Gerade nicht erreichbar"), text: T("Zieh nach unten, um es noch einmal zu versuchen.")) }
                        else { SkeletonCards(count: 3, height: 130) }
                    }
                    .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 60)
                }
                .refreshable { await model.load(state) }
            }
        }
        .pageBackground()
        .pageTitle(T("Versicherung und Lohndaten"))
        // Wechselt die Sicht, wird neu gefragt: was die Leitung sah, bleibt nicht stehen.
        .task(id: leadView) { model.data = nil; await model.load(state); number = data?.firm?.betriebsnummer ?? "" }
        .sheet(item: $open) { p in StaffPersonSheet(model: model, person: p, country: data?.country ?? "DE", number: data?.firm?.betriebsnummer ?? "", demo: data?.demo == true).fittedSheet() }
        .sheet(isPresented: $own) {
            StaffFields(model: model, title: T("Deine Lohndaten"), form: data?.me?.form ?? StaffForm(), ends: data?.me?.ends, idNoteAt: data?.me?.idNoteAt, country: data?.country ?? "DE", demo: data?.demo == true, own: true) { await model.call(state, $0.send())?.me?.missing }
                .fittedSheet()
        }
        .sheet(item: $policy) { StaffPolicySheet(model: model, draft: $0).fittedSheet() }
        .confirmationDialog(T("Angaben löschen?"), isPresented: Binding(get: { drop != nil }, set: { if !$0 { drop = nil } }), titleVisibility: .visible) {
            if let g = drop { Button(T("Löschen"), role: .destructive) { Task { await model.call(state, ["action": "drop", "email": g.email]) } } }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Das lässt sich nicht zurückholen.")) }
        .quickLookPreview($file)
    }

    // MARK: Leitung

    @ViewBuilder private func lead(_ d: StaffResponse) -> some View {
        DayCard(line: d.demo == true ? T("Beispieldaten. Trag hier nichts Echtes ein.") : T("Lohndaten im Team"), number: "\(ready)", word: T("von %d vollständig", people.count), icon: "geld") {
            if !people.isEmpty || d.me != nil {
                VStack(spacing: 0) {
                    ForEach(people) { p in
                        Button { show(p) } label: { personRow(p, d.country) }.buttonStyle(PressStyle())
                    }
                    if let me = d.me {
                        Button { Haptics.tap(); model.error = nil; own = true } label: { line(T("Deine Lohndaten"), StaffSay.gap(me.missing, me.at)) }.buttonStyle(PressStyle())
                    }
                }
                .padding(.vertical, 6).dayWell()
            }
            if !people.isEmpty {
                if ready < people.count { BigButton(title: T("Alle erinnern"), busy: loading == "erinnern") { remind() } }
                QuietButton(title: T("Fürs Lohnbüro laden"), isLoading: loading == "csv") { export() }
            }
            if let e = model.error, open == nil, policy == nil, !own { Text(e).font(Typo.small).foregroundStyle(Palette.danger) }
        }
        firmSection(d)
        ClaimsSection(policies: d.firm?.policies ?? [])
        if let gone = d.gone, !gone.isEmpty {
            VStack(alignment: .leading, spacing: Metrics.headingGap) {
                Text(T("Nicht mehr im Team")).sectionHead()
                Card {
                    VStack(alignment: .leading, spacing: 12) {
                        Text(T("Lösche die Angaben, sobald nichts mehr abzurechnen ist und du sie nicht mehr aufbewahren musst.")).font(Typo.body).foregroundStyle(Palette.soft)
                        ForEach(gone) { g in
                            HStack(spacing: 12) {
                                Text(g.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                Spacer(minLength: 0)
                                PickChip(T("Löschen"), on: false) { drop = g }
                            }
                        }
                    }
                }
            }
        }
    }

    private func personRow(_ p: StaffResponse.Person, _ country: String) -> some View {
        HStack(spacing: 12) {
            if loading == p.email { ProgressView().frame(width: 42, height: 42) } else { Avatar(name: p.name, size: 42, email: p.email) }
            VStack(alignment: .leading, spacing: 1) {
                Text(p.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                Text(StaffSay.gap(p.missing, p.at)).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                if country == "DE", p.sofort == nil { Text(T("Sofortmeldung offen")).font(Typo.small).foregroundStyle(Palette.soft) }
            }
            Spacer(minLength: 0)
        }
        .multilineTextAlignment(.leading).padding(.horizontal, 14).padding(.vertical, 9).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
    private func line(_ title: String, _ sub: String, _ warn: String? = nil) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
            Text(sub).font(Typo.small).foregroundStyle(Palette.soft)
            if let warn { Text(warn).font(Typo.small).foregroundStyle(Palette.danger) }
        }
        .multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 14).padding(.vertical, 9).contentShape(Rectangle()).accessibilityElement(children: .combine)
    }

    private func firmSection(_ d: StaffResponse) -> some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            Text(T("Versicherungen der Firma")).sectionHead()
            VStack(alignment: .leading, spacing: 12) {
                Text(T("Trag ein, wo die Firma versichert ist. 30 Tage vor dem Ende bekommst du Bescheid.")).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                let list = d.firm?.policies ?? []
                if !list.isEmpty {
                    VStack(spacing: 0) {
                        ForEach(list) { p in
                            let soon = (p.until.flatMap(StaffSay.days) ?? 99) <= 30, end = p.until.map(StaffSay.until)
                            Button { Haptics.tap(); model.error = nil; policy = PolicyDraft(policy: p, kind: p.kind) } label: {
                                line(p.name, [StaffSay.kind(p.kind), soon ? nil : end].compactMap { $0 }.joined(separator: ", "), soon ? end : nil)
                            }.buttonStyle(PressStyle())
                        }
                    }
                    .padding(.vertical, 6).dayWell()
                }
                QuietButton(title: T("Versicherung eintragen")) { model.error = nil; policy = PolicyDraft(kind: list.contains { $0.kind == "haftpflicht" } ? "unfall" : "haftpflicht") }
                if d.country == "DE" { numberField(d) }
            }
            .padding(14).padding(.top, 6).frame(maxWidth: .infinity, alignment: .leading).cardGround(Metrics.cardRadius)
            .environment(\.onCard, true)
        }
    }

    private func numberField(_ d: StaffResponse) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(T("Betriebsnummer")).font(Typo.small).foregroundStyle(Palette.soft)
            HStack(spacing: 8) {
                TextField("", text: $number).keyboardType(.numberPad).fieldStyle().accessibilityLabel(T("Betriebsnummer"))
                if number != (d.firm?.betriebsnummer ?? "") { PickChip(T("Speichern"), on: true) { Task { if await model.call(state, ["action": "number", "number": number]) != nil { number = data?.firm?.betriebsnummer ?? "" } } } }
            }
            Text(T("8 Ziffern von der Agentur für Arbeit. Sie gehört in jede Meldung.")).font(Typo.small).foregroundStyle(Palette.soft)
        }
        .padding(.top, 6)
    }

    private func show(_ p: StaffResponse.Person) {
        guard loading == nil else { return }
        Haptics.tap(); loading = p.email; model.error = nil
        Task {
            struct Wrap: Decodable { var person: StaffPersonFull }
            do { let r: Wrap = try await state.api.get("api/staff", query: ["email": p.email]); open = r.person } catch { model.error = state.handle(error) }
            loading = nil
        }
    }
    private func remind() {
        loading = "erinnern"
        Task {
            if let r = await model.call(state, ["action": "remind"]) { state.notice = r.sent == 0 ? T("Es gibt gerade niemanden zu erinnern.") : T("Erinnerung ist raus.") }
            loading = nil
        }
    }
    private func export() {
        loading = "csv"
        Task {
            do { file = try await state.api.download("GET", "api/staff/export", fallbackName: "Lohndaten.csv") } catch { state.notice = state.handle(error) }
            loading = nil
        }
    }
}

/// Eine Person aus Sicht der Leitung: erst die Sofortmeldung, dann alle Angaben.
private struct StaffPersonSheet: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject var model: StaffModel
    let person: StaffPersonFull
    let country: String
    let number: String
    let demo: Bool
    @State private var copied = false

    private var now: StaffResponse.Person? { model.data?.people?.first { $0.email == person.email } }
    private var mark: StaffResponse.Mark? { now?.sofort }

    var body: some View {
        StaffFields(model: model, title: person.name, sub: StaffSay.gap(now?.missing ?? person.missing, now?.at ?? person.at), form: person.form, ends: nil, idNoteAt: person.idNoteAt, country: country, demo: demo, own: false,
                    top: AnyView(country == "DE" ? AnyView(sofort) : AnyView(EmptyView()))) { f in
            await model.call(state, f.send(person.email))?.people?.first { $0.email == person.email }?.missing
        }
    }

    private var sofort: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(T("Sofortmeldung")).font(Typo.strong).foregroundStyle(Palette.ink)
            Text(mark.map { T("Vermerkt am %1$@ von %2$@", StaffSay.date($0.at), $0.by ?? "") } ?? T("In der Gebäudereinigung muss sie spätestens beim ersten Arbeitsbeginn bei der Rentenversicherung sein. Das macht dein Lohnbüro oder du im SV-Meldeportal."))
                .font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 8) {
                PickChip(copied ? T("Kopiert") : T("Angaben kopieren"), on: false) { copy() }
                PickChip(T("Ist raus"), on: mark != nil) { let on = mark == nil; Task { await model.call(state, ["action": "sofort", "email": person.email, "on": on]) } }
            }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(24)
    }

    /// Nur auf diesem Gerät und nach zehn Minuten wieder weg: es sind Personaldaten.
    private func copy() {
        let f = person.form
        var rows = [(T("Name"), person.name), (T("Betriebsnummer"), number), (T("Beschäftigt ab"), person.startDate.map(Say.day) ?? "")]
        if f.social.isEmpty {
            rows += [(T("Geburtsdatum"), f.birth.isEmpty ? "" : Say.day(f.birth)), (T("Geburtsname"), f.birthName), (T("Geburtsort"), f.birthPlace), (T("Geburtsland"), f.birthCountry),
                     (T("Anschrift"), [f.street, (f.zip + " " + f.city).trimmingCharacters(in: .whitespaces)].filter { !$0.isEmpty }.joined(separator: ", "))]
        } else { rows.append((T("Sozialversicherungsnummer"), f.social)) }
        let text = rows.filter { !$0.1.isEmpty }.map { $0.0 + ": " + $0.1 }.joined(separator: "\n")
        UIPasteboard.general.setItems([[UIPasteboard.typeAutomatic: text]], options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(600)])
        copied = true
    }
}

/// Das Formular, für die Person selbst und für die Leitung gleich gebaut. Speichern geht auch halb ausgefüllt.
private struct StaffFields: View {
    @ObservedObject var model: StaffModel
    let title: String
    var sub: String? = nil
    @State var form: StaffForm
    let ends: StaffResponse.Ends?
    let idNoteAt: String?
    let country: String
    let demo: Bool
    let own: Bool
    var top: AnyView? = nil
    /// Gibt zurück, was danach noch fehlt; nil = hat nicht geklappt.
    let save: (StaffForm) async -> [String]?
    @State private var pickingInsurer = false
    @State private var done: String?

    private var de: Bool { country == "DE" }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 10) {
                Text(title).sheetTitle()
                Text(demo ? T("Beispieldaten. Trag hier nichts Echtes ein.") : sub ?? T("Einmal ausfüllen, dann ist für deinen Lohn alles da. Das sehen nur du und deine Leitung.")).font(Typo.body).foregroundStyle(Palette.soft)
                if let top { top.padding(.top, 8) }
                person
                insurance
                account
                if de { idCard }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 12)
        } foot: {
            if let e = model.error {
                Text(e).font(Typo.strong).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                    .padding(14).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            } else if let done { Text(done).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity) }
            else if !demo {
                // Kurzer Rechtshinweis dort, wo gespeichert wird (Stefan, 02.01.2027: „Daten müssen stimmen").
                Text(own ? T("Die Angaben müssen stimmen. Mit ihnen wirst du angemeldet und dein Lohn abgerechnet.") : T("Die Angaben müssen stimmen. Mit ihnen wird die Person angemeldet und abgerechnet."))
                    .font(.pt(14, .medium)).foregroundStyle(Palette.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity)
            }
            BigButton(title: T("Speichern"), busy: model.busy) {
                done = nil
                Task {
                    guard let rest = await save(form) else { return }
                    // Eigene Nummern stehen danach nur noch verdeckt da.
                    if own { form.social = ""; form.taxId = ""; form.iban = "" }
                    done = rest.isEmpty ? T("Gespeichert. Es ist alles da.") : T("Gespeichert. Den Rest kannst du später ergänzen.")
                }
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .pageBackground()
    }

    private func head(_ t: String) -> some View { Text(t).sectionHead().padding(.top, 18) }
    private func hint(_ t: String) -> some View { Text(t).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
    private func pick(_ key: String, _ title: String, _ value: Binding<String>) -> some View {
        let on = value.wrappedValue == key
        return Button { Haptics.select(); withAnimation(.soft) { value.wrappedValue = key } } label: {
            Text(title).font(.pt(15, .bold)).lineLimit(1).minimumScaleFactor(0.92).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                .frame(maxWidth: .infinity, minHeight: 46).background(on ? Palette.picked : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    @ViewBuilder private var person: some View {
        head(own ? T("Zu dir") : T("Zur Person"))
        BirthField(day: $form.birth)
        StaffField(T("Straße und Hausnummer"), text: $form.street).textContentType(own ? .fullStreetAddress : nil)
        HStack(spacing: 8) {
            StaffField(T("PLZ"), text: $form.zip).textContentType(own ? .postalCode : nil).keyboardType(.numberPad).frame(width: 112)
            StaffField(T("Ort"), text: $form.city).textContentType(own ? .addressCity : nil)
        }
    }

    @ViewBuilder private var insurance: some View {
        head(T("Versicherung"))
        if de {
            HStack(spacing: 8) { pick("gesetzlich", T("Gesetzlich"), $form.healthKind); pick("familie", T("Familie"), $form.healthKind); pick("privat", T("Privat"), $form.healthKind) }
            // Gesetzlich: aus der Liste wählen, die Kassen der Region stehen oben (Stefan, 30.12.2026, 21:16). Sonst frei eintragen.
            if form.healthKind == "gesetzlich" {
                Button { Haptics.tap(); pickingInsurer = true } label: {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(T("Krankenkasse")).font(Typo.small).foregroundStyle(Palette.soft)
                            Text(form.healthName.isEmpty ? T("Aus der Liste wählen") : form.healthName).font(Typo.strong).foregroundStyle(form.healthName.isEmpty ? Palette.soft : Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 8)
                        Image(systemName: "chevron.up.chevron.down").font(.mark(12, .bold)).foregroundStyle(Palette.faint)
                    }
                    .padding(.horizontal, 16).frame(minHeight: 60).background(Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous)).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
                .sheet(isPresented: $pickingInsurer) {
                    InsurerPickSheet(name: $form.healthName, zip: form.zip).presentationDetents([.large]).schiftaSheet()
                }
            } else {
                StaffField(T("Name der Krankenkasse"), text: $form.healthName).autocorrectionDisabled()
            }
        }
        if !form.socialNone {
            StaffField(de ? T("Sozialversicherungsnummer") : country == "AT" ? T("Versicherungsnummer, 10 Ziffern") : T("AHV-Nummer, 756…"), text: $form.social, end: ends?.social)
                .textInputAutocapitalization(.characters).autocorrectionDisabled()
            hint(de ? T("Sie steht auf dem Schreiben der Rentenversicherung oder auf einer alten Lohnabrechnung.") : country == "AT" ? T("Sie steht auf deiner e-card.") : T("Sie steht auf deiner Krankenversicherungskarte."))
        }
        if de, ends?.social == nil {
            Button { Haptics.select(); withAnimation(.soft) { form.socialNone.toggle() } } label: { PassTick(text: T("Ich habe noch keine Nummer"), on: form.socialNone) }
                .buttonStyle(PressStyle()).accessibilityAddTraits(form.socialNone ? .isSelected : [])
        }
        if de, form.socialNone {
            hint(T("Dann braucht deine Leitung diese Angaben, um dich anzumelden."))
            StaffField(T("Geburtsname, falls anders"), text: $form.birthName).autocorrectionDisabled()
            StaffField(T("Geburtsort"), text: $form.birthPlace).autocorrectionDisabled()
            CountryField(label: T("Geburtsland"), country: $form.birthCountry)
        }
        if de {
            head(T("Noch eine andere Arbeit?"))
            HStack(spacing: 8) { pick("nein", T("Nein"), $form.other); pick("minijob", T("Minijob"), $form.other); pick("haupt", T("Hauptjob"), $form.other) }
        }
    }

    @ViewBuilder private var account: some View {
        head(de ? T("Steuer und Konto") : T("Konto"))
        if de { StaffField(T("Steuer-ID, 11 Ziffern"), text: $form.taxId, end: ends?.taxId).keyboardType(.numberPad) }
        StaffField(own ? T("IBAN für deinen Lohn") : "IBAN", text: $form.iban, end: ends?.iban).textInputAutocapitalization(.characters).autocorrectionDisabled()
    }

    @ViewBuilder private var idCard: some View {
        head(T("Ausweis bei der Arbeit"))
        if let at = idNoteAt { hint(T("Hinweis bestätigt am %@", StaffSay.date(at))) }
        else if own {
            Button { Haptics.select(); withAnimation(.soft) { form.idNote.toggle() } } label: {
                PassTick(text: T("Ich wurde darauf hingewiesen, dass ich bei der Arbeit immer meinen Personalausweis, Pass, Passersatz oder Ausweisersatz dabeihaben und dem Zoll auf Verlangen zeigen muss (§ 2a SchwarzArbG)."), on: form.idNote)
            }
            .buttonStyle(PressStyle()).accessibilityAddTraits(form.idNote ? .isSelected : [])
        } else { hint(T("Den Hinweis bestätigt die Person selbst in ihrer App.")) }
    }
}

/// Feld mit Beschriftung darüber: auch ausgefüllt steht da, was es ist. Gespeicherte Nummern erscheinen nur mit den letzten Stellen.
private struct StaffField: View {
    let label: String
    @Binding var text: String
    var end: String? = nil
    init(_ label: String, text: Binding<String>, end: String? = nil) { self.label = label; _text = text; self.end = end }
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(label).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).accessibilityHidden(true)
            TextField("", text: $text, prompt: end.map { Text(T("Gespeichert: %@", $0)).foregroundStyle(Palette.soft) }).fieldStyle().accessibilityLabel(label)
        }
    }
}

private struct StaffPolicySheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var model: StaffModel
    let draft: StaffView.PolicyDraft
    @State private var kind = ""
    @State private var name = ""
    @State private var number = ""
    @State private var phone = ""
    @State private var ends = false
    @State private var until = Calendar.current.date(byAdding: .year, value: 1, to: Date()) ?? Date()
    @State private var sure = false

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 10) {
                Text(T("Versicherung")).sheetTitle().padding(.bottom, 6)
                WrapRow(spacing: 8) { ForEach(StaffSay.kinds, id: \.self) { k in PickChip(StaffSay.kind(k), on: kind == k) { kind = k } } }.padding(.bottom, 8)
                StaffField(T("Versichert bei"), text: $name).autocorrectionDisabled()
                StaffField(T("Vertragsnummer oder Mitgliedsnummer"), text: $number).textInputAutocapitalization(.characters).autocorrectionDisabled()
                StaffField(T("Telefon im Schadensfall"), text: $phone).keyboardType(.phonePad)
                VStack(spacing: 0) {
                    Toggle(T("Läuft zu einem Datum ab"), isOn: $ends.animation(.soft)).tint(Palette.calm).frame(minHeight: 56)
                    if ends { DatePicker(T("Gültig bis"), selection: $until, displayedComponents: .date).frame(minHeight: 56) }
                }
                .font(Typo.body).foregroundStyle(Palette.ink).padding(.horizontal, 18).background(Palette.fill, in: RoundedRectangle(cornerRadius: Metrics.fieldRadius, style: .continuous))
                if let e = model.error { Text(e).font(Typo.strong).foregroundStyle(Palette.danger) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 12)
        } foot: {
            BigButton(title: T("Speichern"), busy: model.busy) {
                var b: [String: Any] = ["action": "policy", "kind": kind, "name": name, "number": number, "phone": phone, "until": ends ? Fmt.dayKey(until) : ""]
                if let id = draft.policy?.id { b["id"] = id }
                Task { if await model.call(state, b) != nil { dismiss() } }
            }
            .disabled(name.trimmingCharacters(in: .whitespaces).count < 2)
            if let id = draft.policy?.id {
                Button { Haptics.tap(); sure = true } label: { Text(T("Entfernen")).font(Typo.strong).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle()) }
                    .buttonStyle(PressStyle()).disabled(model.busy)
                    .confirmationDialog(T("Versicherung entfernen?"), isPresented: $sure, titleVisibility: .visible) {
                        Button(T("Entfernen"), role: .destructive) { Task { if await model.call(state, ["action": "policyDrop", "id": id]) != nil { dismiss() } } }
                        Button(T("Abbrechen"), role: .cancel) {}
                    }
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .pageBackground()
        .onAppear {
            guard kind.isEmpty else { return }
            kind = draft.kind; name = draft.policy?.name ?? ""; number = draft.policy?.number ?? ""; phone = draft.policy?.phone ?? ""
            if let d = Fmt.date(fromDayKey: draft.policy?.until) { ends = true; until = d }
        }
    }
}
