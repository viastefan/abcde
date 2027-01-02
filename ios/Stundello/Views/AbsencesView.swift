import SwiftUI
import PhotosUI
import QuickLook
import VisionKit

// MARK: - Modelle (`GET /api/absences`)

struct AbsenceEntry: Decodable, Identifiable, Hashable {
    var id: String
    var kind: String
    var from: String
    var to: String
    var note: String?
    var status: String?
    var userName: String?
    var userEmail: String?
    var attachment: AbsenceAttachment?
}

struct AbsenceAttachment: Decodable, Hashable {
    var url: String?
    var name: String?
    var mime: String?
    var isPDF: Bool { mime == "application/pdf" || (name ?? "").lowercased().hasSuffix(".pdf") }
}

/// Der Arztschein, fertig zum Hochladen. Er hängt nur an der Abwesenheit, die Leitung sieht ihn, kein Sprachmodell.
struct SickNote: Equatable {
    var dataUrl: String
    var name: String
}

/// Arztschein gleich mitscannen oder ein Foto wählen (Stefan, 30.12.2026, 04:14). Zwei ruhige Tasten, die blaue bleibt die des Blatts.
struct SickNoteKeys: View {
    var busy = false
    let take: (SickNote) -> Void
    let fail: (String) -> Void
    @State private var scanning = false
    @State private var camera = false
    @State private var photo: PhotosPickerItem?

    var body: some View {
        HStack(spacing: 10) {
            Button {
                Haptics.tap()
                if VNDocumentCameraViewController.isSupported { scanning = true } else { camera = true }
            } label: { key("doc.viewfinder", T("Scannen")) }
            PhotosPicker(selection: $photo, matching: .images) { key("photo.on.rectangle", T("Foto wählen")) }
        }
        .buttonStyle(PressStyle()).disabled(busy)
        .fullScreenCover(isPresented: $scanning) {
            DocumentScanner { file in
                guard let file else { fail(T("Das Foto konnte nicht gelesen werden.")); return }
                // Der Server nimmt höchstens 3,5 MB, unterwegs wird die Datei noch einmal um ein Drittel größer.
                guard file.data.count <= 3_200_000 else { fail(T("Der Scan ist zu groß. Scanne nur die Seiten vom Schein.")); return }
                take(SickNote(dataUrl: "data:application/pdf;base64," + file.data.base64EncodedString(), name: "Krankenschein.pdf"))
            }
            .ignoresSafeArea()
        }
        .fullScreenCover(isPresented: $camera) {
            CameraView { image, _ in
                guard let image else { return }
                if let url = PhotoEncoder.dataURL(from: image) { take(SickNote(dataUrl: url, name: "Krankenschein.jpg")) } else { fail(T("Das Foto konnte nicht gelesen werden.")) }
            }
            .ignoresSafeArea()
        }
        .onChange(of: photo) { _, item in
            guard let item else { return }
            Task {
                if let d = try? await item.loadTransferable(type: Data.self), let url = PhotoEncoder.dataURL(from: d) { take(SickNote(dataUrl: url, name: "Krankenschein.jpg")) }
                else { fail(T("Das Foto konnte nicht gelesen werden.")) }
                photo = nil
            }
        }
    }

    private func key(_ symbol: String, _ title: String) -> some View {
        HStack(spacing: 8) {
            Image(systemName: symbol).font(.mark(16, .bold))
            Text(title).font(Typo.strong).lineLimit(1).minimumScaleFactor(0.85)
        }
        .foregroundStyle(Palette.ink)
        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule()).contentShape(Capsule())
    }
}

/// Urlaubskonto eines Jahres, gerechnet auf dem Server (Web: lib/vacation.ts).
struct VacationBalance: Decodable, Hashable {
    var year: Int?
    var entitlement: Double?
    var full: Double?
    var carry: Double?
    var carryUntil: String?
    var approvedDays: Double?
    var taken: Double?
    var planned: Double?
    var pendingDays: Double?
    var remaining: Double?
    var lastYearLeft: Double?
    var legal: Double?
    var confirmed: Bool?
    var rules: [String]?
}

struct TeamBalance: Decodable, Identifiable, Hashable {
    var email: String
    var name: String
    var year: Int?
    var entitlement: Double?
    var full: Double?
    var carry: Double?
    var taken: Double?
    var planned: Double?
    var pendingDays: Double?
    var remaining: Double?
    var lastYearLeft: Double?
    /// Gesetzlicher Mindesturlaub und ob die Leitung die Tage schon festgelegt hat.
    var legal: Double?
    var confirmed: Bool?
    var id: String { email.lowercased() }
}

struct AbsencesResponse: Decodable {
    struct Me: Decodable { var email: String?; var role: String? }
    var absences: [AbsenceEntry]?
    var vacation: VacationBalance?
    var balances: LossyList<TeamBalance>?
    var me: Me?
    var sickNoteFromDay: Int?
}

/// Verkleinert ein Foto auf höchstens 1600 px und gibt eine JPEG-Data-URL zurück.
enum PhotoEncoder {
    static func dataURL(from data: Data, maxSide: CGFloat = 1600, quality: CGFloat = 0.82) -> String? {
        guard let image = UIImage(data: data) else { return nil }
        return dataURL(from: image, maxSide: maxSide, quality: quality)
    }

    static func dataURL(from image: UIImage, maxSide: CGFloat = 1600, quality: CGFloat = 0.82) -> String? {
        let longest = max(image.size.width, image.size.height)
        let scale = longest > maxSide ? maxSide / longest : 1
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let renderer = UIGraphicsImageRenderer(size: size, format: format)
        let scaled = renderer.image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        // Der Server nimmt höchstens rund 2 MB (lib/photos.ts). Ein Foto bei wenig Licht rauscht und wird als JPEG
        // groß: dann Stufe für Stufe stärker packen, statt dass das Bild stillschweigend abgelehnt wird (26.12.2026).
        var q = quality
        guard var jpeg = scaled.jpegData(compressionQuality: q) else { return nil }
        while jpeg.count > 1_400_000, q > 0.4 {
            q -= 0.1
            guard let smaller = scaled.jpegData(compressionQuality: q) else { break }
            jpeg = smaller
        }
        if jpeg.count > 1_900_000, maxSide > 900 { return dataURL(from: scaled, maxSide: maxSide * 0.7, quality: 0.7) }
        return "data:image/jpeg;base64," + jpeg.base64EncodedString()
    }
}

