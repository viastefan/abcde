import PDFKit
import PhotosUI
import QuickLook
import SwiftUI
import VisionKit

// MARK: - Nachweise an der Karte (M1, Stefan, 30.12.2026, 03:59)
//
// Alles, was die Firma von jemandem braucht, liegt an der Karte der Person: unterschriebene Verträge, Fotos von Papier, freigegebene
// Stundenzettel, Belehrungen. Dieselben Nachweise öffnet der Code der Karte auf der Archiv-Seite.
// Server: `api/archiv/nachweise` (lib/nachweise). Nichts davon geht an ein Sprachmodell, nichts wird auf dem Gerät gemerkt.

struct ProofItem: Decodable, Identifiable, Equatable {
    var id: String
    /// vertrag | papiervertrag | stundenzettel | bestaetigung | belehrung | unterlage
    var art: String
    var titel: String
    var datum: String?
    var von: String?
    var firma: String?
    /// Selbst abgelegt, lässt sich also selbst löschen.
    var meins: Bool?

    var symbol: String {
        switch art {
        case "vertrag", "papiervertrag": return "signature"
        case "stundenzettel": return "clock"
        case "belehrung": return "checkmark.shield"
        case "bestaetigung": return "envelope.open"
        default: return "doc"
        }
    }
    /// Tag, dazu wer es abgelegt hat, wenn das jemand anderes war.
    var line: String {
        let day = (datum ?? "").count == 10 ? Fmt.date(fromDayKey: datum) : ISODate.parse(datum)
        return [day.map { Fmt.date($0) } ?? "", meins == true ? "" : von ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
    }
}

struct ProofsResponse: Decodable {
    struct Wanted: Decodable, Equatable, Identifiable { var name: String; var da: Bool; var id: String { name } }
    var nachweise: LossyList<ProofItem>?
    var verlangt: LossyList<Wanted>?
    var darfHochladen: Bool?

    var items: [ProofItem] { nachweise?.items ?? [] }
    var wanted: [Wanted] { verlangt?.items ?? [] }
    var missing: [Wanted] { wanted.filter { !$0.da } }
}

/// Die Zeile unter der Karte: was da ist, was noch fehlt. Ein Tipp öffnet alles.
struct ProofsRow: View {
    @EnvironmentObject private var state: AppState
    /// nil: die eigene Karte. Sonst die Adresse der Person, nur für die Leitung.
    var person: String? = nil
    var name: String = ""
    @State private var data: ProofsResponse?
    @State private var open = false

    private var sub: String {
        guard let d = data else { return "" }
        if let first = d.missing.first { return d.missing.count == 1 ? T("Fehlt: %@", first.name) : T("%d fehlen noch", d.missing.count) }
        return d.items.isEmpty ? "" : d.items.count == 1 ? T("1 liegt an der Karte") : T("%d liegen an der Karte", d.items.count)
    }

