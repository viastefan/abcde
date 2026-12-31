import AVFoundation
import CoreImage.CIFilterBuiltins
import SwiftUI
import VisionKit

// Raum-Schild (Stefan, 28.12.2026, 11:30): ein QR-Code je Tür. Kunden sehen im Browser eine kleine Seite und melden dort etwas.
// Hier steht, was das Team davon hat: scannen, die Aufgaben genau dieses Raums abhaken, fertig. Regeln: src/lib/signs.ts.
// Der Scan startet nie eine Schicht.

struct SignCode: Identifiable, Equatable {
    let id: String
    /// Aus „https://www.stundello.de/r/CODE" (so stehen die gedruckten Schilder), derselben Adresse unter stundello.com oder „stundello://raum/CODE". Alles andere ist kein Raum-Schild.
    init?(_ text: String) {
        guard let u = URL(string: text.trimmingCharacters(in: .whitespacesAndNewlines)), let last = u.pathComponents.last else { return nil }
        let host = (u.host ?? "").lowercased()
        let web = ["www.stundello.de", "stundello.de", "stundello.com", "www.stundello.com"].contains(host) && u.pathComponents.count == 3 && u.pathComponents[1] == "r"
        guard web || (u.scheme == "stundello" && host == "raum") else { return nil }
        let code = last.uppercased()
        guard code.count == 10, code.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber) }) else { return nil }
        id = code
    }
}

struct SignInfo: Decodable {
    struct Last: Decodable { var ago: Int }
    struct Done: Decodable { var name: String?; var at: String?; var mine: Bool? }
    struct Item: Decodable, Identifiable {
        var task: String; var area: String; var title: String; var hint: String?; var done: Bool; var locked: Bool?
        var id: String { task + area }
    }
    struct Note: Decodable { var text: String; var name: String }
    /// Was jemand über genau dieses Schild gemeldet hat und noch offen ist.
    struct Report: Decodable, Identifiable { var id: String; var text: String; var again: Int? }
    struct Next: Decodable { var name: String; var letter: String }
    struct Team: Decodable {
        var lead: Bool; var site: String; var room: String; var index: Int; var focus: String?; var done: Done?; var items: [Item]
        var note: Note?; var reports: [Report]?; var next: Next?
    }
    var company: String
    var site: String
    var room: String
    var last: Last?
    var team: Team?
}

/// Öffnet das gescannte Schild, egal ob es aus der Kamera des iPhones oder aus der App kommt.
struct SignSheets: ViewModifier {
    @EnvironmentObject private var state: AppState
    func body(content: Content) -> some View {
        content.sheet(item: $state.sign) { s in
            RoomSignSheet(code: s.id).environmentObject(state).presentationDetents(Metrics.tall).schiftaSheet()
        }
    }
}

// MARK: - Nach dem Scannen