// MARK: - Seite

/// Abwesenheiten (Stefan, 15.12.2026): jeder Urlaubstag ein Punkt, drei große Tasten,
/// der Kalender im Fenster. Die Leitung entscheidet hier und sieht den Urlaub im Team.
struct AbsencesView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [AbsenceEntry] = []
    @State private var vacation: VacationBalance?
    @State private var team: [TeamBalance] = []
    @State private var myEmail = ""
    @State private var loaded = false
    @State private var newKind: AbsenceKindPick?
    @State private var rulesOpen = false
    @State private var busy = false
    @State private var person: TeamBalance?
    /// Ab dem wievielten Krankheitstag die Firma einen Krankenschein verlangt (0 = nie).
    @State private var sickFrom = 0

    /// Leitungssicht: nur dann steht hier etwas über andere. In der Mitarbeitersicht („Putzkonto") gehen mich Urlaube und Fehlzeiten der
    /// anderen nichts an, auch wenn das Konto Leitungsrechte hat (Stefan, 02.01.2027).
    private var lead: Bool { state.lens == .admin }
    private var mine: [AbsenceEntry] { items.filter { $0.userEmail == nil || $0.userEmail?.lowercased() == myEmail } }
    private var waiting: [AbsenceEntry] { lead ? items.filter { $0.status == "beantragt" } : [] }
    /// Wer aus dem Team fehlt oder bald fehlt: genehmigte Abwesenheiten anderer, die heute laufen oder noch kommen (nur Leitung).
    /// Vorher stand das nirgends auf der Seite (Stefan, 30.12.2026, 20:48).
    private var away: [AbsenceEntry] {
        guard lead else { return [] }
        let today = Fmt.dayKey(Date())
        return items.filter { $0.status == "genehmigt" && $0.to >= today && $0.userEmail != nil && $0.userEmail?.lowercased() != myEmail }.sorted { $0.from < $1.from }
    }
    /// Schon entschiedene Krankmeldungen aus dem Team mit Arztschein, nur für die Leitung. Offene stehen oben.
    private var teamNotes: [AbsenceEntry] {
        lead ? Array(items.filter { $0.attachment != nil && $0.status != "beantragt" && $0.userEmail != nil && $0.userEmail?.lowercased() != myEmail }.prefix(6)) : []
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                // Läuft heute etwas oder steht ein genehmigter Urlaub bevor, steht das zuerst da (Stefan, 02.01.2027: „live anzeigen").
                if loaded { AbsenceLiveCard(entries: mine, left: vacation?.remaining) }
                if let v = vacation { account(v) } else if !loaded { SkeletonCards(count: 1, height: 220) }
                // Dieselbe Art Statistik für Krank wie für den Urlaub darüber.
                if loaded { SickStatCard(entries: mine) }
                HStack(spacing: 10) {
                    ForEach(AbsenceKindPick.allCases) { k in
                        Button { Haptics.tap(); newKind = k } label: {
                            // Dieselbe Kachel wie im Schnellzugriff (Stefan, 26.12.2026, 12:16: „alles moderner im neuen Stil").
                            VStack(alignment: .leading, spacing: 0) {
                                Image(k.image).renderingMode(.template).resizable().scaledToFit().frame(width: 23, height: 23).foregroundStyle(k.tone)
                                Spacer(minLength: 8)
                                Text(k.title).font(.pt(17, .semibold)).tracking(-0.3).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                            }
                            .padding(.horizontal, 14).padding(.top, 15).padding(.bottom, 13)
                            .frame(maxWidth: .infinity, minHeight: 86, alignment: .leading)
                            .cardGround(22).environment(\.onCard, true)
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                if !waiting.isEmpty { waitingCard }
                if lead {
                    SectionTitle(text: T("Wer fehlt")).padding(.top, 10)
                    // Heute und die nächsten sieben Tage auf einen Blick, nur in der Leitungssicht.
                    if loaded { TeamAwayCard(items: items) { await load() } }
                    // Wer heute fehlt, steht schon in der Karte darüber: darunter nur, was noch kommt.
                    let later = away.filter { !$0.covers(Fmt.dayKey(Date())) }
                    if away.isEmpty {
                        Text(T("Zurzeit fehlt niemand und es ist nichts geplant.")).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                            .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(22)
                    } else if !later.isEmpty {
                        VStack(spacing: 10) {
                            ForEach(later) { item in
                                NavigationLink { AbsenceDetail(item: item) { await load() } } label: { row(item, who: item.userName) }.buttonStyle(PressStyle())
                            }
                        }
                    }
                }
                if lead { sickNoteCard }
                if !teamNotes.isEmpty {
                    SectionTitle(text: T("Krankenscheine")).padding(.top, 10)
                    VStack(spacing: 10) {
                        ForEach(teamNotes) { item in
                            NavigationLink { AbsenceDetail(item: item) { await load() } } label: { row(item, who: item.userName) }.buttonStyle(PressStyle())
                        }
                    }
                }
                // Ohne eigenen Eintrag steht das da, statt einer leeren Stelle (Stefan, 29.12.2026, 18:41).
                if loaded, mine.isEmpty {
                    SectionTitle(text: T("Deine Anträge")).padding(.top, 10)
                    Text(T("Keine Abwesenheit eingetragen.")).font(Typo.body).foregroundStyle(Palette.soft)
                        .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(22)
                }
                if !mine.isEmpty {
                    SectionTitle(text: T("Deine Anträge")).padding(.top, 10)
                    VStack(spacing: 10) {
                        ForEach(mine) { item in
                            NavigationLink { AbsenceDetail(item: item) { await load() } } label: { row(item) }.buttonStyle(PressStyle())
                        }
                    }
                }
                if lead, !team.isEmpty { teamCard }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .pageTitle(T("Abwesenheiten"))
        .refreshable { await load() }
        // Wechselt die Sicht, wird neu gefragt: was die Leitung sah, bleibt nicht stehen.
        .task(id: lead) { await load() }
        .sheet(item: $newKind) { k in
            NewAbsenceSheet(initialKind: k.rawValue, sickFrom: sickFrom) { await load() }
                .fittedSheet()
        }
        .sheet(item: $person) { p in
            VacationEditSheet(person: p) { await load() }
                .presentationDetents([.medium]).schiftaSheet()
        }
        .approveSheet($asking)
    }

    // MARK: Krankenschein (Leitung)

    /// Die Leitung legt fest, ab wann ein Krankenschein als Foto dabei sein muss.
    private var sickNoteCard: some View {
        // Zeichen, Titel und der Satz, was gerade gilt; darunter die drei Möglichkeiten gleich breit, direkt antippbar statt im
        // Menü versteckt (Stefan, 30.12.2026, 21:02: „Krankenschein-Container verbessern").
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 13) {
                Image(systemName: "cross.case.fill").font(.mark(17, .semibold)).foregroundStyle(Palette.pickedInk)
                    .frame(width: 42, height: 42).background(Palette.picked, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Krankenschein")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(sickFrom == 0 ? T("Beim Krankmelden ist kein Foto nötig.") : sickFrom == 1 ? T("Bei jeder Krankmeldung muss ein Foto des Scheins dabei sein.") : T("Ab dem %d. Krankheitstag muss ein Foto des Scheins dabei sein.", sickFrom))
                        .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).contentTransition(.opacity)
                }
            }
            HStack(spacing: 8) {
                ForEach([(0, T("Aus")), (1, T("Ab Tag 1")), (3, T("Ab Tag 3"))], id: \.0) { day, word in
                    let on = sickFrom == day
                    Button { Haptics.select(); withAnimation(.schifta) { setSickNote(day) } } label: {
                        Text(word).font(.pt(15, .semibold)).lineLimit(1).minimumScaleFactor(0.85).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 42).background(on ? AnyShapeStyle(Palette.picked) : AnyShapeStyle(Palette.ink.opacity(0.06)), in: Capsule())
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading).cardGround(24).environment(\.onCard, true)
    }
    private func setSickNote(_ day: Int) {
        let before = sickFrom
        sickFrom = day
        Task {
            do { _ = try await state.api.raw("PATCH", "api/absences", body: ["action": "sickNote", "fromDay": day]) }
            catch { sickFrom = before; state.notice = state.handle(error) }
        }
    }

    // MARK: Konto

    private func account(_ v: VacationBalance) -> some View {
        let all = Int((v.entitlement ?? 0) + (v.carry ?? 0)), taken = Int(v.taken ?? 0), approved = Int(v.approvedDays ?? 0), open = Int(v.pendingDays ?? 0)
        let year = String(v.year ?? Calendar.current.component(.year, from: Date()))
        return Card(padding: 20) {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(T("Urlaub %@", year)).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(Self.num(v.remaining ?? 0)).font(.fixed(48, .heavy)).tracking(-1.6).foregroundStyle(Palette.ink).contentTransition(.numericText())
                        Text(T("von %@ Tagen übrig", "\(all)")).font(.pt(17, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                    }
                }
                .accessibilityElement(children: .combine)
                // Jeder Tag ein schmaler Balken, eine Zeile fürs ganze Jahr: von links genommen, geplant, angefragt, frei.
                HStack(spacing: all > 34 ? 2 : 3.5) {
                    ForEach(0..<min(60, max(0, all)), id: \.self) { i in
                        Dot(index: i, fill: i < taken ? Palette.ink : i < approved ? Palette.calm : Palette.calm.opacity(i < approved + open ? 0.5 : 0.18))
                    }
                }
                .frame(height: 34)
                .accessibilityHidden(true)
                let legend = [(taken, Palette.ink, T("genommen")), (approved - taken, Palette.calm, T("geplant")), (open, Palette.calm.opacity(0.5), T("angefragt"))].filter { $0.0 > 0 }
                if !legend.isEmpty {
                    HStack(spacing: 16) {
                        ForEach(Array(legend.enumerated()), id: \.offset) { _, l in
                            HStack(spacing: 6) {
                                Circle().fill(l.1).frame(width: 11, height: 11)
                                Text("\(l.0) " + l.2).font(Typo.small).foregroundStyle(Palette.soft)
                            }
                        }
                    }
                }
                if let c = v.carry, c > 0, let d = Fmt.date(fromDayKey: v.carryUntil) {
                    Text(T("Davon %@ aus dem Vorjahr, gültig bis %@.", Self.num(c), Fmt.date(d))).font(.pt(15, .semibold)).foregroundStyle(Palette.live)
                }
                Button { withAnimation(.schifta) { rulesOpen.toggle() } } label: {
                    HStack(spacing: 8) {
                        // Woher die Zahl kommt, steht gleich da (Stefan, 26.12.2026, 11:55).
                        Text(v.confirmed == false ? T("Gesetzlicher Mindesturlaub") : T("Von der Leitung festgelegt")).font(.pt(15, .medium)).lineLimit(2).multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.down").font(.mark(12, .bold)).rotationEffect(.degrees(rulesOpen ? 180 : 0))
                    }
                    .foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle()).padding(.vertical, -8)
                }
                .buttonStyle(PressStyle())
                if rulesOpen {
                    VStack(alignment: .leading, spacing: 10) {
                        ForEach(v.rules ?? [], id: \.self) { Text($0).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                    }
                    .transition(.opacity.combined(with: .move(edge: .top)))
                }
            }
        }
    }

    private struct Dot: View {
        let index: Int
        let fill: Color
        @Environment(\.accessibilityReduceMotion) private var calm
        @State private var on = false
        var body: some View {
            Capsule().fill(fill).frame(maxWidth: 9)
                .frame(maxWidth: .infinity)
                .scaleEffect(y: on || calm ? 1 : 0.05, anchor: .bottom)
                .animation(.spring(response: 0.4, dampingFraction: 0.65).delay(Double(index) * 0.014), value: on)
                .onAppear { on = true }
        }
    }

    // MARK: Leitung

    @State private var asking: ApproveAsk?
    private var waitingCard: some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 16) {
                Text(T("Wartet auf dich")).sectionHead()
                ForEach(waiting) { a in
                    VStack(alignment: .leading, spacing: 12) {
                        HStack(spacing: 12) {
                            Avatar(name: a.userName ?? "", size: 48, email: a.userEmail)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(a.userEmail?.lowercased() == state.me?.email.lowercased() ? T("Ich") : a.userName ?? "").font(Typo.strong).foregroundStyle(Palette.ink)
                                Text(Self.kindLabel(a.kind) + ", " + Self.range(a)).font(Typo.small).foregroundStyle(Palette.soft)
                                if let n = a.note, !n.isEmpty { Text("„" + n + "“").font(Typo.small).foregroundStyle(Palette.soft) }
                            }
                        }
                        if a.attachment != nil {
                            NavigationLink { AbsenceDetail(item: a) { await load() } } label: {
                                Text(T("Krankenschein ansehen")).font(Typo.strong).foregroundStyle(Palette.link)
                                    .frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                            }
                            .buttonStyle(PressStyle())
                        }
                        HStack(spacing: 10) {
                            choice(T("Zustimmen"), main: a.id == waiting.first?.id) { asking = ask(a) }
                            choice(T("Ablehnen"), main: false) { decide(a, "abgelehnt") }
                        }
                    }
                }
            }
        }
    }

    private func choice(_ t: String, main: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(t).font(Typo.strong).foregroundStyle(main ? Palette.keyGlyph : Palette.ink)
                .frame(maxWidth: .infinity, minHeight: 48).background(main ? Palette.action : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(busy)
    }

    private var teamCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            SectionTitle(text: T("Urlaub im Team")).padding(.top, 10)
            Card(padding: 8) {
                VStack(spacing: 0) {
                    ForEach(team.sorted { $0.name < $1.name }) { p in
                        Button { person = p } label: {
                            let all = max(1, (p.entitlement ?? 0) + (p.carry ?? 0))
                            HStack(spacing: 14) {
                                Avatar(name: p.name, size: 46, email: p.email)
                                VStack(alignment: .leading, spacing: 7) {
                                    HStack(spacing: 6) {
                                        Text(state.shownName(p.name, p.email)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                        if p.confirmed == false { Text(T("bestätigen")).font(.pt(14, .semibold)).foregroundStyle(Palette.link).lineLimit(1).fixedSize() }
                                    }
                                    GeometryReader { g in
                                        HStack(spacing: 2) {
                                            Capsule().fill(Palette.calm).frame(width: g.size.width * CGFloat((p.taken ?? 0) / all))
                                            Capsule().fill(Palette.calm.opacity(0.5)).frame(width: g.size.width * CGFloat((p.planned ?? 0) / all))
                                            Spacer(minLength: 0)
                                        }
                                        .background(Palette.fill, in: Capsule()).clipShape(Capsule())
                                    }
                                    .frame(height: 8)
                                }
                                VStack(alignment: .trailing, spacing: 0) {
                                    Text(Self.num(p.remaining ?? 0)).font(Typo.title).foregroundStyle(Palette.ink)
                                    Text(T("übrig")).font(Typo.small).foregroundStyle(Palette.soft)
                                }
                            }
                            .padding(.horizontal, 12).padding(.vertical, 11).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
            }
        }
    }

    /// Vor dem Genehmigen: wer, was, wie lange, und was der Server danach tut (api/absences, „decide").
    private func ask(_ a: AbsenceEntry) -> ApproveAsk {
        let me = a.userEmail?.lowercased() == state.me?.email.lowercased(), sick = a.kind == "krank"
        let first = Fmt.date(fromDayKey: a.from), last = Fmt.date(fromDayKey: a.to)
        let count = first.flatMap { f in last.map { (Calendar.current.dateComponents([.day], from: f, to: $0).day ?? 0) + 1 } } ?? 0
        var rows: [(String, String)] = [(T("Art"), Self.kindLabel(a.kind)), (T("Zeitraum"), Self.range(a))]
        if count > 0 { rows.append((T("Dauer"), count == 1 ? T("1 Tag") : T("%d Tage", count))) }
        if let n = a.note, !n.isEmpty { rows.append((T("Notiz"), n)) }
        var effects = [T("Steht im Kalender des Teams.")]
        effects.append(sick ? T("Stundello sucht erst Ersatz.") : T("Einsätze in dieser Zeit fallen aus dem Plan."))
        if !me { effects.append(T("%@ bekommt eine Nachricht.", (a.userName ?? T("Die Person")).components(separatedBy: " ").first ?? "")) }
        return ApproveAsk(title: T("%@ genehmigen?", Self.kindLabel(a.kind)), name: me ? T("Ich") : a.userName, email: a.userEmail, line: nil, rows: rows, effects: effects) { decide(a, "genehmigt") }
    }

    private func decide(_ a: AbsenceEntry, _ d: String) {
        guard !busy else { return }
        busy = true
        Task {
            do {
                _ = try await state.api.raw("PATCH", "api/absences", body: ["action": "decide", "id": a.id, "decision": d])
                Haptics.notify(.success)
            } catch { state.notice = state.handle(error) }
            await load()
            busy = false
        }
    }

    // MARK: Teile

    static func num(_ v: Double) -> String { v == v.rounded() ? String(Int(v)) : String(format: "%.1f", v) }

    /// Bei einem selbst steht nie der eigene Name (Stefan, 16.12.2026).
    static func who(_ a: AbsenceEntry, me: String?) -> String {
        if let mail = a.userEmail, let me, mail.lowercased() == me.lowercased() {
            switch a.kind {
            case "krank": return T("Ich bin krank")
            case "urlaub": return T("Ich habe Urlaub")
            default: return T("Ich") + ", " + kindLabel(a.kind)
            }
        }
        return kindLabel(a.kind) + (a.userName.map { ", " + $0 } ?? "")
    }
    static func kindLabel(_ k: String) -> String {
        switch k {
        case "urlaub": return T("Urlaub")
        case "krank": return T("Krank")
        default: return T("Sonstiges")
        }
    }

    static func range(_ a: AbsenceEntry) -> String { range(a.from, a.to) }
    static func range(_ a: String, _ b: String) -> String {
        let f = { (k: String) in Fmt.date(fromDayKey: k).map { Fmt.dayMonth($0) } ?? k }
        return a == b ? f(a) : T("%@ bis %@", f(a), f(b))
    }

    static func statusLabel(_ s: String?) -> String {
        switch s {
        case "genehmigt": return T("Genehmigt")
        case "abgelehnt": return T("Abgelehnt")
        default: return T("Offen")
        }
    }

    /// Verlangt die Firma einen Schein und dauert die Krankmeldung so lange?
    private func needsNote(_ a: AbsenceEntry) -> Bool {
        guard sickFrom > 0, let f = Fmt.date(fromDayKey: a.from), let t = Fmt.date(fromDayKey: a.to) else { return false }
        let n = (Calendar.current.dateComponents([.day], from: f, to: t).day ?? 0) + 1
        return n >= sickFrom
    }

    private func row(_ a: AbsenceEntry, who: String? = nil) -> some View {
        Card(padding: 14) {
            HStack(spacing: 14) {
                Image((AbsenceKindPick(rawValue: a.kind) ?? .sonstiges).image).resizable().scaledToFit().frame(width: 38, height: 38)
                VStack(alignment: .leading, spacing: 2) {
                    Text(who ?? Self.kindLabel(a.kind)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(Self.range(a)).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                    // Unter dem Zeitraum statt daneben: daneben brach der Zeitraum um und „Genehmigt" zerfiel in zwei Zeilen (Bild 194, 02.01.2027).
                    if a.attachment == nil, a.kind == "krank", needsNote(a) { Text(T("Schein fehlt")).font(.pt(14, .semibold)).foregroundStyle(Palette.danger).lineLimit(1) }
                }
                .layoutPriority(1)
                Spacer(minLength: 8)
                if a.attachment != nil { Image(systemName: "paperclip").foregroundStyle(Palette.soft) }
                Text(Self.statusLabel(a.status))
                    .font(.pt(15, .bold)).lineLimit(1).fixedSize()
                    .foregroundStyle(a.status == "genehmigt" ? Palette.calm : a.status == "abgelehnt" ? Palette.danger : Palette.soft)
                    .padding(.horizontal, 12).padding(.vertical, 6)
                    .background((a.status == "genehmigt" ? Palette.good : a.status == "abgelehnt" ? Palette.danger : Palette.soft).opacity(0.14), in: Capsule())
            }
        }
        .accessibilityElement(children: .combine)
    }

    private func load() async {
        // In der Mitarbeitersicht fragt die App nur nach dem Eigenen (`mine=1`), mit eigenem Merkzettel: der Server schickt dann auch
        // einer Leitung nichts über andere. Zur Sicherheit wird hier noch einmal gefiltert.
        let asLead = state.lens == .admin
        do {
            let res: AbsencesResponse = try await state.api.get("api/absences", query: asLead ? [:] : ["mine": "1"], cacheKey: asLead ? "absences" : "absences-ich")
            let mail = (res.me?.email ?? state.me?.email ?? "").lowercased()
            let all = (res.absences ?? []).sorted { $0.from > $1.from }
            withAnimation(.schifta) {
                items = asLead ? all : all.filter { $0.userEmail == nil || $0.userEmail?.lowercased() == mail }
                vacation = res.vacation
                team = asLead ? res.balances?.items ?? [] : []
                myEmail = mail
                sickFrom = res.sickNoteFromDay ?? 0
            }
        } catch { let said = state.handle(error); if items.isEmpty { state.notice = said } }
        loaded = true
    }
}

enum AbsenceKindPick: String, CaseIterable, Identifiable {
    case urlaub, krank, sonstiges
    var id: String { rawValue }
    var title: String { AbsencesView.kindLabel(rawValue) }
    var tone: Color { self == .urlaub ? Spark.blue : self == .krank ? Spark.pink : Spark.amber }
    var image: String { self == .urlaub ? "i3d-kalender" : self == .krank ? "i3d-krank" : "i3d-sanduhr" }
}

// MARK: - Detail mit Foto der Krankmeldung

struct AbsenceDetail: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let item: AbsenceEntry
    let onChange: () async -> Void
    @State private var busy = false
    @State private var message: String?
    @State private var file: URL?

    /// Die Leitung sieht fremde Meldungen nur an: anhängen, zurückziehen und „wieder fit" macht die Person selbst.
    private var own: Bool { item.userEmail == nil || item.userEmail?.lowercased() == state.me?.email.lowercased() }

    private var sickNow: Bool {
        let k = Fmt.dayKey(Date())
        return item.kind == "krank" && item.status != "abgelehnt" && item.from < k && item.to >= k
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Card(padding: 22) {
                    HStack(alignment: .top, spacing: 16) {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(AbsencesView.range(item)).font(Typo.title).foregroundStyle(Palette.ink)
                            Text(AbsencesView.statusLabel(item.status)).font(Typo.strong).foregroundStyle(Palette.soft)
                            if let note = item.note, !note.isEmpty { Text(note).font(Typo.body).foregroundStyle(Palette.ink).textMenu(note).padding(.top, 4) }
                        }
                        Spacer(minLength: 0)
                        Image((AbsenceKindPick(rawValue: item.kind) ?? .sonstiges).image).resizable().scaledToFit().frame(width: 64, height: 64)
                    }
                }
                if item.kind == "krank" {
                    if let a = item.attachment, a.isPDF {
                        Button { show(a) } label: {
                            Text(T("Krankenschein ansehen")).font(Typo.strong).foregroundStyle(Palette.ink)
                                .frame(maxWidth: .infinity, minHeight: 48).background(Palette.surface, in: Capsule())
                        }
                        .buttonStyle(PressStyle()).disabled(busy)
                    } else if let urlString = item.attachment?.url, let url = URL(string: urlString, relativeTo: AppConfig.baseURL)?.absoluteURL {
                        AsyncImage(url: url) { phase in
                            if let image = phase.image {
                                image.resizable().scaledToFit().clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                            } else {
                                ProgressView().frame(maxWidth: .infinity, minHeight: 120)
                            }
                        }
                    }
                    if own {
                        Text(item.attachment == nil ? T("Krankenschein anhängen") : T("Krankenschein ersetzen")).sectionHead()
                        SickNoteKeys(busy: busy, take: { note in Task { await upload(note) } }, fail: { message = $0 })
                    }
                    if own, sickNow { PrimaryButton(title: T("Ich bin wieder fit"), isLoading: busy) { back() } }
                }
                if own, item.status == "beantragt" {
                    Button { withdraw() } label: { Text(T("Zurückziehen")).font(Typo.strong).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, minHeight: 50) }
                        .buttonStyle(PressStyle()).disabled(busy)
                }
                if let message { Text(message).font(.pt(15, .semibold)).foregroundStyle(Palette.soft) }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
        }
        .pageBackground()
        .pageTitle(AbsencesView.kindLabel(item.kind))
        .quickLookPreview($file)
    }

    /// PDF laden (mit der Anmeldung) und auf dem Gerät zeigen.
    private func show(_ a: AbsenceAttachment) {
        guard !busy, let url = a.url else { return }
        busy = true; message = nil
        Task {
            defer { busy = false }
            let path = String((url.removingPercentEncoding ?? url).drop { $0 == "/" })
            if url.hasPrefix("http"), let remote = URL(string: url) {
                do {
                    let (data, _) = try await URLSession.shared.data(from: remote)
                    let target = FileManager.default.temporaryDirectory.appendingPathComponent("Krankenschein.pdf")
                    try data.write(to: target, options: .atomic)
                    file = target
                } catch { message = state.handle(error) }
            } else {
                do { file = try await state.api.download("GET", path, fallbackName: "Krankenschein.pdf") }
                catch { message = state.handle(error) }
            }
        }
    }

    private func patch(_ body: [String: Any]) {
        guard !busy else { return }
        busy = true
        Task {
            do {
                _ = try await state.api.raw("PATCH", "api/absences", body: body.merging(["id": item.id]) { a, _ in a })
                Haptics.notify(.success)
                await onChange()
                await state.refreshSchedule()
                dismiss()
            } catch { message = state.handle(error) }
            busy = false
        }
    }
    private func withdraw() { patch(["action": "cancel"]) }
    private func back() { patch(["action": "back", "lastDay": Fmt.dayKey(Calendar.current.date(byAdding: .day, value: -1, to: Date()) ?? Date())]) }

    private func upload(_ note: SickNote) async {
        busy = true
        message = nil
        defer { busy = false }
        do {
            _ = try await state.api.raw("POST", "api/absences/attach", body: ["id": item.id, "dataUrl": note.dataUrl, "name": note.name], timeout: 60)
            message = T("Gespeichert.")
            await onChange()
        } catch {
            message = state.handle(error)
        }
    }
}

