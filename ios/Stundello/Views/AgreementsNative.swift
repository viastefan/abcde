import QuickLook
import SwiftUI

// MARK: - Verträge unterschreiben (`GET/POST/PATCH /api/agreements`, Web: Agreements.tsx)

struct AgreementItem: Decodable, Identifiable, Equatable {
    struct Who: Decodable, Equatable { var email: String; var name: String }
    struct Sign: Decodable, Equatable { var side: String; var name: String; var at: String; var image: String }
    struct Step: Decodable, Equatable { var at: String; var name: String; var what: String; var note: String? }
    var id: String
    var companyName: String
    var title: String
    var text: String
    var templateId: String?
    var person: Who
    var version: Int
    var from: String
    /// open | signed | declined | withdrawn
    var status: String
    var steps: [Step]?
    var before: String?
    var updatedAt: String
    var signs: [Sign]
    /// Auf welcher Seite man selbst steht: company | person
    var mine: String
    var paper: String?
    var gaps: Bool?
    /// Was in jede Lücke gehört, vom Server nach festen Regeln.
    var blanks: [String]?
    var siteName: String?
    struct Scan: Decodable, Equatable { var name: String }
    /// Eingescannter Vertrag: gelesen wird das PDF, nicht der Text.
    var file: Scan?

    func sign(_ side: String) -> Sign? { signs.first { $0.side == side } }
    var other: String { mine == "company" ? person.name : companyName }
    var myTurn: Bool { status == "open" && sign(mine) == nil }
}

struct AgreementsResponse: Decodable {
    struct Person: Decodable, Identifiable, Equatable { var email: String; var name: String; var id: String { email } }
    struct Template: Decodable, Identifiable, Equatable { var id: String; var title: String; var text: String; var blanks: [String]? }
    var agreements: LossyList<AgreementItem>?
    var people: LossyList<Person>?
    var templates: LossyList<Template>?
    var lead: Bool?
    var company: String?
}

/// Die Lücken eines Vertrags („________") als kurze Felder.
enum Blanks {
    private static func gaps(_ text: String) -> [Range<String.Index>] {
        var out: [Range<String.Index>] = []
        var from = text.startIndex
        while let r = text.range(of: "_{4,}", options: .regularExpression, range: from..<text.endIndex) {
            out.append(r)
            from = r.upperBound
        }
        return out
    }

    /// Wie viele Lücken nach dem Ausfüllen noch offen sind.
    static func open(_ text: String, _ labels: [String]?, _ values: [String: String]) -> Int { gaps(fill(text, labels, values)).count }

    /// Name je Lücke. Passt die Liste nicht mehr zum Text, werden sie gezählt.
    static func names(_ text: String, _ labels: [String]?) -> [String] {
        let n = gaps(text).count
        let known = labels?.count == n ? labels ?? [] : []
        return (0..<n).map { i in i < known.count && !known[i].isEmpty ? T(known[i]) : T("Angabe %d", i + 1) }
    }

    /// Was die App schon weiß, je Feldname des Servers.
    static func known(company: String?, person: String?, site: JobSite?) -> [String: String] {
        var out: [String: String] = [:]
        if let company, !company.isEmpty { out[T("Firma")] = company }
        if let person, !person.isEmpty { out[T("Mitarbeiter")] = person; out[T("Kunde")] = person }
        if let site {
            out[T("Objekt")] = site.name
            if let a = site.addressLine, !a.isEmpty { out[T("Anschrift des Objekts")] = a }
        }
        return out
    }

    static func fill(_ text: String, _ labels: [String]?, _ values: [String: String]) -> String {
        let names = names(text, labels)
        var out = ""
        var from = text.startIndex
        for (i, r) in gaps(text).enumerated() {
            let v = (values[names[i]] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            out += text[from..<r.lowerBound]
            out += v.isEmpty ? String(text[r]) : v
            from = r.upperBound
        }
        out += text[from...]
        return out
    }
}

struct BlankFields: View {
    let text: String
    let labels: [String]?
    @Binding var values: [String: String]

    var body: some View {
        var seen = Set<String>()
        let names = Blanks.names(text, labels).filter { seen.insert($0).inserted }
        return VStack(alignment: .leading, spacing: 12) {
            ForEach(names, id: \.self) { name in
                VStack(alignment: .leading, spacing: 5) {
                    Text(name).font(Typo.small).foregroundStyle(Palette.soft)
                    TextField(name, text: Binding(get: { values[name] ?? "" }, set: { values[name] = $0 }), axis: .vertical)
                        .lineLimit(1...3).fieldStyle()
                }
            }
        }
    }
}

/// Die Liste, oben in „Dokumente" und „Verträge".
struct AgreementsList: View {
    let items: [AgreementItem]
    let open: (String) -> Void