    var body: some View {
        Button { Haptics.tap(); open = true } label: {
            HStack(spacing: 14) {
                GlowIcon(name: "dokumente", size: 30)
                VStack(alignment: .leading, spacing: 1) {
                    Text(T("Nachweise")).font(Typo.strong).foregroundStyle(Palette.ink)
                    if !sub.isEmpty { Text(sub).font(Typo.small).foregroundStyle(Palette.soft).contentTransition(.opacity) }
                }
                .lineLimit(1).minimumScaleFactor(0.85)
                Spacer(minLength: 6)
                // Verlangt die Firma etwas, zeigt derselbe kleine Kreis wie im Profil, wie viel davon da ist.
                if let d = data, !d.wanted.isEmpty {
                    let share = CGFloat(d.wanted.count - d.missing.count) / CGFloat(d.wanted.count)
                    ZStack {
                        Circle().stroke(Palette.ink.opacity(0.08), lineWidth: 2.6)
                        Circle().trim(from: 0, to: share).stroke(Palette.calm, style: StrokeStyle(lineWidth: 2.6, lineCap: .round)).rotationEffect(.degrees(-90))
                    }
                    .frame(width: 22, height: 22).accessibilityHidden(true)
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 10).frame(minHeight: 60).cardGround(24).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .combine)
        .task(id: person ?? "") { await load() }
        .sheet(isPresented: $open, onDismiss: { Task { await load() } }) {
            ProofsSheet(person: person, name: name).environmentObject(state).schiftaSheet()
        }
    }

    private func load() async {
        let query: [String: String] = person.map { ["person": $0] } ?? [:]
        if let r: ProofsResponse = try? await state.api.get("api/archiv/nachweise", query: query) { withAnimation(.schifta) { data = r } }
    }
}

/// Alle Nachweise einer Karte: oben, was noch fehlt, darunter Verträge, Unterlagen und Stundenzettel.
struct ProofsSheet: View {
    @EnvironmentObject private var state: AppState
    var person: String? = nil
    var name: String = ""
    @State private var data: ProofsResponse?
    @State private var failed = false
    @State private var adding: Adding?
    @State private var file: URL?
    @State private var loading: String?
    @State private var drop: ProofItem?
    @State private var error: String?
    @State private var tall: CGFloat = 360

    /// `wanted`: für welche verlangte Unterlage das Foto ist, sonst leer.
    private struct Adding: Identifiable { let id = UUID(); var wanted = "" }
    private struct Done: Decodable { var ok: Bool? }

    private var groups: [(title: String, items: [ProofItem])] {
        let all = data?.items ?? []
        let contracts = all.filter { $0.art == "vertrag" || $0.art == "papiervertrag" }
        let sheets = all.filter { $0.art == "stundenzettel" }
        let rest = all.filter { i in !contracts.contains(i) && !sheets.contains(i) }
        return [(T("Verträge"), contracts), (T("Unterlagen"), rest), (T("Stundenzettel"), sheets)].filter { !$0.1.isEmpty }.map { (title: $0.0, items: $0.1) }
    }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 22) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Nachweise")).sheetTitle()
                    if !name.isEmpty { Text(name).font(Typo.body).foregroundStyle(Palette.soft).lineLimit(1) }
                }
                if let error, !error.isEmpty {
                    Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(14)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                if let d = data { list(d) }
                else if failed { LoadFailed { failed = false; Task { await load() } }.padding(.vertical, 30) }
                else { SkeletonCards(count: 2, height: 100) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 14)
            .onGeometryChange(for: CGFloat.self) { $0.size.height.rounded() } action: { tall = $0 }
        } foot: {
            if data?.darfHochladen == true { BigButton(title: T("Nachweis ablegen"), busy: false) { Haptics.tap(); adding = Adding() } }
        }
        .sheetGround()
        // So hoch wie der Inhalt, höchstens fast der ganze Bildschirm.
        .presentationDetents([.height(min(780, max(300, tall + (data?.darfHochladen == true ? 92 : 20))))])
        .quickLookPreview($file)
        .task { await load() }
        .sheet(item: $adding) { a in
            ProofAddSheet(person: person, wanted: a.wanted) { await load() }.environmentObject(state).schiftaSheet()
        }
        .confirmationDialog(T("Nachweis löschen?"), isPresented: Binding(get: { drop != nil }, set: { if !$0 { drop = nil } }), titleVisibility: .visible) {
            if let d = drop { Button(T("Löschen"), role: .destructive) { remove(d) } }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Das lässt sich nicht zurückholen.")) }
    }

