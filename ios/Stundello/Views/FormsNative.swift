import SwiftUI

// MARK: - Formulare (`GET/POST/PATCH /api/forms`, Web: FormsView.tsx)

struct FormTemplateItem: Decodable, Identifiable, Hashable {
    struct Field: Decodable, Identifiable, Hashable {
        var id: String; var label: String
        /// text | textarea | number | checkbox | select
        var type: String
        var options: [String]?; var required: Bool?
    }
    var id: String; var name: String; var description: String?; var fields: [Field]; var active: Bool?
}

struct FormsResponse: Decodable {
    struct Builtin: Decodable, Identifiable, Hashable { var key: String; var name: String; var description: String?; var adopted: Bool?; var id: String { key } }
    struct Submission: Decodable, Identifiable, Hashable {
        var id: String; var templateId: String; var templateName: String; var byName: String?; var site: String?; var values: [String: String]; var createdAt: String
    }
    struct Me: Decodable { var role: String? }
    var me: Me?
    var templates: LossyList<FormTemplateItem>?
    var builtins: LossyList<Builtin>?
    var submissions: LossyList<Submission>?
}

private enum FieldKind {
    static let all = ["text", "textarea", "number", "checkbox", "select"]
    static func name(_ t: String) -> String {
        switch t {
        case "textarea": return T("Langer Text")
        case "number": return T("Zahl")
        case "checkbox": return T("Ja oder Nein")
        case "select": return T("Auswahl")
        default: return T("Kurzer Text")
        }
    }
}

struct FormsNativeView: View {
    /// Vom Objekt aus geöffnet: eingereicht nur, was dort ausgefüllt wurde.
    var only: String? = nil
    @EnvironmentObject private var state: AppState
    @State private var res: FormsResponse?
    @State private var loaded = false
    @State private var failed = false
    @State private var fill: FormTemplateItem?
    @State private var building = false
    @State private var filter = ""
    @State private var shown: FormsResponse.Submission?
    @State private var busy = false
    /// Vorlage, nach deren Löschen gerade gefragt wird.
    @State private var dropping: FormTemplateItem?
    private struct Ok: Decodable {}

    private var lead: Bool { res?.me?.role == "lead" }
    private var templates: [FormTemplateItem] { res?.templates?.items ?? [] }
    private var active: [FormTemplateItem] { templates.filter { $0.active != false } }
    private var fresh: [FormsResponse.Builtin] { lead ? (res?.builtins?.items ?? []).filter { $0.adopted != true } : [] }
    private var sent: [FormsResponse.Submission] { (res?.submissions?.items ?? []).filter { s in
        (filter.isEmpty || s.templateId == filter) && (only == nil || (s.site ?? "").caseInsensitiveCompare(only ?? "") == .orderedSame)
    } }