    var body: some View {
        SectionTitle(text: T("Zum Unterschreiben"))
        ForEach(items) { a in
            Button { Haptics.tap(); open(a.id) } label: {
                Card(padding: 16) {
                    HStack(spacing: 14) {
                        leaf(a)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(a.title).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(a.other + ", " + Fmt.stamp(iso: a.updatedAt)).font(Typo.small).foregroundStyle(Palette.soft)
                            Text(state(a)).font(.pt(15, .bold)).foregroundStyle(a.status == "declined" ? Palette.danger : a.myTurn ? Palette.link : a.status == "signed" ? Palette.good : Palette.soft)
                        }
                        .multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                    }
                }
            }
            .buttonStyle(PressStyle())
        }
    }

    /// Ein Blatt mit zwei Unterschriftslinien: blau, sobald unterschrieben ist.
    private func leaf(_ a: AgreementItem) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            ForEach([24, 30, 20], id: \.self) { w in Capsule().fill(Color(hex: 0xD5DCEB)).frame(width: CGFloat(w), height: 3) }
            Spacer(minLength: 0)
            HStack(spacing: 5) {
                ForEach(["company", "person"], id: \.self) { s in Capsule().fill(a.sign(s) == nil ? Color(hex: 0xC4CDDD) : Color(hex: 0x1F7AF0)).frame(height: 3) }
            }
        }
        .padding(.horizontal, 8).padding(.vertical, 11).frame(width: 46, height: 58)
        .background(Color(hex: 0xF6F8FC), in: RoundedRectangle(cornerRadius: 11, style: .continuous))
        .accessibilityHidden(true)
    }

    private func state(_ a: AgreementItem) -> String {
        switch a.status {
        case "signed": return T("Unterschrieben")
        case "declined": return T("Abgelehnt")
        case "withdrawn": return T("Zurückgezogen")
        default: return a.paper != nil ? T("Auf Papier unterschreiben") : a.myTurn ? T("Du bist dran") : T("Wartet auf %@", a.other)
        }
    }
}