// MARK: - Neuer Antrag

struct NewAbsenceSheet: View {
    private struct Preview: Decodable, Equatable { var days: Int; var holidays: [String]?; var left: Int?; var shifts: Int?; var othersOff: Int?; var overlap: Bool? }
    private struct Envelope: Decodable { var preview: Preview? }

    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let onDone: () async -> Void
    @State private var kind: AbsenceKindPick
    @State private var from: Date?
    @State private var to: Date?
    @State private var note = ""
    @State private var hearing = false
    @State private var busy = false
    @State private var error: String?
    @State private var info: Preview?
    var sickFrom = 0
    @State private var sickNote: SickNote?
    /// Meldung steht schon, nur der Schein kam nicht an: beim zweiten Versuch nicht noch einmal melden.
    @State private var sentID: String?

    /// Verlangt die Firma für diese Krankmeldung einen Schein?
    private var needsNote: Bool {
        guard kind == .krank, sickFrom > 0, let from else { return false }
        let n = (Calendar.current.dateComponents([.day], from: from, to: to ?? from).day ?? 0) + 1
        return n >= sickFrom
    }

    /// `day`: aus dem Kalender heraus steht der angetippte Tag schon drin (Stefan, 29.12.2026, 22:18).
    init(initialKind: String = "urlaub", sickFrom: Int = 0, day: Date? = nil, onDone: @escaping () async -> Void) {
        self.onDone = onDone
        self.sickFrom = sickFrom
        _kind = State(initialValue: AbsenceKindPick(rawValue: initialKind) ?? .urlaub)
        // Krank heißt fast immer: ab heute.
        let first = day.map { Calendar.current.startOfDay(for: $0) } ?? (initialKind == "krank" ? Calendar.current.startOfDay(for: Date()) : nil)
        _from = State(initialValue: first)
        _to = State(initialValue: first)
    }