struct RoomSignSheet: View {
    let code: String
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var info: SignInfo?
    @State private var gone = false
    @State private var busy = ""
    @State private var error: String?
    @State private var reporting = false
    @State private var writing = false
    @State private var noteText = ""
    @FocusState private var noteOn: Bool
    private struct Ok: Decodable {}

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 22) {
                if let info { page(info) } else if gone { lost }
                if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, alignment: .leading).padding(16).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous)) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 24)
        } foot: {
            if let team = info?.team {
                if team.done == nil {
                    BigButton(title: T("Raum ist fertig"), busy: busy == "room") { room("done", team) }
                } else if team.lead || team.done?.mine == true {
                    QuietButton(title: T("Doch nicht fertig"), isLoading: busy == "room") { room("undone", team) }
                }
            } else if gone {
                QuietButton(title: T("Schließen")) { dismiss() }
            } else if info == nil, error != nil {
                QuietButton(title: T("Noch einmal")) { error = nil; Task { await load() } }
            }
        }
        .task { await load() }
        .sheet(isPresented: $reporting) {
            ComplaintReportSheet(lead: info?.team?.lead == true, people: [], sites: [info?.site ?? ""], site: info?.site ?? "", room: info?.room ?? "")
                .environmentObject(state).presentationDetents(Metrics.tall).schiftaSheet()
        }
    }

    @ViewBuilder private func page(_ info: SignInfo) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(info.site).font(.pt(17, .medium)).lineLimit(1)
            Text(info.room).font(.pt(44, .semibold)).tracking(-2).lineLimit(1).minimumScaleFactor(0.45)
            if let i = info.team?.index {
                Text(T("Priorität %@", RoomPriority.letter(i))).font(.pt(15, .semibold)).padding(.horizontal, 14).frame(height: 34).background(.white.opacity(0.2), in: Capsule()).padding(.top, 12)
            }
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, alignment: .leading).padding(22)
        .background { SignSky() }
        .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
        if let team = info.team {
            if let f = team.focus, !f.isEmpty { Text(f).font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
            if let reports = team.reports, !reports.isEmpty {
                VStack(spacing: 8) { ForEach(reports) { r in report(r) } }
            }
            if let d = team.done {
                HStack(spacing: 10) {
                    Image(systemName: "checkmark").font(.mark(17, .bold)).foregroundStyle(Palette.link)
                    Text(T("Fertig, %@ um %@", d.name?.components(separatedBy: " ").first ?? "", Fmt.time(iso: d.at))).font(Typo.strong).foregroundStyle(Palette.ink)
                }
                // Fertig heißt: wohin jetzt? Der wichtigste Raum, der heute noch offen ist.
                if let n = team.next {
                    HStack(spacing: 8) {
                        Text(T("Weiter mit")).foregroundStyle(Palette.soft)
                        Text(n.name).fontWeight(.semibold).foregroundStyle(Palette.ink).lineLimit(1)
                        Spacer(minLength: 8)
                        Text(T("Priorität %@", n.letter)).font(Typo.small).foregroundStyle(Palette.soft)
                    }.font(Typo.body)
                } else { Text(T("Alle Räume hier sind für heute fertig.")).font(Typo.body).foregroundStyle(Palette.soft) }
            }
            if !team.items.isEmpty {
                VStack(alignment: .leading, spacing: Metrics.headingGap) {
                    SectionTitle(text: T("Heute in diesem Raum"))
                    Card(padding: 8) { VStack(spacing: 0) { ForEach(team.items) { item in row(item) } } }
                }
            }
            note(team)
            Button { Haptics.tap(); reporting = true } label: {
                Text(T("Etwas ist nicht in Ordnung")).font(.pt(16, .semibold)).foregroundStyle(Palette.link).frame(minHeight: 44).contentShape(Rectangle())
            }.buttonStyle(PressStyle())
        } else {
            // Ein fremdes Schild: hier arbeitet jemand anderes, melden geht trotzdem, auf der Seite im Browser.
            Text(T("Dieser Raum gehört zu %@. Du bist dort nicht im Team.", info.company)).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            if let u = URL(string: "https://www.stundello.de/r/" + code) { Link(T("Etwas melden"), destination: u).font(.pt(16, .semibold)).tint(Palette.link) }
        }
    }

    /// Gemeldet von jemandem, der hier vorbeikam: wer davorsteht, macht es gleich weg. Die Person sieht es am Schild, die Leitung bekommt Bescheid.
    private func report(_ r: SignInfo.Report) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text((r.again ?? 0) > 0 ? T("%d Mal gemeldet", (r.again ?? 0) + 1) : T("Gerade gemeldet")).font(Typo.small).foregroundStyle(Palette.danger)
                Text(r.text).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true).textMenu(r.text)
            }
            Spacer(minLength: 0)
            Button { solve(r) } label: {
                Group { if busy == r.id { ProgressView() } else { Text(T("Behoben")) } }
                    .font(Typo.strong).foregroundStyle(Palette.ink).padding(.horizontal, 16).frame(minHeight: 42).background(Palette.lift, in: Capsule())
            }.buttonStyle(PressStyle()).disabled(!busy.isEmpty)
        }
        .padding(.leading, 18).padding(.trailing, 12).padding(.vertical, 13)
        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    /// Zettel für die Nächsten in diesem Raum. Kunden sehen ihn nie.
    @ViewBuilder private func note(_ team: SignInfo.Team) -> some View {
        if writing {
            HStack(alignment: .bottom, spacing: 8) {
                TextField(T("Zum Beispiel: Seife ist nachbestellt"), text: $noteText, axis: .vertical).lineLimit(2...8).font(Typo.body).focused($noteOn).padding(.vertical, 13)
                Button { keep(team) } label: { Text(T("Merken")).font(Typo.strong).foregroundStyle(Palette.calm).padding(.horizontal, 10).frame(minHeight: 44) }.buttonStyle(PressStyle()).disabled(!busy.isEmpty)
            }
            .padding(.leading, 18).padding(.trailing, 8).frame(minHeight: 54).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        } else {
            Button { Haptics.tap(); noteText = team.note?.text ?? ""; withAnimation(.schifta) { writing = true }; noteOn = true } label: {
                VStack(alignment: .leading, spacing: 2) {
                    if let n = team.note { Text(T("Zettel von %@", n.name)).font(Typo.small).foregroundStyle(Palette.soft) }
                    Text(team.note?.text ?? T("Zettel für die Nächsten")).font(Typo.strong).foregroundStyle(Palette.ink).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 18).padding(.vertical, 14)
                .background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            }.buttonStyle(PressStyle())
        }
    }

    private func solve(_ r: SignInfo.Report) {
        guard busy.isEmpty else { return }
        busy = r.id; error = nil
        Task {
            do { let _: Ok = try await state.api.request("POST", "api/signs/" + code, body: ["report": r.id]); Haptics.notify(.success); await load() }
            catch { self.error = state.handle(error) }
            busy = ""
        }
    }

    private func keep(_ team: SignInfo.Team) {
        guard busy.isEmpty else { return }
        busy = "note"; error = nil; noteOn = false
        Task {
            do {
                let _: Ok = try await state.api.request("POST", "api/rooms", body: ["site": team.site, "room": team.room, "action": "note", "text": noteText])
                Haptics.notify(.success); await load(); withAnimation(.schifta) { writing = false }
            } catch { self.error = state.handle(error) }
            busy = ""
        }
    }

    private var lost: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(T("Dieses Schild gilt nicht mehr")).sheetTitle()
            Text(T("Es wurde ausgetauscht oder abgeschaltet.")).font(Typo.body).foregroundStyle(Palette.soft)
        }
    }

    private func row(_ i: SignInfo.Item) -> some View {
        Button { toggle(i) } label: {
            HStack(alignment: .top, spacing: 14) {
                ZStack {
                    RoundedRectangle(cornerRadius: 8, style: .continuous).fill(i.done ? Palette.calm : .clear)
                    if i.done { Image(systemName: "checkmark").font(.mark(13, .bold)).foregroundStyle(.white) } else { RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(Palette.faint, lineWidth: 2) }
                }
                .frame(width: 25, height: 25)
                VStack(alignment: .leading, spacing: 2) {
                    Text(i.title).font(Typo.strong).foregroundStyle(i.done ? Palette.soft : Palette.ink)
                    if let h = i.hint, !h.isEmpty { Text(h).font(Typo.small).foregroundStyle(Palette.soft) }
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12).padding(.vertical, 13).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(!busy.isEmpty || i.locked == true)
        .accessibilityAddTraits(i.done ? .isSelected : [])
    }

    private func load() async {
        do {
            let r: SignInfo = try await state.api.get("api/signs/" + code)
            withAnimation(.schifta) { info = r; gone = false }
        } catch let e as APIError {
            if case .server(_, _, let status) = e, status == 404 { withAnimation(.schifta) { gone = true } } else { error = state.handle(e) }
        } catch { self.error = state.handle(error) }
    }

    private func toggle(_ i: SignInfo.Item) {
        guard busy.isEmpty else { return }
        busy = i.id; error = nil
        Task {
            do {
                let _: Ok = try await state.api.request("PATCH", "api/tasks", body: ["id": i.task, "action": "toggle", "areaId": i.area, "done": !i.done])
                Haptics.notify(.success); await load()
            } catch { self.error = state.handle(error) }
            busy = ""
        }
    }

    private func room(_ action: String, _ team: SignInfo.Team) {
        guard busy.isEmpty else { return }
        busy = "room"; error = nil
        Task {
            do {
                let _: Ok = try await state.api.request("POST", "api/rooms", body: ["site": team.site, "room": team.room, "action": action])
                Haptics.notify(.success); await load()
            } catch { self.error = state.handle(error) }
            busy = ""
        }
    }
}

// MARK: - Scannen in der App

struct SignScanner: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var allowed: Bool?
    @State private var wrong = false

    var body: some View { CameraGate(.code) { core } }

    /// Die Kamera selbst, erst nach der Nachfrage.
    private var core: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            if allowed == true, DataScannerViewController.isSupported {
                SignCamera { text in
                    guard let s = SignCode(text) else { if !wrong { Haptics.notify(.warning); withAnimation(.schifta) { wrong = true } }; return }
                    Haptics.notify(.success)
                    dismiss()
                    // Erst wenn die Kamera zu ist, geht das Fenster mit dem Raum auf.
                    Task { try? await Task.sleep(nanoseconds: 450_000_000); state.sign = s }
                }
                .ignoresSafeArea()
                RoundedRectangle(cornerRadius: 34, style: .continuous).strokeBorder(.white.opacity(0.95), lineWidth: 4).frame(width: 250, height: 250).accessibilityHidden(true)
            }
            VStack(spacing: 14) {
                HStack {
                    Spacer()
                    Button { dismiss() } label: { Image(systemName: "xmark").font(.mark(17, .semibold)).foregroundStyle(.white).frame(width: 46, height: 46).background(.white.opacity(0.18), in: Circle()) }
                        .accessibilityLabel(T("Schließen"))
                }
                Spacer()
                Text(line).font(.pt(17, .semibold)).foregroundStyle(.white).multilineTextAlignment(.center).padding(.horizontal, 22).padding(.vertical, 14)
                    .background(.black.opacity(0.55), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                if allowed == false, let u = URL(string: UIApplication.openSettingsURLString) {
                    Link(T("Einstellungen öffnen"), destination: u).font(.pt(17, .semibold)).foregroundStyle(.black).padding(.horizontal, 24).frame(height: 48).background(.white, in: Capsule())
                }
            }
            .padding(20)
        }
        .task { allowed = await AVCaptureDevice.requestAccess(for: .video) }
    }

    private var line: String {
        if allowed == false { return T("Erlaube die Kamera, um Schilder zu scannen.") }
        if allowed == true, !DataScannerViewController.isSupported { return T("Scann das Schild mit der Kamera-App. Von dort geht es hierher zurück.") }
        return wrong ? T("Das ist kein Raum-Schild von Stundello.") : T("Halte die Kamera auf das Schild an der Tür.")
    }
}

