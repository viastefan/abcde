import SwiftUI

/// Anstellung gleich nach dem Einladen (Stefan, 30.12.2026, J1): Art, Stundenlohn, Stunden je Woche, Beginn. Die Person bekommt das
/// als Angebot, liest es in der App und unterschreibt dort (`POST api/employment`, `mode: angebot`). Ist sie noch nicht in der Firma
/// (Einladung an ein bestehendes Konto), hängen die Angaben an der Einladung (`POST api/invite/<token>/anstellung`).
/// Der Vertrag geht gleich mit (J2): aus der Vorlage, gefüllt aus den Angaben darüber, oder als eigenes PDF.
/// Lohndaten gehen nie an ein Sprachmodell. Befristet bleibt Papier (§ 14 Abs. 4 TzBfG): dann gibt es kein Angebot zum Tippen,
/// nur den Vertrag zum Ausdrucken.
struct EmploymentOfferSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let email: String
    let name: String
    /// Nur bei einer Einladung, die noch nicht angenommen ist.
    var token: String? = nil
    /// Das Angebot ist raus oder gespeichert.
    var done: () -> Void = {}

    @State private var kind = "Minijob"
    @State private var rate = ""
    @State private var hours = ""
    @State private var starts = false
    @State private var start = Date()
    @State private var limited = false
    @State private var until = Calendar.current.date(byAdding: .month, value: 6, to: Date()) ?? Date()
    @State private var paper = Paper.template
    @State private var templates: [AgreementsResponse.Template] = []
    @State private var company: String?
    @State private var loadFailed = false
    @State private var site = ""
    @State private var own: [String: String] = [:]
    @State private var file: ChatDraftFile?
    /// Schon hochgeladen: ein zweiter Versuch schickt die Datei nicht noch einmal.
    @State private var uploaded: (file: UUID, id: String)?
    /// Schon verschicktes Angebot: scheitert danach nur der Vertrag, geht es nicht doppelt raus.
    @State private var offered = ""
    @State private var reading = false
    @State private var printing: AgreementItem?
    @State private var busy = false
    @State private var error: String?
    @FocusState private var typing: Bool

    private enum Paper { case template, pdf, none }
    private struct Ok: Decodable { var ok: Bool? }
    private struct Attached: Decodable { var vertrag: Bool? }
    private struct Made: Decodable { var agreement: AgreementItem }
    /// Text mit den Lücken, die noch jemand füllen muss.
    private struct Draft { var title: String; var text: String; var rest: [String]; var templateId: String }
    /// Die Werte gehen deutsch an den Server, gezeigt werden sie in der Sprache der Person.
    private static let kinds = ["Minijob", "Teilzeit", "Vollzeit", "Werkstudent"]
    private static let arts = ["Minijob": "minijob", "Teilzeit": "teilzeit", "Vollzeit": "vollzeit", "Werkstudent": "werkstudent"]

    private func number(_ s: String, _ top: Double) -> Double? {
        guard let v = Double(s.replacingOccurrences(of: ",", with: ".").trimmingCharacters(in: .whitespaces)), v > 0, v <= top else { return nil }
        return v
    }
    private var rateValue: Double? { number(rate, 500) }
    private var hoursValue: Double? { number(hours, 60) }
    private var hoursOk: Bool { hours.trimmingCharacters(in: .whitespaces).isEmpty || hoursValue != nil }
    private var contractOk: Bool {
        switch paper {
        case .template: return draft != nil
        case .pdf: return file != nil
        case .none: return !limited
        }
    }
    /// Nie vor dem ersten Tag, auch wenn der danach verschoben wurde.
    private var end: Date { max(until, starts ? start : Date()) }
    private var ready: Bool { rateValue != nil && hoursOk && contractOk }
    private var first: String { name.split(separator: " ").first.map(String.init) ?? name }
    private var button: String { limited ? T("Vertrag erstellen") : paper == .none ? T("Angebot senden") : T("Zum Unterschreiben schicken") }

    // MARK: Vertrag aus der Vorlage

    /// Der Vertrag ist deutsch, egal in welcher Sprache die App läuft.
    private static func day(_ d: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.dateFormat = "dd.MM.yyyy"
        return f.string(from: d)
    }
    private static func amount(_ v: Double, _ digits: Int) -> String { v.formatted(.number.precision(.fractionLength(digits...2)).grouping(.never).locale(Locale(identifier: "de_DE"))) }

    /// Vorlage zur Art, mit allem, was darüber schon steht. `rest` nennt, was noch leer ist.
    private var draft: Draft? {
        guard let t = templates.first(where: { $0.id == (kind == "Minijob" ? "minijob" : "teilzeit") }) else { return nil }
        var text = t.text.replacingOccurrences(of: "{{person}}", with: "________")
        if kind == "Vollzeit" { text = text.replacingOccurrences(of: "Arbeitsvertrag in Teilzeit", with: "Arbeitsvertrag in Vollzeit") }
        if kind == "Werkstudent" { text = text.replacingOccurrences(of: "Arbeitsvertrag in Teilzeit", with: "Arbeitsvertrag in Teilzeit als Werkstudent") }
        if limited { text = Self.limit(text, Self.day(end)) }
        var v = Blanks.known(company: company, person: name, site: state.sites.first { $0.name == site })
        if let r = rateValue { v[T("Stundenlohn in Euro")] = Self.amount(r, 2) }
        if let h = hoursValue { v[T("Stunden je Woche")] = Self.amount(h, 0) }
        if starts { v[T("Beginn")] = Self.day(start) }
        let rest = Blanks.names(text, t.blanks).filter { (v[$0] ?? "").isEmpty }
        return Draft(title: "Arbeitsvertrag " + kind + " " + name + (limited ? ", befristet" : ""), text: Blanks.fill(text, t.blanks, v), rest: rest, templateId: t.id)
    }

    /// Befristung in § 1; fehlt die Stelle in einer neuen Vorlage, steht sie am Ende.
    private static func limit(_ text: String, _ day: String) -> String {
        let end = "Es ist bis zum " + day + " befristet und endet an diesem Tag, ohne dass es einer Kündigung bedarf."
        let clean = text.replacingOccurrences(of: " und wird auf unbestimmte Zeit geschlossen.", with: ".")
        let mark = " Der Arbeitnehmer wird als Reinigungskraft eingestellt"
        guard let r = clean.range(of: mark) else { return clean + "\n\nBefristung\nDas Arbeitsverhältnis ist befristet. " + end }
        return clean.replacingCharacters(in: r, with: " " + end + mark)
    }

    private var pay: some View {
        HStack(alignment: .top, spacing: 10) {
            VStack(alignment: .leading, spacing: 8) {
                Text(T("Stundenlohn")).sectionHead()
                HStack(spacing: 6) {
                    TextField("0,00", text: $rate).keyboardType(.decimalPad).focused($typing)
                    Text(verbatim: "€").font(Typo.strong).foregroundStyle(Palette.soft)
                }
                .fieldStyle()
            }
            VStack(alignment: .leading, spacing: 8) {
                Text(T("Stunden je Woche")).sectionHead()
                TextField(T("offen"), text: $hours).keyboardType(.decimalPad).focused($typing).fieldStyle()
            }
        }
    }

    var body: some View {
        FormSheet(title: T("Anstellung"), button: button, ready: ready, busy: busy, error: error, go: send) {
            HStack(spacing: 14) {
                Avatar(name: name, size: 52, email: email, opens: false, live: false)
                VStack(alignment: .leading, spacing: 2) {
                    Text(name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(limited ? T("Unterschreibt auf Papier.") : T("Liest und unterschreibt in der App.")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 0)
            }
            .padding(14).cardGround(22).environment(\.onCard, true)

            VStack(alignment: .leading, spacing: 10) {
                Text(T("Art")).sectionHead()
                WrapRow(spacing: 8) {
                    ForEach(Self.kinds, id: \.self) { k in PickChip(T(k), on: kind == k) { kind = k } }
                }
            }
            pay
            dates
            contract
        }
        .presentationDetents(Metrics.tall).schiftaSheet()
        .interactiveDismissDisabled(busy)
        .task { await loadTemplates() }
        .sheet(isPresented: $reading) { if let d = draft { ContractPreview(title: d.title, text: Blanks.fill(d.text, d.rest, own)).presentationDetents([.large]).schiftaSheet() } }
        // Befristet: der fertige Vertrag öffnet sich gleich zum Ausdrucken.
        .sheet(item: $printing, onDismiss: { dismiss() }) { a in AgreementSheet(id: a.id).presentationDetents([.large]).schiftaSheet() }
    }

    private var dates: some View {
        VStack(alignment: .leading, spacing: 4) {
            Toggle(isOn: $starts.animation(.schifta)) { Text(T("Beginn festlegen")).font(Typo.body).foregroundStyle(Palette.ink) }
                .tint(Palette.calm).frame(minHeight: 44)
            if starts {
                DatePicker(T("Erster Tag"), selection: $start, displayedComponents: .date).font(Typo.body).foregroundStyle(Palette.ink)
                    .transition(.opacity)
            }
            Toggle(isOn: $limited.animation(.schifta)) { Text(T("Befristet")).font(Typo.body).foregroundStyle(Palette.ink) }
                .tint(Palette.calm).frame(minHeight: 44)
            if limited {
                DatePicker(T("Letzter Tag"), selection: $until, in: (starts ? start : Date())..., displayedComponents: .date).font(Typo.body).foregroundStyle(Palette.ink)
                    .transition(.opacity)
                Text(T("Befristet gilt nur mit Unterschrift auf Papier, vor dem ersten Arbeitstag.")).font(Typo.small).foregroundStyle(Palette.soft)
                    .fixedSize(horizontal: false, vertical: true).padding(.bottom, 6)
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 8).cardGround(22).environment(\.onCard, true)
        // Befristet ohne Vertrag gibt es nicht: dann steht die Vorlage bereit.
        .onChange(of: limited) { _, on in if on, paper == .none { paper = .template } }
    }

    @ViewBuilder private var contract: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(T("Vertrag")).sectionHead()
            WrapRow(spacing: 8) {
                PickChip(T("Vorlage"), on: paper == .template) { paper = .template }
                PickChip(T("Eigenes PDF"), on: paper == .pdf) { paper = .pdf }
                if !limited { PickChip(T("Ohne"), on: paper == .none) { paper = .none } }
            }
            if paper == .pdf { PdfPick(file: $file, error: $error) }
            if paper == .template { template }
        }
    }

    @ViewBuilder private var template: some View {
        if let d = draft {
            SiteChoice(site: $site)
            if !d.rest.isEmpty {
                BlankFields(text: d.text, labels: d.rest, values: $own)
                Text(limited ? T("Was leer bleibt, füllt ihr von Hand aus.") : T("Was leer bleibt, füllt %@ aus.", first)).font(Typo.small).foregroundStyle(Palette.soft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            QuietButton(title: T("Vertrag lesen")) { Haptics.tap(); typing = false; reading = true }
        } else if loadFailed {
            Text(T("Die Vorlage konnte nicht geladen werden.")).font(Typo.body).foregroundStyle(Palette.soft)
            QuietButton(title: T("Noch einmal")) { Task { await loadTemplates() } }
        } else {
            ProgressView().frame(maxWidth: .infinity, minHeight: 56)
        }
    }

    private func loadTemplates() async {
        guard templates.isEmpty else { return }
        loadFailed = false
        do {
            let r: AgreementsResponse = try await state.api.get("api/agreements")
            company = r.company
            withAnimation(.schifta) { templates = r.templates?.items ?? [] }
            loadFailed = templates.isEmpty
        } catch { if !(error is CancellationError) { loadFailed = true } }
    }

    // MARK: Schicken

    private func send() {
        guard ready, let r = rateValue, !busy else { return }
        typing = false
        busy = true; error = nil
        Task {
            defer { busy = false }
            do {
                let sheet = try await contractBody()
                if let token, !token.isEmpty { try await attach(token, r, sheet) } else { try await post(r, sheet) }
                Haptics.notify(.success)
                done()
                if printing == nil { dismiss() }
            } catch {
                Haptics.notify(.error)
                self.error = state.handle(error)
            }
        }
    }

    private func contractBody() async throws -> [String: Any]? {
        var b: [String: Any]
        switch paper {
        case .none: return nil
        case .template:
            guard let d = draft else { return nil }
            b = ["title": d.title, "text": Blanks.fill(d.text, d.rest, own), "templateId": d.templateId]
        case .pdf:
            guard let file else { return nil }
            if uploaded?.file != file.id {
                let named = ChatDraftFile(name: "Arbeitsvertrag " + name.replacingOccurrences(of: "/", with: "-") + ".pdf", type: file.type, data: file.data, thumb: file.thumb)
                guard let id = try await SiteFiles.send(named, extra: ["forSign": true], api: state.api) else {
                    throw APIError.server(message: T("Das Hochladen hat nicht geklappt."), reason: nil, status: 0)
                }
                uploaded = (file.id, id)
            }
            b = ["title": "Arbeitsvertrag " + kind + " " + name + (limited ? ", befristet" : ""), "fileId": uploaded?.id ?? ""]
        }
        b["limited"] = limited
        // Befristet: gilt für den Lohn, sobald die Leitung die Unterschrift auf Papier vermerkt.
        if limited, let r = rateValue {
            var t: [String: Any] = ["hourlyRate": r, "kind": kind]
            if let h = hoursValue { t["hoursPerWeek"] = h }
            if starts { t["startDate"] = Fmt.dayKey(start) }
            b["terms"] = t
        }
        if paper == .template, !site.isEmpty { b["siteName"] = site }
        return b
    }

    /// Noch nicht angenommen: alles hängt an der Einladung und geht danach von selbst raus.
    private func attach(_ token: String, _ r: Double, _ sheet: [String: Any]?) async throws {
        var b: [String: Any] = ["art": Self.arts[kind] ?? "minijob", "stundenlohn": r, "befristet": limited]
        if let h = hoursValue { b["stundenJeWoche"] = h }
        if starts { b["beginn"] = Fmt.dayKey(start) }
        if limited { b["befristetBis"] = Fmt.dayKey(end) }
        if let sheet { b["vertrag"] = sheet }
        let a: Attached = try await state.api.request("POST", "api/invite/\(token)/anstellung", body: b)
        if sheet != nil, a.vertrag != true {
            throw APIError.server(message: T("Die Angaben sind gespeichert, der Vertrag nicht. Schick ihn nach dem Annehmen unter Dokumente."), reason: nil, status: 0)
        }
        state.notice = limited ? T("Gespeichert. Nach dem Annehmen liegt der Vertrag unter Dokumente zum Ausdrucken.") : T("Gespeichert. %@ sieht die Angaben beim Annehmen.", first)
    }

    private func post(_ r: Double, _ sheet: [String: Any]?) async throws {
        let mark = [kind, rate, hours, starts ? Fmt.dayKey(start) : ""].joined(separator: "|")
        if !limited, offered != mark {
            var b: [String: Any] = ["email": email.lowercased(), "hourlyRate": r, "kind": kind, "mode": "angebot"]
            if let h = hoursValue { b["hoursPerWeek"] = h }
            if starts { b["startDate"] = Fmt.dayKey(start) }
            // Der Vertrag kommt gleich hinterher: eine Mail reicht.
            if sheet != nil { b["quiet"] = true }
            let _: Ok = try await state.api.request("POST", "api/employment", body: b)
            offered = mark
        }
        if var sheet {
            sheet["to"] = email.lowercased()
            let m: Made = try await state.api.request("POST", "api/agreements", body: sheet)
            if limited { printing = m.agreement; return }
        }
        state.notice = T("Angebot ist raus. %@ unterschreibt in der App.", first)
    }
}

/// Der Vertrag, wie ihn die andere Seite bekommt: ein helles Blatt zum Lesen.
struct ContractPreview: View {
    @Environment(\.dismiss) private var dismiss
    let title: String
    let text: String

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Button { Haptics.tap(); dismiss() } label: { HeadDisc("chevron.left") }
                    .buttonStyle(.plain).accessibilityLabel(T("Zurück"))
                Text(title).sheetTitle()
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(text.components(separatedBy: "\n").enumerated()), id: \.offset) { _, line in row(line) }
                }
                .padding(.horizontal, 22).padding(.vertical, 28)
                .background(Color(hex: 0xF7F9FD), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 12).padding(.bottom, 30)
        }
        .sheetGround()
    }

    @ViewBuilder private func row(_ line: String) -> some View {
        let s = line.trimmingCharacters(in: .whitespaces)
        if s.isEmpty { Color.clear.frame(height: 12) } else {
            Text(line).font(.pt(15, s.count < 80 && s.hasPrefix("§") ? .bold : .regular)).foregroundStyle(Color(hex: 0x141414)).lineSpacing(3)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

/// „Start erst nach Unterschrift" (Stefan, 30.12.2026, J4): Die Firma startet Schichten erst mit unterschriebenem Vertrag.
/// Das Blatt sagt das in einem Satz und führt mit einem Tipp zu allem, was noch zu unterschreiben ist (J3).
struct SignFirstSheet: View {
    @Environment(\.dismiss) private var dismiss
    @State private var open = false

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 12) {
                Image("i3d-vertrag").resizable().scaledToFit().frame(width: 56, height: 56).accessibilityHidden(true)
                Text(T("Erst unterschreiben")).sheetTitle()
                Text(T("Deine Firma startet Schichten erst mit unterschriebenem Vertrag. Das dauert eine Minute."))
                    .font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 24).padding(.top, 20)
        } foot: {
            PrimaryButton(title: T("Vertrag öffnen"), solid: true) { Haptics.tap(); open = true }
        }
        .pageBackground()
        // Danach ist auch dieses Blatt fertig: es hat nichts mehr zu sagen.
        .sheet(isPresented: $open, onDismiss: { dismiss() }) { BeforeStartSheet().schiftaSheet() }
        .presentationDetents([.height(340), .large]).schiftaSheet()
    }
}