    private var question: String { kind == .urlaub ? T("Wann hast du frei?") : kind == .krank ? T("Bis wann bist du krank?") : T("Wann bist du weg?") }
    private var follow: String { kind == .krank ? T("Gute Besserung.") + " " + T("Erzähl es einfach, ich fülle alles aus.") : T("Erzähl es einfach, ich fülle alles aus.") }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 18) {
                NelloFill(topic: "abwesenheit", ask: question, sub: follow, hint: T("Urlaub vom 12. bis 16. Januar"), live: $hearing) { f in
                    if let k = f.words("kind").flatMap({ AbsenceKindPick(rawValue: $0) }) { kind = k }
                    if let d = f.words("from").flatMap({ Fmt.date(fromDayKey: $0) }) { from = d; if to == nil || (to ?? d) < d { to = d } }
                    if let d = f.words("to").flatMap({ Fmt.date(fromDayKey: $0) }) { to = d }
                    if let n = f.words("note") { note = n }
                }
                HStack(spacing: 8) {
                    ForEach(AbsenceKindPick.allCases) { k in
                        Button { Haptics.select(); withAnimation(.schifta) { kind = k } } label: {
                            // Zeichen als Schablone: im gewählten, dunklen Feld war es sonst dunkel auf dunkel und unsichtbar.
                            HStack(spacing: 6) {
                                Image(k.image).renderingMode(.template).resizable().scaledToFit().frame(width: 20, height: 20)
                                Text(k.title).font(.pt(15, .bold)).lineLimit(1).minimumScaleFactor(0.92)
                            }
                            .foregroundStyle(kind == k ? Palette.pickedInk : Palette.ink)
                            .padding(.horizontal, 8)
                            .frame(maxWidth: .infinity, minHeight: 50)
                            .background(kind == k ? Palette.picked : Palette.surface, in: Capsule())
                        }
                        .buttonStyle(PressStyle()).accessibilityAddTraits(kind == k ? .isSelected : [])
                    }
                }
                Card(padding: 16) { RangeCalendar(from: $from, to: $to) }
                if let from {
                    Card(padding: 20) {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(AbsencesView.range(Fmt.dayKey(from), Fmt.dayKey(to ?? from))).font(Typo.title).foregroundStyle(Palette.ink)
                            if let info { Text(line(info)).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).transition(.opacity) }
                        }
                    }
                }
                if kind == .krank { sickNoteCard }
                TextField(T("Notiz (optional)"), text: $note, axis: .vertical).lineLimit(1...8).fieldStyle()
                if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 30).padding(.bottom, 8)
        } foot: {
            PrimaryButton(title: kind == .urlaub ? T("Urlaub anfragen") : kind == .krank ? T("Krank melden") : T("Senden"), isLoading: busy, isEnabled: !(from == nil || (needsNote && sickNote == nil))) { send() }
            if kind == .krank {
                Text(needsNote ? T("Deine Leitung verlangt den Krankenschein. Er geht gleich an sie.") : T("Den Schein sieht nur deine Leitung."))
                    .font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .sheetGround()
        .task(id: "\(kind.rawValue)\(from.map { Fmt.dayKey($0) } ?? "")\(to.map { Fmt.dayKey($0) } ?? "")") { await look() }
    }

    private var sickNoteCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                if sickNote != nil { Image(systemName: "checkmark").font(.mark(16, .bold)).foregroundStyle(Palette.live) }
                Text(sickNote == nil ? T("Krankenschein") : T("Schein ist dabei")).font(Typo.strong).foregroundStyle(Palette.ink)
                Spacer(minLength: 0)
            }
            SickNoteKeys(busy: busy, take: { note in withAnimation(.schifta) { sickNote = note; error = nil } }, fail: { error = $0 })
        }
        .padding(16).cardGround(26)
    }

    private func days(_ n: Int) -> String { n == 1 ? T("1 Tag") : T("%d Tage", n) }

    private func line(_ p: Preview) -> String {
        var out: [String] = []
        if p.overlap == true { out.append(T("In der Zeit ist schon etwas eingetragen.")) }
        out.append(kind == .urlaub ? T("Kostet %@ Urlaub.", days(p.days)) : days(p.days) + ".")
        if kind == .urlaub, let h = p.holidays, !h.isEmpty { out.append(T("%@ zählt nicht.", h.joined(separator: ", "))) }
        if let l = p.left { out.append(l < 0 ? T("Das sind %@ mehr, als noch übrig sind.", days(-l)) : T("Danach bleiben %@.", days(l))) }
        if let s = p.shifts, s > 0 { out.append(s == 1 ? T("1 Einsatz fällt in die Zeit.") : T("%d Einsätze fallen in die Zeit.", s)) }
        // Nur in der Leitungssicht: in einem kleinen Team verrät schon die Zahl, wer Urlaub hat.
        if kind == .urlaub, state.lens == .admin, let o = p.othersOff, o > 0 { out.append(o == 1 ? T("1 Person aus dem Team ist auch weg.") : T("%d aus dem Team sind auch weg.", o)) }
        return out.joined(separator: " ")
    }

    private func look() async {
        guard let from else { info = nil; return }
        let q = ["kind": kind.rawValue, "from": Fmt.dayKey(from), "to": Fmt.dayKey(to ?? from)]
        if let e: Envelope = try? await state.api.get("api/absences", query: q), !Task.isCancelled { withAnimation(.schifta) { info = e.preview } }
    }

    private func send() {
        guard !busy, let from else { return }
        busy = true
        error = nil
        let n = note.trimmingCharacters(in: .whitespacesAndNewlines)
        let body: [String: Any] = ["kind": kind.rawValue, "from": Fmt.dayKey(from), "to": Fmt.dayKey(to ?? from), "note": n]
        Task {
            do {
                if sentID == nil {
                    let (data, _) = try await state.api.raw("POST", "api/absences", body: body)
                    sentID = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["absence"].flatMap({ $0 as? [String: Any] })?["id"] as? String
                    await onDone()
                }
                // Der Arztschein hängt gleich an der neuen Meldung.
                if kind == .krank, let note = sickNote, let id = sentID {
                    _ = try await state.api.raw("POST", "api/absences/attach", body: ["id": id, "dataUrl": note.dataUrl, "name": note.name], timeout: 60)
                }
                Haptics.notify(.success)
                await onDone()
                dismiss()
            } catch {
                Haptics.notify(.error)
                let why = state.handle(error)
                self.error = sentID == nil || why.isEmpty ? why : T("Die Meldung ist angekommen, nur der Schein nicht.") + " " + why
            }
            busy = false
        }
    }
}

