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
    @EnvironmentObject private var state: AppState
    @State private var res: FormsResponse?
    @State private var loaded = false
    @State private var failed = false
    @State private var fill: FormTemplateItem?
    @State private var building = false
    @State private var filter = ""
    @State private var openId: String?
    @State private var busy = false
    private struct Ok: Decodable {}

    private var lead: Bool { res?.me?.role == "lead" }
    private var templates: [FormTemplateItem] { res?.templates?.items ?? [] }
    private var active: [FormTemplateItem] { templates.filter { $0.active != false } }
    private var fresh: [FormsResponse.Builtin] { lead ? (res?.builtins?.items ?? []).filter { $0.adopted != true } : [] }
    private var sent: [FormsResponse.Submission] { (res?.submissions?.items ?? []).filter { filter.isEmpty || $0.templateId == filter } }

    var body: some View {
        AreaShell(title: T("Formulare"), loaded: loaded, isEmpty: templates.isEmpty && fresh.isEmpty && sent.isEmpty, failed: failed, icon: "i3d-formular",
                  emptyTitle: T("Noch keine Formulare"), emptyText: T("Sobald die Leitung eins anlegt, füllst du es hier aus."), onRefresh: load) {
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
                        }
                    }
                }
            }
            if loaded, !templates.isEmpty || !sent.isEmpty || !filter.isEmpty {
                SectionTitle(text: lead ? T("Eingereicht") : T("Von dir eingereicht")).padding(.top, 18)
                if lead, templates.count > 1 {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            PickChip(T("Alle"), on: filter.isEmpty) { filter = "" }
                            ForEach(templates) { t in PickChip(t.name, on: filter == t.id) { filter = t.id } }
                        }.padding(.horizontal, Metrics.pagePadding)
                    }.padding(.horizontal, -Metrics.pagePadding)
                }
                if sent.isEmpty { Text(T("Noch keine.")).font(Typo.body).foregroundStyle(Palette.soft) }
                ForEach(sent) { s in submission(s) }
            }
        }
        .toolbar {
            if lead {
                HeadItem(.topBarTrailing) {
                    Button { Haptics.tap(); building = true } label: { HeadIcon("plus") }.accessibilityLabel(T("Eigene Vorlage"))
                }
            }
        }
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

    private func submission(_ s: FormsResponse.Submission) -> some View {
        let on = openId == s.id
        let fields = templates.first { $0.id == s.templateId }?.fields ?? []
        return Card(padding: 18) {
            VStack(alignment: .leading, spacing: 12) {
                Button { Haptics.select(); withAnimation(.schifta) { openId = on ? nil : s.id } } label: {
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(s.templateName).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text([lead ? s.byName ?? "" : "", s.site ?? "", Fmt.stamp(iso: s.createdAt)].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft)
                        }.multilineTextAlignment(.leading)
                        Spacer(minLength: 8)
                        Image(systemName: "chevron.down").font(.mark(13, .bold)).foregroundStyle(Palette.faint).rotationEffect(.degrees(on ? 180 : 0)).padding(.top, 4)
                    }.contentShape(Rectangle())
                }.buttonStyle(PressStyle())
                if on {
                    VStack(alignment: .leading, spacing: 10) {
                        ForEach(fields) { f in answer(f.label, s.values[f.id] ?? "") }
                        // Die Vorlage ist weg oder geändert: die Antworten bleiben lesbar.
                        if fields.isEmpty { ForEach(s.values.keys.sorted(), id: \.self) { k in answer(T("Antwort"), s.values[k] ?? "") } }
                    }
                }
            }
        }
    }
    private func answer(_ k: String, _ v: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(k).font(Typo.small).foregroundStyle(Palette.soft)
            Text(v.isEmpty ? "–" : v).font(Typo.body).foregroundStyle(Palette.ink)
        }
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
    private struct Ok: Decodable {}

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
        FormSheet(title: template.name, button: T("Einreichen"), ready: ready, busy: busy, error: error, quiet: hearing, go: send) {
            if let d = template.description, !d.isEmpty { Text(d.replacingOccurrences(of: " — ", with: ": ")).font(Typo.body).foregroundStyle(Palette.soft) }
            // Nello liest die Felder der Vorlage vor und fragt sie der Reihe nach ab.
            NelloFill(topic: "formular", hint: T("Deine Antwort"), live: $hearing, known: { asked }, form: spec) { f in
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
            do { let _: Ok = try await state.api.request("POST", "api/forms", body: body); Haptics.notify(.success); dismiss(); state.notice = T("Formular eingereicht.") }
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
            FormHero(hint: T("Name, zum Beispiel Schlüssel-Übergabe"), text: $name)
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