private struct SignCamera: UIViewControllerRepresentable {
    let found: (String) -> Void

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let c = DataScannerViewController(recognizedDataTypes: [.barcode(symbologies: [.qr])], qualityLevel: .balanced, recognizesMultipleItems: false, isHighFrameRateTrackingEnabled: false, isHighlightingEnabled: false)
        c.delegate = context.coordinator
        try? c.startScanning()
        return c
    }
    func updateUIViewController(_ c: DataScannerViewController, context: Context) { if !c.isScanning { try? c.startScanning() } }
    static func dismantleUIViewController(_ c: DataScannerViewController, coordinator: Coordinator) { c.stopScanning() }
    func makeCoordinator() -> Coordinator { Coordinator(found) }

    @MainActor final class Coordinator: NSObject, DataScannerViewControllerDelegate {
        let found: (String) -> Void
        private var done = false
        init(_ found: @escaping (String) -> Void) { self.found = found }
        func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
            for case .barcode(let b) in addedItems {
                guard !done, let text = b.payloadStringValue else { continue }
                if SignCode(text) != nil { done = true }
                found(text)
                return
            }
        }
    }
}

// MARK: - Schilder drucken (Leitung)

struct RoomSignsSheet: View {
    let site: String
    struct Room: Decodable, Identifiable { var id: String; var name: String; var code: String? }
    struct Response: Decodable { var on: Bool; var show: Bool; var rooms: [Room] }
    @EnvironmentObject private var state: AppState
    @State private var info: Response?
    @State private var busy = ""
    @State private var error: String?
    @State private var file: SharedFile?
    @State private var renew: Room?
    @State private var off = false

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 24) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(T("Raum-Schilder")).sheetTitle()
                    Text(T("Ein Schild an jeder Tür. Wer es mit der Handykamera scannt, sieht das Passende.")).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                SignPreview(room: info?.rooms.first?.name ?? T("Empfang"), site: site, code: info?.rooms.first { $0.code != nil }?.code ?? "BEISPIEL22")
                    .frame(maxWidth: .infinity).padding(.vertical, 26)
                    .background(Palette.calm.opacity(0.12), in: RoundedRectangle(cornerRadius: 30, style: .continuous))
                VStack(alignment: .leading, spacing: 16) {
                    who(T("Kunden"), T("melden etwas mit Foto, ohne App und ohne Anmeldung"))
                    who(T("Dein Team"), T("sieht die Aufgaben für genau diesen Raum und hakt ab"))
                    who(T("Du"), T("bekommst die Meldung mit Raum und Foto. Arbeitet gerade jemand dort, bekommt er sie sofort"))
                }
                if let info, info.on {
                    Toggle(isOn: Binding(get: { info.show }, set: { v in act("show", ["on": v]) })) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(T("Letzte Reinigung zeigen")).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(T("Nur der Tag, nie Name oder Uhrzeit. Dein Team muss den Raum dafür abhaken.")).font(Typo.small).foregroundStyle(Palette.soft)
                        }
                    }
                    .tint(Palette.calm).padding(18).cardGround(26)
                    if info.rooms.contains(where: { $0.code == nil }) { QuietButton(title: T("Fehlende Schilder ergänzen"), isLoading: busy == "on") { act("on") } }
                    Card(padding: 8) {
                        VStack(spacing: 0) {
                            ForEach(info.rooms.filter { $0.code != nil }) { r in
                                HStack(spacing: 12) {
                                    Text(r.name).font(Typo.rowStrong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                                    Spacer(minLength: 0)
                                    Button { Haptics.tap(); renew = r } label: { Text(T("Neues Schild")).font(.pt(15, .semibold)).foregroundStyle(Palette.link).frame(minHeight: 44).contentShape(Rectangle()) }
                                        .buttonStyle(PressStyle())
                                }
                                .padding(.horizontal, 12).frame(minHeight: 54)
                            }
                        }
                    }
                    Button { Haptics.tap(); off = true } label: { Text(T("Alle Schilder abschalten")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle()) }
                        .buttonStyle(PressStyle())
                }
                if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, alignment: .leading).padding(16).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous)) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 24)
        } foot: {
            if let info {
                if info.on {
                    BigButton(title: T("Schilder drucken"), busy: busy == "schild") { pdf("schild") }
                    QuietButton(title: T("Aufkleber drucken"), isLoading: busy == "aufkleber") { pdf("aufkleber") }
                } else {
                    BigButton(title: T("Schilder anlegen"), busy: busy == "on") { act("on") }
                }
            } else if error != nil {
                QuietButton(title: T("Noch einmal")) { error = nil; Task { await load() } }
            }
        }
        .task { await load() }
        .sheet(item: $file) { f in ShareSheet(items: [f.url]).presentationDetents([.medium, .large]) }
        .alert(T("Neues Schild für %@?", renew?.name ?? ""), isPresented: Binding(get: { renew != nil }, set: { if !$0 { renew = nil } })) {
            Button(T("Neues Schild")) { if let r = renew { act("new", ["room": r.id]) } }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Das alte Schild funktioniert dann sofort nicht mehr. Druck das neue danach aus.")) }
        .alert(T("Alle Schilder abschalten"), isPresented: $off) {
            Button(T("Abschalten"), role: .destructive) { act("off") }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Alle gedruckten Schilder dieses Objekts funktionieren dann nicht mehr. Das lässt sich nicht zurücknehmen.")) }
    }

    private func who(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
            Text(text).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
        }
    }

    private func load() async {
        do { let r: Response = try await state.api.get("api/signs", query: ["site": site]); withAnimation(.schifta) { info = r } } catch { self.error = state.handle(error) }
    }

    private func act(_ action: String, _ extra: [String: Any] = [:]) {
        guard busy.isEmpty else { return }
        busy = action; error = nil
        Task {
            do {
                var body = extra
                body["site"] = site
                body["action"] = action
                let r: Response = try await state.api.request("POST", "api/signs", body: body)
                Haptics.notify(.success)
                withAnimation(.schifta) { info = r }
            } catch { self.error = state.handle(error) }
            busy = ""
        }
    }

    private func pdf(_ size: String) {
        guard busy.isEmpty else { return }
        busy = size; error = nil
        Task {
            do { file = SharedFile(url: try await state.api.download("GET", "api/signs", query: ["site": site, "pdf": size], fallbackName: "raum-schilder.pdf")) } catch { self.error = state.handle(error) }
            busy = ""
        }
    }
}