/// Zeitraum antippen: erster Tag, letzter Tag. Feiertage tragen einen Punkt. Wie im Web.
struct RangeCalendar: View {
    @EnvironmentObject private var state: AppState
    @Binding var from: Date?
    @Binding var to: Date?
    @State private var month = Calendar.current.date(from: Calendar.current.dateComponents([.year, .month], from: Date())) ?? Date()
    @State private var holidays: [String: String] = [:]
    private let cal: Calendar = { var c = Calendar(identifier: .gregorian); c.firstWeekday = 2; return c }()

    private var cells: [Date?] {
        let lead = (cal.component(.weekday, from: month) + 5) % 7
        let n = cal.range(of: .day, in: .month, for: month)?.count ?? 30
        return Array(repeating: nil, count: lead) + (0..<n).map { cal.date(byAdding: .day, value: $0, to: month) }
    }

    var body: some View {
        VStack(spacing: 12) {
            HStack(spacing: 8) {
                Text(Fmt.month(month)).font(Typo.section).foregroundStyle(Palette.ink).contentTransition(.opacity)
                Spacer()
                step("chevron.backward", T("Monat davor"), -1)
                step("chevron.forward", T("Monat danach"), 1)
            }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 7), spacing: 4) {
                ForEach(0..<7, id: \.self) { i in
                    Text(T(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"][i])).font(Typo.small).foregroundStyle(Palette.soft).accessibilityHidden(true)
                }
                ForEach(Array(cells.enumerated()), id: \.offset) { i, d in
                    if let d { day(d, weekend: i % 7 > 4) } else { Color.clear.frame(height: 44) }
                }
            }
            .id(month).transition(.opacity)
            .swipeStep { n in withAnimation(.schifta) { month = cal.date(byAdding: .month, value: n, to: month) ?? month } }
        }
        .task(id: cal.component(.year, from: month)) {
            struct R: Decodable { var holidays: [String: String]? }
            let y = String(cal.component(.year, from: month))
            if let r: R = try? await state.api.get("api/region", query: ["year": y], cacheKey: "holidays-\(y)") { holidays.merge(r.holidays ?? [:]) { _, n in n } }
        }
    }