    @ViewBuilder private func list(_ d: ProofsResponse) -> some View {
        if !d.missing.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Text(T("Fehlt noch")).sectionHead()
                VStack(spacing: 2) {
                    ForEach(d.missing) { w in
                        HStack(spacing: 14) {
                            Circle().stroke(Palette.ink.opacity(0.2), lineWidth: 2).frame(width: 20, height: 20).frame(width: 28).accessibilityHidden(true)
                            Text(w.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2)
                            Spacer(minLength: 8)
                            if d.darfHochladen == true {
                                Button { Haptics.tap(); adding = Adding(wanted: w.name) } label: {
                                    Label(T("Foto"), systemImage: "camera").font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                                        .padding(.horizontal, 15).frame(height: 38).background(Palette.smallKey, in: Capsule())
                                }
                                .buttonStyle(PressStyle()).accessibilityLabel(w.name + ", " + T("Foto"))
                            }
                        }
                        .padding(.horizontal, 12).frame(minHeight: 56)
                    }
                }
                .padding(6).cardGround(24).environment(\.onCard, true)
            }
        }
        if d.items.isEmpty, d.missing.isEmpty {
            VStack(spacing: 0) {
                SunkIcon(name: "dokumente", size: 112).padding(.bottom, 14)
                Text(T("Noch kein Nachweis")).font(.pt(22, .bold)).tracking(-0.4).foregroundStyle(Palette.ink)
                Text(T("Fotografiere den Vertrag, dann liegt er an der Karte.")).font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center).padding(.top, 4)
            }
            .frame(maxWidth: .infinity).padding(.vertical, 16)
        }
        ForEach(groups, id: \.0) { g in
            VStack(alignment: .leading, spacing: 10) {
                Text(g.title).sectionHead()
                VStack(spacing: 2) { ForEach(g.items) { row($0) } }
                    .padding(6).cardGround(24).environment(\.onCard, true)
            }
        }
    }

    private func row(_ p: ProofItem) -> some View {
        HStack(spacing: 0) {
            Button { show(p) } label: {
                HStack(spacing: 14) {
                    Group {
                        if loading == p.id { ProgressView() } else { Image(systemName: p.symbol).font(.mark(18, .medium)).foregroundStyle(Palette.ink) }
                    }
                    .frame(width: 28, height: 28)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(p.titel).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                        Text(p.line).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                    }
                    Spacer(minLength: 0)
                }
                .padding(.leading, 12).padding(.vertical, 8).frame(minHeight: 56).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityHint(T("Ansehen"))
            // Löschen nur, was man selbst abgelegt hat: der Rest ist ein Beleg der anderen Seite.
            if p.meins == true {
                Menu {
                    Button(role: .destructive) { drop = p } label: { Label(T("Löschen"), systemImage: "trash") }
                } label: {
                    Image(systemName: "ellipsis").font(.mark(16, .bold)).foregroundStyle(Palette.soft).frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .accessibilityLabel(T("Mehr"))
            }
        }
    }

    private func query(_ more: [String: String] = [:]) -> [String: String] {
        var q = more
        if let person { q["person"] = person }
        return q
    }

    private func load() async {
        do {
            let r: ProofsResponse = try await state.api.get("api/archiv/nachweise", query: query())
            withAnimation(.schifta) { data = r; failed = false; error = nil }
        } catch is CancellationError {
        } catch {
            let text = state.handle(error)
            withAnimation(.schifta) { if data == nil { failed = true } else { self.error = text } }
        }
    }

    private func show(_ p: ProofItem) {
        guard loading == nil else { return }
        Haptics.tap(); loading = p.id; error = nil
        Task {
            do { file = try await state.api.download("GET", "api/archiv/nachweise", query: query(["id": p.id]), fallbackName: "Nachweis.pdf") }
            catch { self.error = state.handle(error) }
            loading = nil
        }
    }

    private func remove(_ p: ProofItem) {
        error = nil
        Task {
            var body: [String: Any] = ["action": "loeschen", "id": p.id]
            if let person { body["person"] = person }
            do {
                let _: Done = try await state.api.request("POST", "api/archiv/nachweise", body: body)
                Haptics.notify(.success)
                await load()
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

/// Einen Nachweis ablegen: scannen, Foto oder PDF wählen, sagen, was es ist, fertig.
struct ProofAddSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let person: String?
    /// Verlangte Unterlage: Name und Art stehen dann fest.
    let wanted: String
    let done: () async -> Void

    @State private var art = "papiervertrag"
    @State private var title = T("Arbeitsvertrag")
    @State private var file: ChatDraftFile?
    @State private var camera = false
    @State private var choosingFile = false
    @State private var choosingPhotos = false
    @State private var picks: [PhotosPickerItem] = []
    @State private var look: URL?
    @State private var busy = false
    @State private var error: String?
    @State private var tall: CGFloat = 330
    private struct Done: Decodable { var id: String? }

    private var arts: [(id: String, title: String)] { [("papiervertrag", T("Vertrag")), ("belehrung", T("Belehrung")), ("unterlage", T("Etwas anderes"))] }
    private var clean: String { wanted.isEmpty ? title.trimmingCharacters(in: .whitespacesAndNewlines) : wanted }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 18) {
                HStack(spacing: 12) {
                    Button { Haptics.tap(); dismiss() } label: { HeadDisc("chevron.left") }
                        .buttonStyle(.plain).accessibilityLabel(T("Zurück"))
                    Text(wanted.isEmpty ? T("Nachweis ablegen") : wanted).sheetTitle().lineLimit(1).minimumScaleFactor(0.7)
                    Spacer(minLength: 0)
                }
                if let f = file { chosen(f) } else { sources }
                if file != nil, wanted.isEmpty {
                    WrapRow(spacing: 8) { ForEach(arts, id: \.0) { a in PickChip(a.title, on: art == a.id) { pick(a.id) } } }
                    TextField(T("Name der Unterlage"), text: $title).submitLabel(.done).fieldStyle()
                }
                if let error, !error.isEmpty {
                    Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(14)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 14)
            .onGeometryChange(for: CGFloat.self) { $0.size.height.rounded() } action: { tall = $0 }
        } foot: {
            if file != nil { BigButton(title: T("Ablegen"), busy: busy) { send() }.disabled(clean.isEmpty || busy) }
        }
        .sheetGround()
        .presentationDetents([.height(min(700, tall + (file == nil ? 24 : 96)))])
        .interactiveDismissDisabled(busy)
        .quickLookPreview($look)
        .fullScreenCover(isPresented: $camera) { DocumentScanner { take($0) }.ignoresSafeArea() }
        .fileImporter(isPresented: $choosingFile, allowedContentTypes: [.pdf, .image]) { r in
            guard case .success(let url) = r else { return }
            guard let f = ChatFiles.file(url) else { take(nil); return }
            if f.type == "application/pdf" { take(f) }
            else if let image = UIImage(data: f.data) { take(DocScanSheet.pdf([image])) }
            else { take(nil) }
        }
        .photosPicker(isPresented: $choosingPhotos, selection: $picks, maxSelectionCount: ProofPack.most, matching: .images)
        .onChange(of: picks) { _, p in if !p.isEmpty { Task { await photos(p) } } }
    }

    private var sources: some View {
        VStack(spacing: 8) {
            if VNDocumentCameraViewController.isSupported { source("camera", T("Papier fotografieren")) { camera = true } }
            source("photo.on.rectangle", T("Fotos wählen")) { choosingPhotos = true }
            source("folder", T("PDF oder Datei wählen")) { choosingFile = true }
        }
    }

    private func source(_ symbol: String, _ text: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); error = nil; go() } label: {
            HStack(spacing: 14) {
                Image(systemName: symbol).font(.mark(19, .semibold)).foregroundStyle(Palette.ink).frame(width: 28)
                Text(text).font(Typo.strong).foregroundStyle(Palette.ink)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 18).frame(minHeight: 60).cardGround(24).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func chosen(_ f: ChatDraftFile) -> some View {
        HStack(spacing: 14) {
            Button { preview(f) } label: {
                HStack(spacing: 14) {
                    if let t = f.thumb { Image(uiImage: t).resizable().scaledToFill().frame(width: 52, height: 68).clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous)) }
                    else { PdfGlyph(tone: Color(hex: 0x1F7AF0)) }
                    Text(T("Ansehen")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            Button { Haptics.tap(); withAnimation(.schifta) { file = nil; error = nil } } label: {
                Text(T("Neu")).font(Typo.strong).foregroundStyle(Palette.ink).padding(.horizontal, 20).frame(minHeight: 44).background(Palette.fill, in: Capsule())
            }
            .buttonStyle(PressStyle()).disabled(busy)
        }
        .padding(16).cardGround(24)
    }

    /// Mit der Art wechselt der vorgeschlagene Name, solange niemand selbst einen geschrieben hat.
    private func pick(_ id: String) {
        let own = ![T("Arbeitsvertrag"), T("Belehrung"), ""].contains(title)
        art = id
        if !own { title = id == "papiervertrag" ? T("Arbeitsvertrag") : id == "belehrung" ? T("Belehrung") : "" }
    }

    private func take(_ f: ChatDraftFile?) {
        guard let f else { error = T("Die Datei konnte nicht gelesen werden."); return }
        error = nil
        withAnimation(.schifta) { file = f }
    }

    private func photos(_ items: [PhotosPickerItem]) async {
        var images: [UIImage] = []
        for item in items {
            if let data = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: data) { images.append(image) }
        }
        picks = []
        take(images.isEmpty ? nil : DocScanSheet.pdf(images))
    }

    private func preview(_ f: ChatDraftFile) {
        let to = FileManager.default.temporaryDirectory.appendingPathComponent(f.name.replacingOccurrences(of: "/", with: "-"))
        try? f.data.write(to: to)
        look = to
    }

    private func send() {
        guard let file, !busy, !clean.isEmpty else { return }
        busy = true; error = nil
        let raw = file.data
        // Verlangt die Firma etwas, sagt der Name schon, was es ist.
        let kind = wanted.isEmpty ? art : wanted.lowercased().contains("vertrag") ? "papiervertrag" : "unterlage"
        Task {
            defer { busy = false }
            let pages = await Task.detached(priority: .userInitiated) { ProofPack.pages(of: raw) }.value
            guard !pages.isEmpty else { error = T("Zu groß. Höchstens 6 Seiten auf einmal."); Haptics.notify(.warning); return }
            var body: [String: Any] = ["action": "upload", "art": kind, "titel": clean, "seiten": pages]
            if let person { body["person"] = person }
            if !wanted.isEmpty { body["fuer"] = wanted }
            do {
                let (data, _) = try await state.api.raw("POST", "api/archiv/nachweise", body: body, timeout: 120)
                guard (try? JSONDecoder().decode(Done.self, from: data))?.id != nil else { throw APIError.unreadable }
                Haptics.notify(.success)
                await done()
                dismiss()
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

/// Macht aus einem PDF das, was der Server annimmt: eine PDF bis knapp 3 MB, sonst höchstens sechs verkleinerte Seiten als Bild.
enum ProofPack {
    static let most = 6
    private static let limit = 2_900_000

    static func pages(of pdf: Data) -> [String] {
        if pdf.count <= limit { return ["data:application/pdf;base64," + pdf.base64EncodedString()] }
        guard let doc = PDFDocument(data: pdf), doc.pageCount > 0, doc.pageCount <= most else { return [] }
        for (side, quality) in [(1800.0, 0.6), (1500.0, 0.45), (1200.0, 0.35)] {
            var out: [Data] = []
            for i in 0..<doc.pageCount {
                guard let page = doc.page(at: i) else { return [] }
                let box = page.bounds(for: .mediaBox)
                let k = CGFloat(side) / max(box.width, box.height, 1)
                let image = page.thumbnail(of: CGSize(width: box.width * k, height: box.height * k), for: .mediaBox)
                guard let jpeg = image.jpegData(compressionQuality: CGFloat(quality)) else { return [] }
                out.append(jpeg)
            }
            if out.reduce(0, { $0 + $1.count }) <= limit { return out.map { "data:image/jpeg;base64," + $0.base64EncodedString() } }
        }
        return []
    }
}