    var body: some View {
        AreaShell(title: T("Formulare"), loaded: loaded, isEmpty: (lead ? templates : active).isEmpty && fresh.isEmpty && received.isEmpty, failed: failed, emptyTitle: T("Noch keine Formulare"), emptyText: T("Sobald die Leitung eins anlegt, füllst du es hier aus."), ways: lead ? [NelloWay(T("Formular anlegen")) { building = true }] : [], onRefresh: load) {
            if !active.isEmpty {
                SectionTitle(text: T("Ausfüllen"))
                ForEach(active) { t in
                    Button { Haptics.tap(); fill = t } label: { row(t.name, t.description ?? T("%d Felder", t.fields.count), symbol: "chevron.right") }.buttonStyle(PressStyle())
                }
            }
            if !fresh.isEmpty {
                SectionTitle(text: T("Fertige Vorlagen")).padding(.top, 18)
                // Was ein Tipp bewirkt, steht da (Stefan, 30.12.2026, 20:10: „das checkt keiner").
                Text(T("Übernimm eine Vorlage. Danach steht sie oben bei „Ausfüllen“, auch für dein Team.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                ForEach(fresh) { b in
                    Button { post("POST", ["action": "adopt", "builtinKey": b.key], done: T("%@ übernommen. Steht jetzt bei „Ausfüllen“.", b.name)) } label: { row(b.name, (b.description ?? "").replacingOccurrences(of: " — ", with: ": "), symbol: "", word: T("Übernehmen")) }
                        .buttonStyle(PressStyle()).disabled(busy)
                }
            }
            if lead, !templates.isEmpty {
                SectionTitle(text: T("Vorlagen der Firma")).padding(.top, 18)
                Card(padding: 8) {
                    VStack(spacing: 0) {
                        ForEach(templates) { t in
                            Toggle(isOn: Binding(get: { t.active != false }, set: { on in post("PATCH", ["action": "active", "id": t.id, "active": on]) })) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(t.name).font(Typo.strong).foregroundStyle(Palette.ink)
                                    Text(t.active != false ? T("Im Team sichtbar") : T("Ausgeblendet")).font(Typo.small).foregroundStyle(Palette.soft).contentTransition(.opacity)
                                }
                            }
                            .tint(Palette.switchOn).padding(.horizontal, 12).frame(minHeight: 62).disabled(busy)
                            .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 16, style: .continuous))
                            .contextMenu { Button(role: .destructive) { dropping = t } label: { Label(T("Vorlage löschen"), systemImage: "trash") } }
                        }
                    }
                }
            }
            if loaded, !templates.isEmpty || !received.isEmpty { inbox }
        }
        .toolbar {
            if lead {
                HeadItem(.topBarTrailing) {
                    Button { Haptics.tap(); building = true } label: { HeadIcon("plus") }.accessibilityLabel(T("Eigene Vorlage"))
                }
            }
        }
        .confirmationDialog(T("„%@“ löschen?", dropping?.name ?? ""), isPresented: Binding(get: { dropping != nil }, set: { if !$0 { dropping = nil } }), titleVisibility: .visible, presenting: dropping) { t in
            Button(T("Löschen"), role: .destructive) { if filter == t.id { filter = "" }; post("PATCH", ["action": "delete", "id": t.id]) }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { _ in Text(T("Was damit eingereicht wurde, bleibt stehen.")) }
        .sheet(item: $shown) { s in SubmissionSheet(item: s, fields: templates.first { $0.id == s.templateId }?.fields ?? [], lead: lead).schiftaSheet() }
        .sheet(item: $fill, onDismiss: { Task { await load() } }) { t in FormFillSheet(template: t).presentationDetents(Metrics.tall).schiftaSheet() }
        .sheet(isPresented: $building, onDismiss: { Task { await load() } }) { FormBuildSheet().presentationDetents(Metrics.tall).schiftaSheet() }
        .task { await load() }
    }

    private func row(_ title: String, _ text: String, symbol: String, word: String? = nil) -> some View {
        Card(padding: 18) {
            HStack(spacing: 14) {
                Image("i3d-formular").resizable().scaledToFit().frame(width: 40, height: 40)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
                    if !text.isEmpty { Text(text).font(Typo.small).foregroundStyle(Palette.soft) }
                }.multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if !symbol.isEmpty { Image(systemName: symbol).font(.mark(15, .bold)).foregroundStyle(Palette.faint) }
                if let word { Text(word).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 14).frame(minHeight: 36).background(Palette.fill, in: Capsule()) }
            }
        }
    }

    // MARK: Eingereicht

    private var received: [FormsResponse.Submission] { res?.submissions?.items ?? [] }
    /// Neueste zuerst, nach Tagen getrennt.
    private var days: [(String, [FormsResponse.Submission])] {
        let sorted = sent.sorted { $0.createdAt > $1.createdAt }
        var out: [(String, [FormsResponse.Submission])] = []
        for s in sorted {
            let d = ISODate.parse(s.createdAt)
            let title = d.map { Calendar.current.isDateInToday($0) ? T("Heute") : Calendar.current.isDateInYesterday($0) ? T("Gestern") : Fmt.dayShort($0) } ?? ""
            if out.last?.0 == title { out[out.count - 1].1.append(s) } else { out.append((title, [s])) }
        }
        return out
    }

    /// Neu (Stefan, 31.12.2026, 11:21: „das sieht kacke aus"): keine Reihe aus Chips mehr, die Auswahl sitzt klein neben der Überschrift und
    /// nur, wenn es etwas zu filtern gibt. Darunter eine Karte je Tag mit Gesicht, Formular, Ort und Uhrzeit; ein Tipp zeigt die Antworten.
    @ViewBuilder private var inbox: some View {
        HStack(alignment: .center, spacing: 8) {
            Text(lead ? T("Eingereicht") : T("Von dir eingereicht")).sectionHead()
            Spacer(minLength: 8)
            if lead, Set(received.map(\.templateId)).count > 1 {
                Menu {
                    Picker("", selection: $filter.animation(.schifta)) {
                        Text(T("Alle")).tag("")
                        ForEach(templates.filter { t in received.contains { $0.templateId == t.id } }) { Text($0.name).tag($0.id) }
                    }
                } label: {
                    HStack(spacing: 5) {
                        Text(templates.first { $0.id == filter }?.name ?? T("Alle")).lineLimit(1)
                        Image(systemName: "chevron.down").font(.mark(10, .bold))
                    }
                    .font(.pt(14, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 12).frame(minHeight: 32).background(Palette.fill, in: Capsule())
                    .frame(minHeight: 44).contentShape(Rectangle())
                }
            }
        }
        .frame(minHeight: 44).padding(.top, 14)
        if received.isEmpty {
            HStack(spacing: 16) {
                SunkIcon(name: "formular", size: 52)
                Text(lead ? T("Was dein Team ausfüllt, landet hier.") : T("Was du ausfüllst, steht danach hier.")).font(.pt(17, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            .padding(20).frame(maxWidth: .infinity, alignment: .leading).cardGround(26)
        }
        ForEach(Array(days.enumerated()), id: \.offset) { _, day in
            VStack(alignment: .leading, spacing: 0) {
                Text(day.0).font(.pt(14, .semibold)).foregroundStyle(Palette.soft).padding(.horizontal, 10).padding(.top, 8).padding(.bottom, 2)
                ForEach(day.1) { s in
                    Button { Haptics.tap(); shown = s } label: { entryRow(s) }.buttonStyle(PressStyle())
                }
            }
            .padding(8).cardGround(26).environment(\.onCard, true)
        }
    }

    private func entryRow(_ s: FormsResponse.Submission) -> some View {
        HStack(spacing: 12) {
            if lead { Avatar(name: s.byName ?? "?", size: 44, email: state.company?.members?.items.first { $0.displayName == s.byName }?.email, opens: false, live: false) }
            else { Image(systemName: "list.clipboard").font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 44, height: 44) }
            VStack(alignment: .leading, spacing: 1) {
                Text(s.templateName).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink)
                let sub = [lead ? s.byName ?? "" : "", s.site ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
                if !sub.isEmpty { Text(sub).font(.pt(15, .medium)).foregroundStyle(Palette.soft) }
            }
            .lineLimit(1).minimumScaleFactor(0.85)
            Spacer(minLength: 6)
            Text(Fmt.time(iso: s.createdAt)).font(.pt(14, .medium)).monospacedDigit().foregroundStyle(Palette.soft).fixedSize()
        }
        .padding(.horizontal, 10).frame(minHeight: 62).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private func post(_ method: String, _ body: [String: Any], done: String? = nil) {
        guard !busy else { return }
        busy = true
        Task {
            do { let _: Ok = try await state.api.request(method, "api/forms", body: body); Haptics.notify(.success); await load(); if let done { state.notice = done } }
            catch { state.notice = state.handle(error) }
            busy = false
        }
    }
    private func load() async {
        do { let r: FormsResponse = try await state.api.get("api/forms", cacheKey: "forms"); withAnimation(.schifta) { res = r }; failed = false }
        catch {
            if res == nil { res = state.api.cached(FormsResponse.self, key: "forms") }
            failed = res == nil && !(error is CancellationError)
            state.handle(error)
        }
        loaded = true
    }
}

/// Ein eingereichtes Formular: wer, wo, wann, darunter jede Antwort mit ihrer Frage. So hoch wie der Inhalt.
private struct SubmissionSheet: View {
    let item: FormsResponse.Submission
    let fields: [FormTemplateItem.Field]
    let lead: Bool
    @State private var height: CGFloat = 420
    /// Die Vorlage ist weg oder geändert: die Antworten bleiben lesbar.
    private var answers: [(String, String)] {
        fields.isEmpty ? item.values.keys.sorted().map { (T("Antwort"), item.values[$0] ?? "") } : fields.map { ($0.label, item.values[$0.id] ?? "") }
    }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(spacing: 14) {
                    if lead { Avatar(name: item.byName ?? "?", size: 52, opens: false, live: false) }
                    VStack(alignment: .leading, spacing: 2) {
                        Text(item.templateName).font(.pt(22, .bold)).tracking(-0.5).foregroundStyle(Palette.ink).lineLimit(2).fixedSize(horizontal: false, vertical: true)
                        Text([lead ? item.byName ?? "" : "", item.site ?? "", Fmt.stamp(iso: item.createdAt)].filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer(minLength: 0)
                }
                VStack(alignment: .leading, spacing: 16) {
                    ForEach(Array(answers.enumerated()), id: \.offset) { _, a in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(a.0).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                            Text(a.1.isEmpty ? T("Nicht ausgefüllt") : a.1).font(.pt(17, .semibold)).foregroundStyle(a.1.isEmpty ? Palette.faint : Palette.ink).textMenu(a.1)
                        }
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityElement(children: .combine)
                    }
                }
                .padding(18).frame(maxWidth: .infinity, alignment: .leading).background(Palette.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 24)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround().presentationDetents([.height(min(760, height + 24))])
    }
}

struct FormFillSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let template: FormTemplateItem
    @State private var values: [String: String] = [:]
    @State private var checks: Set<String> = []
    @State private var site = ""
    @State private var hearing = false
    @State private var busy = false
    @State private var error: String?
    @State private var sent = false
    private struct Ok: Decodable {}
    private struct Kept { var values: [String: String]; var checks: Set<String>; var site: String }

    /// Hat die Vorlage selbst ein Feld „Objekt", reicht dieses eine.
    private var siteField: FormTemplateItem.Field? { template.fields.first { $0.type == "text" && $0.label.lowercased() == "objekt" } }
    private var ready: Bool {
        template.fields.allSatisfy { f in
            guard f.required == true, f.type != "checkbox" else { return true }
            let v = f.id == siteField?.id ? site : values[f.id] ?? ""
            return !v.trimmingCharacters(in: .whitespaces).isEmpty
        }
    }
    private var spec: [[String: Any]] {
        template.fields.map { f in
            let place = f.id == siteField?.id && !state.sites.isEmpty
            return ["id": f.id, "label": f.label, "type": place ? "select" : f.type, "options": place ? state.sites.map(\.name) : f.options ?? []] as [String: Any]
        }
    }
    /// Was schon eingetragen ist, fragt Nello nicht noch einmal.
    private var asked: [String: Any] {
        var out: [String: Any] = values.filter { !$0.value.isEmpty }
        if let s = siteField, !site.isEmpty { out[s.id] = site }
        return out
    }
    private func text(_ id: String) -> Binding<String> { Binding(get: { values[id] ?? "" }, set: { values[id] = $0 }) }

    var body: some View {
        FormSheet(title: "", button: T("Einreichen"), ready: ready, busy: busy, error: error, quiet: hearing, go: send) {
            if let d = template.description, !d.isEmpty { Text(d.replacingOccurrences(of: " — ", with: ": ")).font(Typo.body).foregroundStyle(Palette.soft) }
            // Nello liest die Felder der Vorlage vor und fragt sie der Reihe nach ab.
            NelloFill(topic: "formular", ask: template.name, sub: T("Ich frage, du antwortest."), hint: T("Deine Antwort"), live: $hearing, known: { asked }, form: spec) { f in
                for x in template.fields {
                    if x.type == "checkbox" { if let on = f.yes(x.id) { if on { checks.insert(x.id) } else { checks.remove(x.id) } } }
                    else if let v = f.words(x.id) { if x.id == siteField?.id { site = v } else { values[x.id] = v } }
                }
            }
            if anyMust || siteField?.required == true {
                HStack(spacing: 7) {
                    Circle().fill(Palette.calm).frame(width: 7, height: 7)
                    Text(T("Felder mit Punkt brauchen eine Antwort.")).font(Typo.small).foregroundStyle(Palette.soft)
                }
                .accessibilityElement(children: .combine)
            }
            block(T("Objekt"), must: siteField?.required == true) {
                if !state.sites.isEmpty { WrapRow(spacing: 8) { ForEach(state.sites) { s in PickChip(s.name, on: site == s.name) { site = site == s.name ? "" : s.name } } } }
                if state.sites.isEmpty || !(site.isEmpty || state.sites.contains { $0.name == site }) { TextField(T("Name des Objekts"), text: $site).fieldStyle() }
            }
            // Schalter stehen als ruhige Zeilen in einer Fläche, Felder darunter mit Beispieltext (Stefan, 30.12.2026, 21:11).
            ForEach(Array(parts.enumerated()), id: \.offset) { _, part in
                if part.first?.type == "checkbox" {
                    VStack(spacing: 0) {
                        ForEach(part) { f in
                            Toggle(isOn: Binding(get: { checks.contains(f.id) }, set: { on in Haptics.select(); if on { checks.insert(f.id) } else { checks.remove(f.id) } })) {
                                Text(f.label).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                            }
                            .tint(Palette.switchOn).padding(.horizontal, 16).frame(minHeight: 58)
                        }
                    }
                    .padding(.vertical, 4).cardGround(22)
                } else if let f = part.first {
                    block(f.label, must: f.required == true) {
                        if f.type == "select" {
                            WrapRow(spacing: 8) { ForEach(f.options ?? [], id: \.self) { o in PickChip(o, on: values[f.id] == o) { values[f.id] = values[f.id] == o ? "" : o } } }
                        } else if f.type == "textarea" {
                            TextField(T("Schreib kurz, was war"), text: text(f.id), axis: .vertical).lineLimit(3...8).fieldStyle().accessibilityLabel(f.label)
                        } else {
                            TextField(f.type == "number" ? "0" : T("Antwort"), text: text(f.id)).keyboardType(f.type == "number" ? .decimalPad : .default).fieldStyle().accessibilityLabel(f.label)
                        }
                    }
                }
            }
        }
        // Aus Versehen weggewischt: beim nächsten Öffnen steht alles wieder da.
        .onAppear { if let k = Unsent.take("formular-" + template.id, as: Kept.self) { values = k.values; checks = k.checks; site = k.site } }
        .onDisappear { Unsent.keep("formular-" + template.id, sent || (values.values.allSatisfy(\.isEmpty) && checks.isEmpty) ? nil : Kept(values: values, checks: checks, site: site)) }
    }

    /// Felder in der Reihenfolge der Vorlage; Schalter, die aufeinander folgen, bilden eine Gruppe.
    private var parts: [[FormTemplateItem.Field]] {
        var out: [[FormTemplateItem.Field]] = []
        for f in template.fields where f.id != siteField?.id {
            if f.type == "checkbox", out.last?.first?.type == "checkbox" { out[out.count - 1].append(f) } else { out.append([f]) }
        }
        return out
    }
    private var anyMust: Bool { template.fields.contains { $0.required == true && $0.type != "checkbox" } }

    private func block<C: View>(_ title: String, must: Bool, @ViewBuilder _ c: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 7) {
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
                // Pflicht steht als kleiner Punkt, erklärt einmal oben.
                if must { Circle().fill(Palette.calm).frame(width: 7, height: 7).accessibilityLabel(T("Pflicht")) }
            }
            c()
        }
    }

    private func send() {
        guard ready, !busy else { return }
        busy = true; error = nil
        var v: [String: Any] = values
        for f in template.fields where f.type == "checkbox" { v[f.id] = checks.contains(f.id) }
        if let s = siteField { v[s.id] = site }
        var b: [String: Any] = ["action": "submit", "templateId": template.id, "values": v]
        if !site.isEmpty { b["site"] = site }
        let body = b
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("POST", "api/forms", body: body); Haptics.notify(.success); sent = true; dismiss(); state.notice = T("Formular eingereicht.") }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

/// Eigene Vorlage: Name, dann Feld für Feld.
private struct FormBuildSheet: View {
    private struct Draft: Identifiable { let id = UUID(); var label = ""; var type = "text"; var options = ""; var required = false }
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var fields: [Draft] = [Draft()]
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    private var good: [Draft] { fields.filter { !$0.label.trimmingCharacters(in: .whitespaces).isEmpty } }
    private var ready: Bool { !name.trimmingCharacters(in: .whitespaces).isEmpty && !good.isEmpty && good.allSatisfy { $0.type != "select" || !$0.options.trimmingCharacters(in: .whitespaces).isEmpty } }

    var body: some View {
        FormSheet(title: T("Eigene Vorlage"), button: T("Anlegen"), ready: ready, busy: busy, error: error, go: send) {
            FormHero(hint: T("Name"), text: $name)
            ForEach($fields) { $f in
                Card(padding: 18) {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack(spacing: 10) {
                            TextField(T("Was soll gefragt werden?"), text: $f.label, axis: .vertical).lineLimit(1...4).fieldStyle()
                            if fields.count > 1 {
                                Button { Haptics.tap(); let id = f.id; withAnimation(.schifta) { fields.removeAll { $0.id == id } } } label: {
                                    Image(systemName: "xmark").font(.mark(14, .bold)).foregroundStyle(Palette.soft).frame(width: 44, height: 44)
                                }.buttonStyle(PressStyle()).accessibilityLabel(T("Feld entfernen"))
                            }
                        }
                        WrapRow(spacing: 8) { ForEach(FieldKind.all, id: \.self) { k in PickChip(FieldKind.name(k), on: f.type == k) { f.type = k } } }
                        if f.type == "select" { TextField(T("Antworten, mit Komma getrennt"), text: $f.options).fieldStyle() }
                        if f.type != "checkbox" { Toggle(isOn: $f.required) { Text(T("Pflicht")).font(Typo.body).foregroundStyle(Palette.ink) }.tint(Palette.switchOn) }
                    }
                }
            }
            if fields.count < 25 {
                Button { Haptics.tap(); withAnimation(.schifta) { fields.append(Draft()) } } label: {
                    Text(T("Feld hinzufügen")).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                }.buttonStyle(PressStyle())
            }
        }
    }

    private func send() {
        guard ready, !busy else { return }
        busy = true; error = nil
        let list: [[String: Any]] = good.map { ["label": $0.label, "type": $0.type, "options": $0.options, "required": $0.required] }
        let body: [String: Any] = ["action": "template", "name": name.trimmingCharacters(in: .whitespaces), "fields": list]
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("POST", "api/forms", body: body); Haptics.notify(.success); dismiss() }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