    private func step(_ symbol: String, _ label: String, _ n: Int) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { month = cal.date(byAdding: .month, value: n, to: month) ?? month } } label: {
            Image(systemName: symbol).font(.mark(15, .heavy)).foregroundStyle(Palette.ink).frame(width: 44, height: 44).background(Palette.fill, in: Circle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }

    private func day(_ d: Date, weekend: Bool) -> some View {
        let end = to ?? from
        let isA = from.map { cal.isDate($0, inSameDayAs: d) } ?? false
        let isB = end.map { cal.isDate($0, inSameDayAs: d) } ?? false
        let inside = from.map { d >= $0 && d <= (end ?? $0) } ?? false
        let holiday = holidays[Fmt.dayKey(d)]
        return Button { tap(d) } label: {
            Text("\(cal.component(.day, from: d))").font(.pt(17, .semibold))
                .foregroundStyle(isA || isB ? Palette.startGlyph : weekend ? Palette.soft : Palette.ink)
                .frame(width: 42, height: 42)
                .background { if isA || isB { Circle().fill(Palette.calm) } else if cal.isDateInToday(d) { Circle().strokeBorder(Palette.ink.opacity(0.25), lineWidth: 2) } }
                .overlay(alignment: .bottom) { if holiday != nil { Circle().fill(Palette.live).frame(width: 5, height: 5).padding(.bottom, 4) } }
                .frame(maxWidth: .infinity, minHeight: 44)
                .background {
                    if inside && !(isA && isB) {
                        GeometryReader { g in
                            Rectangle().fill(Palette.ink.opacity(0.08)).frame(width: isA || isB ? g.size.width / 2 : g.size.width, height: 42)
                                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: isA ? .trailing : .leading)
                        }
                    }
                }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Fmt.dayLong(d) + (holiday.map { ", " + $0 } ?? "")).accessibilityAddTraits(inside ? .isSelected : [])
    }

    private func tap(_ d: Date) {
        Haptics.select()
        withAnimation(.snappy(duration: 0.25)) {
            if let f = from, to == nil || cal.isDate(to ?? f, inSameDayAs: f), d >= f { to = d } else { from = d; to = d }
        }
    }
}