/// Vertrag lesen, unten eine Taste. „Unterschreiben" öffnet das Feld, „Fertig" schickt ab.
struct AgreementSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let id: String
    @State private var item: AgreementItem?
    @State private var failed = false
    @State private var signing = false
    @State private var strokes: [[CGPoint]] = []
    @State private var editing = false
    @State private var declining = false
    @State private var draft = ""
    @State private var why = ""
    @State private var reason = ""
    @State private var values: [String: String] = [:]
    @State private var busy = ""
    @State private var error: String?
    @State private var sure = false
    @State private var file: URL?
    @State private var sharing: ShareFile?
    @State private var rescan = false
    @State private var filing = false
    private struct Done: Decodable { var agreement: AgreementItem }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let a = item {
                    if editing { edit(a) } else if signing { pad(a) } else if declining { refuse(a) } else { read(a) }
                }
                else if failed { LoadFailed { Task { await load() } }.midScreen() }
                else { SkeletonCards(count: 3, height: 140) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace + 12).padding(.bottom, 30)
        }
        .scrollDisabled(signing)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom) { if let a = item { bar(a) } }
        .sheetGround()
        .interactiveDismissDisabled(signing || !busy.isEmpty)
        .quickLookPreview($file)
        .sheet(item: $sharing) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
        .sheet(isPresented: $rescan, onDismiss: { Task { await load() } }) {
            if let a = item {
                DocScanSheet(lead: a.mine == "company", people: [AgreementsResponse.Person(email: a.person.email, name: a.person.name)], to: a.person.email, title: a.title, site: a.siteName ?? "", back: true) { sent in if sent != nil { dismiss() } }
                    .fittedSheet()
            }
        }
        .sheet(isPresented: $filing) {
            if let a = item {
                // Das Foto des unterschriebenen Papiers schließt einen Papier-Vertrag ab; das vermerkt nur die Leitung.
                DocScanSheet(lead: a.mine == "company", people: [AgreementsResponse.Person(email: a.person.email, name: a.person.name)], to: a.person.email, title: a.title, site: a.siteName ?? "", onlyFile: true, back: true) { _ in
                    if a.paper != nil, a.status == "open", a.mine == "company" { patch(a, ["action": "paper"], "paper") }
                }
                    .fittedSheet()
            }
        }
        .task { await load() }
    }

    // MARK: Lesen

    /// Abgelehnt: wer geschickt hat (und die Leitung) kann ändern und neu schicken.
    private func again(_ a: AgreementItem) -> Bool { a.status == "declined" && (a.mine == "company" || a.from == a.mine) }
    private func refusal(_ a: AgreementItem) -> AgreementItem.Step? { a.status == "declined" ? a.steps?.last(where: { $0.what == "declined" }) : nil }

    @ViewBuilder private func read(_ a: AgreementItem) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(a.title).sheetTitle()
            Text(T("%@ und %@", a.companyName, a.mine == "person" ? T("Ich") : a.person.name) + (a.version > 1 ? ", " + T("Fassung %d", a.version) : "")).font(Typo.body).foregroundStyle(Palette.soft)
        }
        if let s = refusal(a) {
            refused(a, s)
        }
        if a.status == "open" {
            if a.paper != nil {
                hint(T("Braucht die Unterschrift auf Papier. Ausdrucken und von Hand unterschreiben."))
                if a.mine == "company" { QuietButton(title: T("Unterschrieben, Foto ablegen"), isLoading: busy == "paper") { Haptics.tap(); filing = true } }
            }
            if a.version > 1, let s = a.steps?.last(where: { $0.what == "changed" }) {
                hint(T("%@ hat etwas geändert.", s.name) + " " + ((s.note ?? "").isEmpty ? T("Neues ist blau markiert.") : s.note!), tint: Color(hex: 0x1F7AF0).opacity(0.14))
            }
            if a.gaps == true { BlankFields(text: a.text, labels: a.blanks, values: $values) }
        }
        if let f = a.file {
            Button { original(a) } label: {
                Card(padding: 16) {
                    HStack(spacing: 14) {
                        PdfGlyph(tone: Color(hex: 0x1F7AF0)).overlay { if busy == "original" { ProgressView() } }
                        Text(T("Vertrag lesen")).font(Typo.strong).foregroundStyle(Palette.ink)
                        Spacer(minLength: 0)
                        Image(systemName: "arrow.up.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
                    }
                }
            }
            .buttonStyle(PressStyle())
            .accessibilityHint(f.name)
        }
        sheet(a)
        VStack(alignment: .leading, spacing: 12) {
            // Die Ablehnung steht schon oben, nicht ein zweites Mal.
            ForEach(Array((a.steps ?? []).filter { $0 != refusal(a) }.reversed().enumerated()), id: \.offset) { _, s in
                VStack(alignment: .leading, spacing: 1) {
                    Text(what(s)).font(.pt(15, .bold)).foregroundStyle(Palette.ink)
                    Text(Fmt.stamp(iso: s.at) + ((s.note ?? "").isEmpty ? "" : ", " + s.note!)).font(Typo.small).foregroundStyle(Palette.soft)
                }
            }
        }
        .padding(.top, 6)
    }

    /// Abgelehnt: wer, wann und warum, mit dem Bild der Person (Stefan, 30.12.2026, 21:14).
    private func refused(_ a: AgreementItem, _ s: AgreementItem.Step) -> some View {
        let person = s.name == a.person.name
        let note = (s.note ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 14) {
                Avatar(name: s.name, size: 48, email: person ? a.person.email : nil)
                VStack(alignment: .leading, spacing: 1) {
                    Text(T("%@ hat abgelehnt", s.name)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                    Text(Fmt.stamp(iso: s.at)).font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            Text(note.isEmpty ? T("Ohne Grund abgelehnt. Frag am besten kurz nach.") : "„" + note + "“")
                .font(Typo.body).foregroundStyle(note.isEmpty ? Palette.soft : Palette.ink).fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(18).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func hint(_ t: String, tint: Color = Palette.surface) -> some View {
        Text(t).font(Typo.body).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, alignment: .leading)
            .padding(18).background(tint, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private func what(_ s: AgreementItem.Step) -> String {
        switch s.what {
        case "changed": return T("%@ hat geändert", s.name)
        case "signed": return T("%@ hat unterschrieben", s.name)
        case "declined": return T("%@ hat abgelehnt", s.name)
        case "withdrawn": return T("%@ hat zurückgezogen", s.name)
        default: return T("%@ hat geschickt", s.name)
        }
    }

    // MARK: Unterschreiben und Ablehnen

    /// Zurück und Titel stehen in EINER Zeile dicht unter dem Griff, kein leerer Raum darüber (Stefan, 30.12.2026, 21:14).
    private func back(_ title: String, _ go: @escaping () -> Void) -> some View {
        HStack(spacing: 12) {
            Button { Haptics.tap(); error = nil; withAnimation(.schifta) { go() } } label: { HeadDisc("chevron.left") }
                .buttonStyle(.plain).accessibilityLabel(T("Zurück"))
            Text(title).sheetTitle().lineLimit(1).minimumScaleFactor(0.75)
            Spacer(minLength: 0)
        }
        .padding(.top, -8)
    }

    @ViewBuilder private func pad(_ a: AgreementItem) -> some View {
        back(T("Deine Unterschrift")) { signing = false; strokes = [] }
        SignaturePadView(strokes: $strokes).frame(height: 260)
        HStack {
            Spacer()
            Button { Haptics.tap(); strokes = [] } label: {
                Text(T("Neu")).font(Typo.strong).foregroundStyle(Palette.ink).padding(.horizontal, 22).frame(minHeight: 44).background(Palette.fill, in: Capsule())
            }
            .buttonStyle(PressStyle()).disabled(strokes.isEmpty).opacity(strokes.isEmpty ? 0.45 : 1)
        }
    }

    @ViewBuilder private func refuse(_ a: AgreementItem) -> some View {
        back(T("Warum lehnst du ab?")) { declining = false }
        TextField(T("Ein kurzer Satz"), text: $reason, axis: .vertical).lineLimit(3...8).fieldStyle()
    }

    /// Das Papier bleibt in beiden Ansichten hell, wie ein echtes Blatt.
    private func sheet(_ a: AgreementItem) -> some View {
        let ink = Color(hex: 0x141414)
        let old = Set((a.before ?? "").components(separatedBy: "\n").map { $0.trimmingCharacters(in: .whitespaces) })
        return VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(a.text.components(separatedBy: "\n").enumerated()), id: \.offset) { _, line in
                let s = line.trimmingCharacters(in: .whitespaces)
                if s.isEmpty { Color.clear.frame(height: 12) } else {
                    let head = s.count < 80 && s.range(of: #"^(§\s*\d+|\d{1,2}\.\s+\S)"#, options: .regularExpression) != nil
                    let fresh = a.before != nil && a.status == "open" && !old.contains(s)
                    Text(line).font(.pt(15, head ? .bold : .regular)).foregroundStyle(ink).lineSpacing(3)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.vertical, 1).padding(.horizontal, 6)
                        .background(fresh ? Color(hex: 0x1F7AF0).opacity(0.14) : .clear, in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                        .padding(.horizontal, -6)
                }
            }
            VStack(spacing: 20) { field(a, "company"); field(a, "person") }.padding(.top, 34)
        }
        .padding(.horizontal, 22).padding(.vertical, 28)
        .background(Color(hex: 0xF7F9FD), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
    }

    @ViewBuilder private func field(_ a: AgreementItem, _ side: String) -> some View {
        let s = a.sign(side)
        let mine = side == a.mine && canSign(a)
        VStack(alignment: .leading, spacing: 8) {
            if let s, let img = Self.picture(s.image) {
                Image(uiImage: img).resizable().scaledToFit().frame(maxWidth: .infinity, minHeight: 80, maxHeight: 80, alignment: .bottomLeading)
                    .accessibilityLabel(T("Unterschrift von %@", s.name))
            } else {
                // Auch ein Tipp auf das eigene Feld öffnet die Unterschrift; blau ist nur die Taste unten.
                Text(a.status == "open" ? T("Noch offen") : " ").font(Typo.small).foregroundStyle(Color(hex: 0x666666))
                    .frame(maxWidth: .infinity, minHeight: 60, alignment: .bottomLeading)
                    .contentShape(Rectangle())
                    .onTapGesture { if mine { begin() } }
            }
            Rectangle().fill(Color(hex: 0x141414)).frame(height: 1.5)
            Text(s?.name ?? (side == "company" ? a.companyName : a.person.name)).font(.pt(15, .bold)).foregroundStyle(Color(hex: 0x141414))
            Text(s.map { Fmt.stamp(iso: $0.at) } ?? (side == "company" ? T("für die Firma") : T("persönlich"))).font(Typo.small).foregroundStyle(Color(hex: 0x666666))
        }
    }

    private func canSign(_ a: AgreementItem) -> Bool { a.myTurn && a.gaps != true && a.paper == nil }

    static func picture(_ dataURL: String) -> UIImage? {
        guard let raw = dataURL.split(separator: ",", maxSplits: 1).last, let d = Data(base64Encoded: String(raw)) else { return nil }
        return UIImage(data: d)
    }

    // MARK: Ändern

    @ViewBuilder private func edit(_ a: AgreementItem) -> some View {
        back(T("Was soll anders sein?")) { editing = false }
        // Leere Angaben stehen als Felder oben, statt als Striche im Text (Stefan, 30.12.2026, 21:14).
        if draft.contains("____") { BlankFields(text: draft, labels: a.blanks, values: $values) }
        AgreementAI(text: $draft, templateId: a.templateId)
        TextField(T("Text des Vertrags"), text: $draft, axis: .vertical).font(Typo.body).foregroundStyle(Palette.ink).lineLimit(10...400)
            .padding(20).cardGround(26)
        TextField(T("Warum? Ein kurzer Satz dazu"), text: $why, axis: .vertical).lineLimit(2...8).fieldStyle()
    }

    // MARK: Knöpfe

    /// Eine Haupttaste, alles andere steht im Menü „…".
    @ViewBuilder private func bar(_ a: AgreementItem) -> some View {
        VStack(spacing: 10) {
            if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, alignment: .leading) }
            if editing {
                BigButton(title: a.status == "declined" ? T("Neu schicken") : T("Änderung schicken"), busy: busy == "change") { patch(a, ["action": "change", "text": Blanks.fill(draft, a.blanks, values), "note": why], "change") }
                    .disabled(a.status != "declined" && Blanks.fill(draft, a.blanks, values).trimmingCharacters(in: .whitespacesAndNewlines) == a.text.trimmingCharacters(in: .whitespacesAndNewlines))
            } else if signing {
                BigButton(title: T("Fertig"), busy: busy == "sign") { patch(a, ["action": "sign", "image": SignaturePadView.png(strokes)], "sign") }
                    .disabled(SignaturePadView.length(strokes) < 40)
            } else if declining {
                BigButton(title: T("Ablehnen"), busy: busy == "decline") { patch(a, ["action": "decline", "note": reason], "decline") }
            } else {
                HStack(spacing: 10) {
                    primary(a)
                    more(a)
                }
            }
        }
        .disabled(!busy.isEmpty)
        .padding(.horizontal, Metrics.pagePadding).padding(.top, 12).padding(.bottom, 8)
        .sheetGround()
    }

    @ViewBuilder private func primary(_ a: AgreementItem) -> some View {
        if again(a) {
            BigButton(title: T("Neu bearbeiten und schicken"), busy: false) {
                Haptics.tap()
                if a.file != nil { rescan = true } else { startEdit(a) }
            }
        } else if a.status == "open", a.gaps == true, a.file == nil {
            let filled = Blanks.fill(a.text, a.blanks, values)
            BigButton(title: T("Speichern und schicken"), busy: busy == "change") { patch(a, ["action": "change", "text": filled], "change") }
                .disabled(filled == a.text)
        } else if canSign(a) {
            BigButton(title: T("Unterschreiben"), busy: false) { begin() }
        } else if a.status == "open", a.paper != nil {
            BigButton(title: T("Ausdrucken"), busy: busy == "pdf") { pdf(a, share: true) }
        } else {
            BigButton(title: T("Als PDF"), busy: busy == "pdf") { pdf(a) }
        }
    }

    private func more(_ a: AgreementItem) -> some View {
        Menu {
            // Steht „Als PDF" schon unten als Taste, nicht noch einmal im Menü.
            if again(a) || canSign(a) || (a.status == "open" && (a.paper != nil || (a.gaps == true && a.file == nil))) {
                Button { pdf(a) } label: { Label(T("Als PDF"), systemImage: "doc.text") }
            }
            Button { pdf(a, share: true) } label: { Label(T("Teilen"), systemImage: "square.and.arrow.up") }
            if a.status == "open", a.file == nil { Button { startEdit(a) } label: { Label(T("Etwas ändern"), systemImage: "pencil") } }
            Button { filing = true } label: { Label(T("Papier fotografieren"), systemImage: "doc.viewfinder") }
            if a.status == "open" {
                if a.from == a.mine {
                    Button(role: .destructive) { sure = true } label: { Label(T("Zurückziehen"), systemImage: "arrow.uturn.backward") }
                } else {
                    Button(role: .destructive) { error = nil; reason = ""; withAnimation(.schifta) { declining = true } } label: { Label(T("Ablehnen"), systemImage: "xmark") }
                }
            }
        } label: {
            Image(systemName: "ellipsis").font(.mark(18, .bold)).foregroundStyle(Palette.ink).frame(width: 48, height: 48).background(Palette.fill, in: Circle())
        }
        .accessibilityLabel(T("Mehr"))
        .confirmationDialog(T("Vertrag zurückziehen?"), isPresented: $sure, titleVisibility: .visible) {
            Button(T("Zurückziehen"), role: .destructive) { patch(a, ["action": "withdraw"], "withdraw") }
        }
    }

    private func begin() { Haptics.tap(); strokes = []; error = nil; withAnimation(.schifta) { signing = true } }
    private func startEdit(_ a: AgreementItem) { draft = a.text; why = ""; error = nil; withAnimation(.schifta) { editing = true } }

    private func patch(_ a: AgreementItem, _ extra: [String: Any], _ tag: String) {
        busy = tag
        error = nil
        Task {
            do {
                let r: Done = try await state.api.request("PATCH", "api/agreements", body: extra.merging(["id": a.id, "version": a.version]) { $1 })
                Haptics.notify(.success)
                withAnimation(.schifta) { item = r.agreement; signing = false; editing = false; declining = false; strokes = [] }
                prefill(r.agreement)
            } catch {
                self.error = state.handle(error)
                // Inzwischen geändert: die neue Fassung zeigen, nichts Altes unterschreiben.
                if case APIError.server(_, _, 409) = error { signing = false; strokes = []; await load() }
            }
            busy = ""
        }
    }

    private func pdf(_ a: AgreementItem, share: Bool = false) {
        busy = "pdf"
        Task {
            do {
                let url = try await state.api.download("GET", "api/agreements/pdf", query: ["id": a.id], fallbackName: "vertrag.pdf")
                if share { sharing = ShareFile(url: url) } else { file = url }
            } catch { self.error = state.handle(error) }
            busy = ""
        }
    }

    private func original(_ a: AgreementItem) {
        busy = "original"
        Task {
            do { file = try await state.api.download("GET", "api/agreements/pdf", query: ["id": a.id, "original": "1"], fallbackName: "vertrag.pdf") } catch { self.error = state.handle(error) }
            busy = ""
        }
    }

    private func prefill(_ a: AgreementItem) {
        let site = state.sites.first { $0.name.lowercased() == (a.siteName ?? "").lowercased() }
        values.merge(Blanks.known(company: a.companyName, person: a.person.name, site: site)) { typed, _ in typed }
    }

    private func load() async {
        do {
            let r: AgreementsResponse = try await state.api.get("api/agreements")
            let found = r.agreements?.items.first { $0.id == id }
            withAnimation(.schifta) { item = found }
            if let found { prefill(found) }
            failed = item == nil
        } catch { failed = item == nil && !(error is CancellationError); state.handle(error) }
    }
}

/// Freie Zusätze: der Server baut sie nach festen Regeln ein. Kein Vertragsinhalt geht an ein Sprachmodell.
struct AgreementAI: View {
    @EnvironmentObject private var state: AppState
    @Binding var text: String
    var templateId: String?
    @State private var open = false
    @State private var ask = ""
    @State private var busy = false
    @State private var error: String?
    private struct Out: Decodable { var text: String }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Button { Haptics.tap(); withAnimation(.schifta) { open.toggle() } } label: {
                HStack(spacing: 12) {
                    AvenIris(size: 30).frame(width: 30, height: 30)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(T("Mit Nello ergänzen")).font(Typo.strong).foregroundStyle(Palette.ink)
                        if !open { Text(T("Sag in einem Satz, was dazu soll")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8) }
                    }
                    Spacer(minLength: 8)
                    Image(systemName: open ? "chevron.up" : "chevron.down").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if open {
                TextField(T("Zum Beispiel: 30 Tage Urlaub"), text: $ask, axis: .vertical)
                    .font(Typo.body).foregroundStyle(Palette.ink).lineLimit(2...6)
                HStack {
                    if let error { Text(error).font(Typo.small).foregroundStyle(Palette.danger) }
                    Spacer(minLength: 8)
                    Button { go() } label: {
                        Group { if busy { ProgressView().tint(Palette.ink) } else { Text(T("Einfügen")) } }
                            .font(Typo.strong).foregroundStyle(Palette.ink).padding(.horizontal, 20).frame(minHeight: 46).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy || ask.trimmingCharacters(in: .whitespaces).isEmpty).opacity(ask.isEmpty ? 0.45 : 1)
                }
            }
        }
        .padding(18).cardGround(26)
    }

    private func go() {
        busy = true
        error = nil
        Task {
            do {
                var body: [String: Any] = ["text": text, "instruction": ask, "fresh": text.isEmpty]
                if let templateId { body["templateId"] = templateId }
                let r: Out = try await state.api.request("POST", "api/templates/ai", body: body)
                withAnimation(.schifta) { text = r.text }
                ask = ""
                Haptics.notify(.success)
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}

/// Neuer Vertrag: wer, Vorlage oder KI, schicken.
struct AgreementNewSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let people: [AgreementsResponse.Person]
    let templates: [AgreementsResponse.Template]
    let lead: Bool
    var company: String? = nil
    /// Vom Objekt aus geschrieben: der Vertrag liegt danach dort.
    var preset = ""
    let done: (String) -> Void
    @State private var to = ""
    @State private var site = ""
    @State private var labels: [String]?
    @State private var values: [String: String] = [:]
    @State private var title = ""
    @State private var text = ""
    @State private var templateId: String?
    @State private var busy = false
    @State private var error: String?
    private struct Done: Decodable { var agreement: AgreementItem }

    private var ready: Bool { (!lead || !to.isEmpty) && !title.trimmingCharacters(in: .whitespaces).isEmpty && text.count >= 20 }
    private var person: String? { lead ? people.first { $0.email == to }?.name : state.me?.name }

    var body: some View {
        FormSheet(title: lead ? T("Wer soll unterschreiben?") : T("An deine Leitung"), button: T("Zum Unterschreiben schicken"), ready: ready, busy: busy, error: error, go: send) {
            if lead {
                if people.isEmpty { Text(T("Lade zuerst jemanden in deine Firma ein.")).font(Typo.body).foregroundStyle(Palette.soft) }
                WrapRow(spacing: 8) { ForEach(people) { p in FaceChip(name: p.name, email: p.email, on: to == p.email, label: Who.short(p.name, p.email, among: people.map(\.name))) { to = p.email } } }
                if text.isEmpty {
                    WrapRow(spacing: 8) { ForEach(templates) { t in PickChip(t.title, on: false) { use(t) } } }
                }
            }
            if !lead { LeadPick(to: $to) }
            TextField(T("Name des Vertrags"), text: $title).fieldStyle()
            SiteChoice(site: $site)
            if text.contains("____") {
                BlankFields(text: text, labels: labels, values: $values)
                // Vor dem Schicken steht da, was noch leer ist (Stefan, 30.12.2026, 21:14: der Vertrag ging mit Lücken raus).
                let left = Blanks.open(text, labels, values)
                if left > 0 {
                    Text(left == 1 ? T("1 Angabe ist noch leer. Die andere Seite kann sie ausfüllen, sonst trag sie hier ein.") : T("%d Angaben sind noch leer. Die andere Seite kann sie ausfüllen, sonst trag sie hier ein.", left))
                        .font(Typo.small).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(14)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
            }
            AgreementAI(text: $text, templateId: templateId)
            TextField(T("Text des Vertrags"), text: $text, axis: .vertical).font(Typo.body).foregroundStyle(Palette.ink).lineLimit(8...400)
                .padding(20).cardGround(26)
        }
        .onAppear { if site.isEmpty, !preset.isEmpty { site = preset } }
        .onChange(of: to) { _, _ in if lead { prefill(replace: true) } }
        .onChange(of: site) { _, _ in prefill(replace: true) }
    }

    /// Firma, Name und Objekt stehen schon drin.
    private func prefill(replace: Bool) {
        let chosen = state.sites.first { $0.name == site }
        values.merge(Blanks.known(company: company, person: person, site: chosen)) { typed, new in replace ? new : typed }
    }

    private func use(_ t: AgreementsResponse.Template) {
        let name = people.first { $0.email == to }?.name
        templateId = t.id
        title = name.map { t.title + " " + $0 } ?? t.title
        labels = t.blanks
        withAnimation(.schifta) { text = t.text.replacingOccurrences(of: "{{person}}", with: "________") }
        prefill(replace: true)
    }

    private func send() {
        guard !busy else { return }
        busy = true
        error = nil
        Task {
            do {
                var body: [String: Any] = ["to": lead ? to : LeadPick.valid(to, state), "title": title, "text": Blanks.fill(text, labels, values)]
                if !site.isEmpty { body["siteName"] = site }
                if let templateId { body["templateId"] = templateId }
                let r: Done = try await state.api.request("POST", "api/agreements", body: body)
                Haptics.notify(.success)
                dismiss()
                done(r.agreement.id)
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}

/// „An deine Leitung": wer es bekommt, mit Gesicht und Rolle. Gibt es mehrere, wählt ein Tipp (E12, Stefan, 29.12.2026, 18:42).
struct LeadPick: View {
    @EnvironmentObject private var state: AppState
    @Binding var to: String

    /// Inhaber zuerst, dann die übrige Leitung. Mich selbst nicht.
    @MainActor static func all(_ state: AppState) -> [Member] {
        let owner = state.company?.company?.ownerEmail?.lowercased() ?? "", me = state.me?.email.lowercased() ?? ""
        let leads = (state.company?.members?.items ?? []).filter { $0.memberRole == "admin" && $0.id != me }
        return leads.filter { $0.id == owner } + leads.filter { $0.id != owner }.sorted { $0.displayName < $1.displayName }
    }
    /// Nur wer wirklich zur Leitung gehört; leer heißt: der Server nimmt den Inhaber.
    @MainActor static func valid(_ to: String, _ state: AppState) -> String { all(state).contains { $0.id == to.lowercased() } ? to : "" }

    var body: some View {
        let leads = Self.all(state), chosen = Self.valid(to, state).isEmpty ? leads.first?.id ?? "" : to.lowercased()
        VStack(spacing: 6) {
            ForEach(leads) { m in
                if leads.count == 1 { row(m, on: false) } else {
                    Button { Haptics.select(); withAnimation(.schifta) { to = m.id } } label: { row(m, on: m.id == chosen, pick: true) }
                        .buttonStyle(PressStyle()).accessibilityAddTraits(m.id == chosen ? .isSelected : [])
                }
            }
        }
    }

    private func row(_ m: Member, on: Bool, pick: Bool = false) -> some View {
        let owner = m.id == state.company?.company?.ownerEmail?.lowercased()
        return HStack(spacing: 14) {
            Avatar(name: m.displayName, size: 48, email: m.email, opens: !pick, live: false)
            VStack(alignment: .leading, spacing: 1) {
                Text(m.displayName).font(.pt(17, .semibold)).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                Text(roleWord(owner: owner, memberRole: "admin")).font(.pt(15, .medium)).foregroundStyle(on ? Palette.pickedInk.opacity(0.75) : Palette.soft)
            }
            .lineLimit(1)
            Spacer(minLength: 8)
            if on { Image(systemName: "checkmark").font(.mark(16, .heavy)).foregroundStyle(Palette.pickedInk) }
        }
        .padding(.horizontal, 12).padding(.vertical, 9).frame(maxWidth: .infinity, alignment: .leading)
        .background(on ? Palette.picked : Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .contentShape(Rectangle()).accessibilityElement(children: .combine)
    }
}

/// Mit dem Finger unterschreiben. Die Linie ist weich, das Bild wird zugeschnitten.
struct SignaturePadView: View {
    @Binding var strokes: [[CGPoint]]
    @State private var drawing = false

    var body: some View {
        Canvas { g, _ in
            for s in strokes { g.stroke(Path(Self.line(s)), with: .color(Color(hex: 0x0B1A45)), style: StrokeStyle(lineWidth: 2.8, lineCap: .round, lineJoin: .round)) }
        }
        .background(Color(hex: 0x1F7AF0).opacity(0.08), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .contentShape(Rectangle())
        .highPriorityGesture(
            DragGesture(minimumDistance: 0, coordinateSpace: .local)
                .onChanged { v in
                    if !drawing { drawing = true; strokes.append([v.startLocation]) }
                    strokes[strokes.count - 1].append(v.location)
                }
                .onEnded { _ in drawing = false }
        )
        .accessibilityLabel(T("Unterschriftsfeld"))
        .onChange(of: strokes.isEmpty) { _, empty in if empty { drawing = false } }
    }

    /// Durch die Mitten der Punkte: rund statt eckig.
    private static func line(_ p: [CGPoint]) -> CGPath {
        let path = CGMutablePath()
        guard let first = p.first else { return path }
        path.move(to: first)
        for i in 1..<max(1, p.count) {
            let a = p[i - 1], b = p[i]
            path.addQuadCurve(to: CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2), control: a)
        }
        if let last = p.last { path.addLine(to: last) }
        return path
    }

    static func length(_ strokes: [[CGPoint]]) -> CGFloat {
        strokes.reduce(0) { sum, s in zip(s, s.dropFirst()).reduce(sum) { $0 + hypot($1.1.x - $1.0.x, $1.1.y - $1.0.y) } }
    }

    static func png(_ strokes: [[CGPoint]]) -> String {
        let all = CGMutablePath()
        strokes.forEach { all.addPath(line($0)) }
        let box = all.boundingBoxOfPath.insetBy(dx: -8, dy: -8)
        guard !box.isNull, box.width > 0, box.height > 0 else { return "" }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 2
        format.opaque = false
        let img = UIGraphicsImageRenderer(size: box.size, format: format).image { r in
            let c = r.cgContext
            c.translateBy(x: -box.minX, y: -box.minY)
            c.setStrokeColor(UIColor(red: 0.043, green: 0.102, blue: 0.27, alpha: 1).cgColor)
            c.setLineWidth(2.8); c.setLineCap(.round); c.setLineJoin(.round)
            c.addPath(all); c.strokePath()
        }
        return "data:image/png;base64," + (img.pngData()?.base64EncodedString() ?? "")
    }
}

/// Anhängsel für Seiten, auf denen Verträge stehen: laden, öffnen, neu.
struct AgreementsHost: ViewModifier {
    @EnvironmentObject private var state: AppState
    @Binding var res: AgreementsResponse?
    @Binding var openId: String?
    /// Wunsch der leeren Seite: „write" oder „scan".
    @Binding var ask: String
    /// Nach dem Ablegen lädt die Seite ihre Dateien neu.
    var filed: () async -> Void = {}
    @State private var writing = false
    @State private var scanning = false
    private struct Pick: Identifiable { var id: String }

    static func ways(_ ask: Binding<String>, scanFirst: Bool) -> [NelloWay] {
        let scan = NelloWay(T("Dokument einscannen")) { ask.wrappedValue = "scan" }, write = NelloWay(T("Vertrag schreiben")) { ask.wrappedValue = "write" }
        return scanFirst ? [scan, write] : [write, scan]
    }

    func body(content: Content) -> some View {
        content
            .onChange(of: ask) { _, a in
                guard !a.isEmpty else { return }
                if a == "scan" { scanning = true } else { writing = true }
                ask = ""
            }
            .toolbar {
                HeadItem(.topBarTrailing) {
                    Menu {
                        Button { scanning = true } label: { Label(T("Dokument einscannen"), systemImage: "doc.viewfinder") }
                        Button { writing = true } label: { Label(T("Vertrag schreiben"), systemImage: "square.and.pencil") }
                    } label: { HeadIcon("plus") }
                    .accessibilityLabel(T("Vertrag schicken"))
                }
            }
            .sheet(item: Binding(get: { openId.map { Pick(id: $0) } }, set: { openId = $0?.id }), onDismiss: { Task { await load() } }) { p in
                AgreementSheet(id: p.id).presentationDetents([.large]).schiftaSheet()
            }
            .sheet(isPresented: $writing, onDismiss: { Task { await load() } }) {
                AgreementNewSheet(people: res?.people?.items ?? [], templates: res?.templates?.items ?? [], lead: res?.lead == true, company: res?.company) { id in open(id) }
                    .fittedSheet()
            }
            .sheet(isPresented: $scanning, onDismiss: { Task { await load(); await filed() } }) {
                DocScanSheet(lead: res?.lead == true, people: res?.people?.items ?? []) { id in if let id { open(id) } }
                    .fittedSheet()
            }
            .task { await load() }
    }

    private func open(_ id: String) {
        Task { try? await Task.sleep(nanoseconds: 450_000_000); openId = id }
    }

    private func load() async {
        guard var r: AgreementsResponse = try? await state.api.get("api/agreements") else { return }
        // Mitarbeitersicht („Putzkonto", 02.01.2027): nur Verträge, die mich selbst betreffen. Die Arbeitsverträge der anderen mit
        // ihrem Lohn gehören nicht hierher, auch wenn das Konto Leitungsrechte hat.
        if state.lens != .admin {
            let mail = (state.me?.email ?? "").lowercased()
            r.agreements = LossyList(items: (r.agreements?.items ?? []).filter { $0.mine == "person" || $0.person.email.lowercased() == mail })
            r.people = LossyList(items: [])
            r.lead = false
        }
        let fresh = r
        withAnimation(.schifta) { res = fresh }
    }
}