// MARK: - Das Schild im Bild (gleicher Aufbau wie src/lib/signs-pdf.ts)

/// Himmel hinter dem Schild, mit weichem Licht und dem S groß im Anschnitt.
struct SignSky: View {
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .bottomTrailing) {
                LinearGradient(colors: [Color(hex: 0x4D9FF4), Color(hex: 0x3F91EC), Color(hex: 0x2F7DDF)], startPoint: .topLeading, endPoint: .bottomTrailing)
                RadialGradient(colors: [Color(hex: 0xA9DAFF).opacity(0.62), Color(hex: 0x7CC3FF).opacity(0)], center: .topTrailing, startRadius: 0, endRadius: max(g.size.width, g.size.height) * 0.85)
                Image("StundelloS").renderingMode(.template).resizable().scaledToFit().foregroundStyle(.white.opacity(0.1))
                    .frame(height: g.size.height * 1.15).offset(x: g.size.width * 0.16, y: g.size.height * 0.24)
            }
            .frame(width: g.size.width, height: g.size.height).clipped()
        }
        .accessibilityHidden(true)
    }
}

/// Ein Code mit weichen Punkten und dem S in der Mitte. Fehlerkorrektur H, damit das Zeichen in der Mitte nicht stört.
struct SignQR: View {
    let text: String
    private var bits: [[Bool]] {
        let f = CIFilter.qrCodeGenerator()
        f.message = Data(text.utf8)
        f.correctionLevel = "H"
        guard let out = f.outputImage, let cg = CIContext().createCGImage(out, from: out.extent) else { return [] }
        let w = cg.width, h = cg.height
        var px = [UInt8](repeating: 255, count: w * h)
        guard let c = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return [] }
        c.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
        // Rundherum liegt ein Feld Rand.
        guard w > 22, w == h else { return [] }
        return (1..<(h - 1)).map { y in (1..<(w - 1)).map { x in px[y * w + x] < 128 } }
    }

    var body: some View {
        let grid = bits, n = grid.count
        Canvas { ctx, size in
            guard n > 20 else { return }
            let k = size.width / CGFloat(n), mid = (n - 7) / 2
            func on(_ r: Int, _ c: Int) -> Bool {
                guard r >= 0, c >= 0, r < n, c < n else { return false }
                if (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7) { return false }
                if r >= mid, r < mid + 7, c >= mid, c < mid + 7 { return false }
                return grid[r][c]
            }
            var dots = Path()
            for r in 0..<n {
                for c in 0..<n where on(r, c) {
                    let x = CGFloat(c) * k, y = CGFloat(r) * k
                    dots.addEllipse(in: CGRect(x: x, y: y, width: k, height: k))
                    if on(r, c + 1) { dots.addRect(CGRect(x: x + k / 2, y: y, width: k, height: k)) }
                    if on(r + 1, c) { dots.addRect(CGRect(x: x, y: y + k / 2, width: k, height: k)) }
                }
            }
            let ink = GraphicsContext.Shading.color(Color(hex: 0x141414))
            ctx.fill(dots, with: ink)
            for (r, c) in [(0, 0), (0, n - 7), (n - 7, 0)] {
                let x = CGFloat(c) * k, y = CGFloat(r) * k
                ctx.stroke(Path(roundedRect: CGRect(x: x + k / 2, y: y + k / 2, width: 6 * k, height: 6 * k), cornerRadius: 0.8 * k), with: ink, lineWidth: k)
                ctx.fill(Path(roundedRect: CGRect(x: x + 2 * k, y: y + 2 * k, width: 3 * k, height: 3 * k), cornerRadius: k), with: ink)
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .overlay {
            GeometryReader { g in
                Image("StundelloS").renderingMode(.template).resizable().scaledToFit().foregroundStyle(Color(hex: 0x1F7AF0))
                    .frame(height: g.size.height * 0.145).position(x: g.size.width / 2, y: g.size.height / 2)
            }
        }
    }
}

struct SignPreview: View {
    let room: String
    let site: String
    let code: String
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Ausnahme nur auf dem Schild (Stefan, 30.12.2026): die Frage oben und der Raum unten stehen wirklich fett, nicht in der ruhigen App-Stärke.
            Text(verbatim: "Alles sauber?").font(Font(UIFont.systemFont(ofSize: 28, weight: .heavy))).tracking(-1.1).lineLimit(1).minimumScaleFactor(0.8)
            Text(verbatim: "Fehlt etwas oder passt etwas nicht?\nScann mich, dann kümmern wir uns.").font(.fixed(10, .medium)).padding(.top, 5)
            SignQR(text: "https://www.stundello.de/r/" + code).padding(17).background(.white, in: RoundedRectangle(cornerRadius: 18, style: .continuous)).padding(.top, 13)
            Spacer(minLength: 0)
            Text(room).font(Font(UIFont.systemFont(ofSize: 16, weight: .heavy))).tracking(-0.4).lineLimit(1).minimumScaleFactor(0.5)
            Text(site).font(.fixed(10, .medium)).lineLimit(1)
        }
        .foregroundStyle(.white)
        .padding(18).frame(width: 226, height: 330, alignment: .leading)
        .background { SignSky() }
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .shadow(color: Color(hex: 0x144A8C).opacity(0.28), radius: 18, y: 14)
        .rotationEffect(.degrees(-2.5))
        .accessibilityElement(children: .ignore).accessibilityLabel(T("Raum-Schilder"))
    }
}