/// Leitung: Urlaubstage einer Person und der Rest vom Vorjahr.
private struct VacationEditSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let person: TeamBalance
    let onDone: () async -> Void
    @State private var days: Int
    @State private var busy = false

    init(person: TeamBalance, onDone: @escaping () async -> Void) {
        self.person = person
        self.onDone = onDone
        _days = State(initialValue: Int(person.full ?? person.legal ?? 20))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            HStack(spacing: 14) {
                Avatar(name: person.name, size: 56, email: person.email)
                VStack(alignment: .leading, spacing: 2) {
                    Text(person.name).font(Typo.title).foregroundStyle(Palette.ink)
                    Text(T("%@ von %@ Tagen übrig", AbsencesView.num(person.remaining ?? 0), AbsencesView.num((person.entitlement ?? 0) + (person.carry ?? 0)))).font(Typo.body).foregroundStyle(Palette.soft)
                }
            }
            Card(padding: 18) {
                Stepper(value: $days, in: 0...60) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("\(days)").font(.pt(34, .heavy)).foregroundStyle(Palette.ink).contentTransition(.numericText())
                        Text(T("Tage im Jahr")).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                }
            }
            if let legal = person.legal {
                HStack(spacing: 10) {
                    Text(Double(days) < legal ? T("Unter dem gesetzlichen Mindesturlaub von %@ Tagen.", AbsencesView.num(legal)) : T("Gesetzlich sind mindestens %@ Tage.", AbsencesView.num(legal)))
                        .font(Typo.small).foregroundStyle(Double(days) < legal ? Palette.danger : Palette.soft).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                    if Double(days) != legal {
                        Button { Haptics.select(); withAnimation(.schifta) { days = Int(legal) } } label: {
                            Text(T("Übernehmen")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 14).frame(height: 38).background(Palette.smallKey, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
            }
            if let left = person.lastYearLeft, left > 0 {
                QuietButton(title: T("%@ Tage vom Vorjahr übernehmen", AbsencesView.num(left))) { save(["carry": true, "days": left]) }
            }
            PrimaryButton(title: person.confirmed == false && days == Int(person.full ?? 0) ? T("%@ Tage bestätigen", "\(days)") : T("Speichern"), isLoading: busy) { save(["days": days]) }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 24).padding(.top, 34)
    }

    private func save(_ body: [String: Any]) {
        guard !busy else { return }
        busy = true
        Task {
            do {
                _ = try await state.api.raw("PATCH", "api/absences", body: body.merging(["action": "vacationDays", "email": person.email]) { a, _ in a })
                Haptics.notify(.success)
                await onDone()
                state.notice = body["carry"] != nil ? T("Für %@ übernommen.", person.name.components(separatedBy: " ").first ?? person.name)
                    : T("%@ Urlaubstage für %@ gespeichert.", "\(days)", person.name.components(separatedBy: " ").first ?? person.name)
                dismiss()
            } catch { state.notice = state.handle(error) }
            busy = false
        }
    }
}
