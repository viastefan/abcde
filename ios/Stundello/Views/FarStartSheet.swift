import CoreLocation
import SwiftUI
import UserNotifications

/// „Du bist nicht am Objekt. Was ist los?" (Stefan, 29.12.2026). Der Server startet die Schicht nur am Objekt
/// (lib/startgate). Dieses Blatt fragt mit fertigen Antworten nach und zeigt je Antwort genau einen Weg: warten,
/// Punkt richtigstellen, Leitung fragen oder ein anderes Objekt wählen. Gestartet wird immer mit einem Tipp.
/// Web: FarStart.tsx.
struct FarStartSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let info: FarStart

    private enum Why: String, CaseIterable, Identifiable {
        case unterwegs, punkt, woanders, objekt
        var id: String { rawValue }
        var label: String {
            switch self {
            case .unterwegs: return T("Ich bin noch unterwegs")
            case .punkt: return T("Ich bin da, der Punkt stimmt nicht")
            case .woanders: return T("Ich arbeite heute woanders")
            case .objekt: return T("Falsches Objekt gewählt")
            }
        }
    }
    private enum Stage { case ask, work, asked, free, no, pinned }

    @State private var why: Why?
    @State private var note = ""
    @State private var stage: Stage = .ask
    @State private var fail: String?
    @State private var by = ""
    @State private var height: CGFloat = 420

    private struct Mine: Decodable { var id: String?; var site: String?; var status: String?; var why: String?; var byName: String?; var usedAt: String? }
    private struct Look: Decodable { var mine: Mine? }
    private struct Ok: Decodable { var ok: Bool? }

    static func far(_ m: Double) -> String {
        if m < 950 { return "\(max(10, Int((m / 10).rounded()) * 10)) m" }
        return String(format: m < 9950 ? "%.1f km" : "%.0f km", locale: Locale(identifier: L10n.shared.localeIdentifier), m / 1000)
    }

    private var settled: Bool { stage == .asked || stage == .free || stage == .no || stage == .pinned }
    private var working: Bool { stage == .work || state.busyShift }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                switch info.reason {
                case "need-location": needLocation
                case "not-today": notToday
                case "not-planned": notPlanned
                default: tooFar
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 20)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
            .animation(.schifta, value: why)
            .animation(.schifta, value: stage)
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround().presentationDetents([.height(height + Metrics.gripSpace)]).schiftaSheet()
        .task { if info.reason == "not-planned" || (info.reason == "too-far" && !info.lead) { await look() } }
        .task(id: stage) {
            // Solange die Bitte offen ist, alle 8 Sekunden nachsehen.
            guard stage == .asked else { return }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(8))
                if Task.isCancelled { break }
                await look()
            }
        }
    }

    // MARK: Zu weit weg

    /// Das Objekt aus der Liste, für Karte und Weg.
    private var target: JobSite? { state.sites.first { $0.name.lowercased() == info.place.lowercased() } }
    private func route() {
        guard let site = target else { return }
        var comps = URLComponents(string: "https://maps.apple.com/")
        if let lat = site.lat, let lng = site.lng, lat != 0 || lng != 0 {
            comps?.queryItems = [URLQueryItem(name: "daddr", value: "\(lat),\(lng)"), URLQueryItem(name: "dirflg", value: "d")]
        } else if let line = site.addressLine {
            comps?.queryItems = [URLQueryItem(name: "daddr", value: line), URLQueryItem(name: "dirflg", value: "d")]
        }
        if let url = comps?.url { UIApplication.shared.open(url) }
    }

    @ViewBuilder private var tooFar: some View {
        way
        // Wo das Objekt liegt und wie man hinkommt, gleich hier (Stefan, 31.12.2026, 01:02: „fett ausbauen"). Solange noch
        // keine Antwort gewählt ist: danach gehört der Platz der gewählten Antwort.
        if why == nil, !settled, let site = target, (site.lat ?? 0) != 0 || site.addressLine != nil {
            ShiftMapPreview(site: site, showsDistance: false, onRoute: { route() }).transition(.opacity)
        }
        VStack(alignment: .leading, spacing: 4) {
            Text(stage == .free || stage == .pinned ? T("Du kannst starten.") : stage == .asked ? T("Deine Leitung schaut drauf.")
                 : (info.limitM ?? 1000) < 1000 ? T("Die Schicht startet nur direkt am Objekt.") : T("Die Schicht startet erst am Objekt.")).sheetTitle()
            if why == nil { Text(T("Was ist los?")).font(Typo.body).foregroundStyle(Palette.soft) }
        }
        if !settled {
            VStack(spacing: 8) {
                ForEach(Why.allCases.filter { why == nil || $0 == why }) { a in answer(a) }
            }
        }
        if why == .woanders, !settled {
            TextField(T("Kurz, wo du bist (freiwillig)"), text: $note, axis: .vertical).lineLimit(1...8).fieldStyle()
        }
        if let line = hint {
            Text(line).font(Typo.body).foregroundStyle(stage == .free || stage == .pinned ? Spark.blue : Palette.soft)
                .fixedSize(horizontal: false, vertical: true).transition(.opacity)
        }
        if let fail {
            Text(fail).font(.pt(15, .medium)).foregroundStyle(Palette.danger).padding(.horizontal, 16).padding(.vertical, 13)
                .frame(maxWidth: .infinity, alignment: .leading).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        keys
    }

    /// Der Weg: du, die Strecke, das Objekt.
    private var way: some View {
        HStack(spacing: 10) {
            HStack(spacing: 8) { Circle().fill(Palette.ink).frame(width: 12, height: 12); Text(T("Ich")).font(.pt(15, .semibold)) }
            ZStack {
                Line().stroke(Palette.ink.opacity(0.3), style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [5, 5])).frame(height: 2)
                Text(Self.far(info.distanceM ?? 0)).font(.pt(14, .semibold)).monospacedDigit().foregroundStyle(Palette.page)
                    .padding(.horizontal, 10).padding(.vertical, 3).background(Palette.ink, in: Capsule())
            }
            .frame(maxWidth: .infinity)
            HStack(spacing: 8) {
                RoundedRectangle(cornerRadius: 4, style: .continuous).fill(Spark.blue).frame(width: 12, height: 12)
                Text(info.place).font(.pt(15, .semibold)).lineLimit(1)
            }
        }
        .foregroundStyle(Palette.ink)
        .padding(.horizontal, 16).frame(minHeight: 52)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .accessibilityElement(children: .ignore).accessibilityLabel(T("Du bist %@ von %@ entfernt.", Self.far(info.distanceM ?? 0), info.place))
    }
    private struct Line: Shape {
        func path(in r: CGRect) -> Path { var p = Path(); p.move(to: CGPoint(x: 0, y: r.midY)); p.addLine(to: CGPoint(x: r.maxX, y: r.midY)); return p }
    }

    private func answer(_ a: Why) -> some View {
        let on = why == a
        return Button {
            Haptics.select()
            fail = nil
            why = on ? nil : a
        } label: {
            HStack(spacing: 12) {
                Circle().strokeBorder(on ? Spark.blue : Palette.ink.opacity(0.26), lineWidth: on ? 7 : 2).frame(width: 22, height: 22)
                Text(a.label).font(.pt(17, on ? .semibold : .medium)).foregroundStyle(on ? Spark.blue : Palette.ink).multilineTextAlignment(.leading)
                Spacer(minLength: 6)
                if on { Text(T("Ändern")).font(.pt(15, .semibold)).foregroundStyle(Spark.blue.opacity(0.85)) }
            }
            .padding(.horizontal, 16).frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
            .background(on ? Spark.blue.opacity(0.14) : Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .contentShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        }
        .buttonStyle(PressStyle()).disabled(working)
        .accessibilityAddTraits(on ? .isSelected : [])
        .transition(.opacity)
    }

    private var hint: String? {
        let lead = by.isEmpty ? T("Deine Leitung") : by
        switch stage {
        case .asked: return T("Sobald sie antwortet, steht es hier und du bekommst eine Mitteilung.")
        case .free: return T("%@ hat den Start freigegeben.", lead)
        case .no: return T("%@ möchte, dass du erst am Objekt startest.", lead)
        case .pinned: return T("Der Punkt von %@ liegt jetzt hier.", info.place)
        default: break
        }
        switch why {
        case .unterwegs: return T("Alles klar. Am Objekt bekommst du eine Mitteilung und startest mit einem Tipp.")
        case .objekt: return T("Dann wähle das Objekt, an dem du gerade stehst.")
        case .punkt: return info.lead
            ? T("Stehst du gerade am Objekt? Dann setze ich den Punkt von %@ genau hierher. Das gilt ab sofort für alle im Team.", info.place)
            : T("Ich frage deine Leitung. Sie sieht, wo du stehst, und kann den Punkt von %@ mit einem Tipp richtigstellen.", info.place)
        case .woanders: return info.lead
            ? T("Du führst die Firma und darfst trotzdem starten. Der Grund und die Entfernung stehen an der Schicht.")
            : T("Deine Leitung gibt den Start einmal frei. Sie sieht den Grund und wie weit du weg bist.")
        case nil: return nil
        }
    }

    @ViewBuilder private var keys: some View {
        switch stage {
        case .free, .pinned:
            PrimaryButton(title: T("Schicht starten"), isLoading: working, solid: true) { start(nil) }
        case .asked:
            QuietButton(title: T("In Ordnung")) { dismiss() }
        case .no:
            PrimaryButton(title: T("Bescheid geben, wenn ich da bin"), solid: true) { notify() }
        default:
            switch why {
            case .unterwegs: PrimaryButton(title: T("Bescheid geben, wenn ich da bin"), solid: true) { notify() }
            case .objekt: PrimaryButton(title: T("Anderes Objekt wählen"), solid: true) { other() }
            case .punkt: PrimaryButton(title: info.lead ? T("Punkt hierher setzen") : T("Leitung fragen"), isLoading: working, solid: true) { Task { info.lead ? await pin() : await ask() } }
            case .woanders:
                PrimaryButton(title: info.lead ? T("Mit diesem Grund starten") : T("Leitung fragen"), isLoading: working, solid: true) {
                    if info.lead {
                        var far: [String: Any] = ["why": "woanders"]
                        let text = note.trimmingCharacters(in: .whitespacesAndNewlines)
                        if !text.isEmpty { far["note"] = text }
                        start(far)
                    } else { Task { await ask() } }
                }
            // Auch ohne gewählte Antwort steht eine Taste da (Stefan, 31.12.2026, 01:02: „der Button ist gar nicht da"): misst den
            // Standort frisch und versucht den Start noch einmal. Bleibt es zu weit, steht das Blatt wieder hier.
            case nil: QuietButton(title: T("Standort neu prüfen und starten"), isLoading: working) { start(nil) }
            }
        }
    }

    // MARK: Standort aus, Einsatz an einem anderen Tag

    @ViewBuilder private var needLocation: some View {
        Image(systemName: "location.fill").font(.mark(22, .bold)).foregroundStyle(Spark.blue)
            .frame(width: 52, height: 52).background(Spark.blue.opacity(0.14), in: RoundedRectangle(cornerRadius: 17, style: .continuous))
        VStack(alignment: .leading, spacing: 4) {
            Text(T("Schalte den Standort ein.")).sheetTitle()
            Text(T("Die Schicht startet nur am Objekt.")).font(Typo.body).foregroundStyle(Palette.soft)
                .fixedSize(horizontal: false, vertical: true)
        }
        if state.location.isAllowed {
            PrimaryButton(title: T("Noch einmal versuchen"), isLoading: working, solid: true) { start(nil) }
        } else {
            PrimaryButton(title: T("Einstellungen öffnen"), solid: true) {
                if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            }
        }
    }

    @ViewBuilder private var notToday: some View {
        let day = Fmt.date(fromDayKey: info.date).map { Fmt.dayLong($0) } ?? ""
        VStack(alignment: .leading, spacing: 4) {
            Text(T("Dieser Einsatz ist für %@ geplant.", day)).sheetTitle().fixedSize(horizontal: false, vertical: true)
            Text(T("Er startet an seinem Tag. Arbeitest du heute trotzdem dort, läuft die Zeit außerhalb des Plans.")).font(Typo.body).foregroundStyle(Palette.soft)
                .fixedSize(horizontal: false, vertical: true)
        }
        VStack(spacing: 8) {
            PrimaryButton(title: T("Im Plan ansehen"), solid: true) {
                dismiss()
                state.openPlan()
            }
            QuietButton(title: T("Heute außer Plan hier arbeiten")) {
                let name = info.label
                state.unplannedOK = name
                dismiss()
                state.startAsk = name
            }
        }
    }

    // MARK: Nichts geplant

    /// Kein Einsatz heute an diesem Objekt (Stefan, 02.01.2027: „Wieso kann ich als Putzkraft einfach bei einem Objekt starten, das ich
    /// wähle?"). Angestellte starten nur, was die Leitung geplant hat: eine kurze Bitte genügt, die Leitung gibt den Start für heute frei.
    /// Wer die Firma selbst führt, plant den Einsatz oder startet trotzdem.
    @ViewBuilder private var notPlanned: some View {
        let lead = by.isEmpty ? T("Deine Leitung") : by
        Image(systemName: "calendar.badge.exclamationmark").font(.mark(22, .bold)).foregroundStyle(Palette.amber)
            .frame(width: 52, height: 52).background(Palette.amber.opacity(0.14), in: RoundedRectangle(cornerRadius: 17, style: .continuous))
        VStack(alignment: .leading, spacing: 4) {
            Text(stage == .free ? T("Du kannst starten.") : stage == .asked ? T("Deine Leitung schaut drauf.") : T("Hier ist heute nichts für dich geplant."))
                .sheetTitle().fixedSize(horizontal: false, vertical: true)
            Text(stage == .free ? T("%@ hat den Start freigegeben.", lead)
                 : stage == .asked ? T("Sobald sie antwortet, steht es hier und du bekommst eine Mitteilung.")
                 : stage == .no ? T("%@ möchte, dass du heute nicht bei %@ startest.", lead, info.place)
                 : state.leads ? T("Plane den Einsatz für %@ oder starte trotzdem.", info.place) : T("Die Leitung plant die Einsätze. Frag kurz nach, sie gibt den Start für %@ frei.", info.place))
                .font(Typo.body).foregroundStyle(stage == .free ? Spark.blue : Palette.soft).fixedSize(horizontal: false, vertical: true)
        }
        if let fail {
            Text(fail).font(.pt(15, .medium)).foregroundStyle(Palette.danger).padding(.horizontal, 16).padding(.vertical, 13)
                .frame(maxWidth: .infinity, alignment: .leading).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        VStack(spacing: 8) {
            if state.leads {
                PrimaryButton(title: T("Einsatz planen"), solid: true) { dismiss(); state.noteTarget = .plan }
                QuietButton(title: T("Trotzdem starten"), isLoading: working) { state.unplannedOK = info.label; start(nil) }
            } else if stage == .free {
                PrimaryButton(title: T("Schicht starten"), isLoading: working, solid: true) { start(nil) }
            } else if stage == .asked || stage == .no {
                QuietButton(title: T("In Ordnung")) { dismiss() }
            } else {
                PrimaryButton(title: T("Leitung fragen"), isLoading: working, solid: true) { Task { await askPlan() } }
            }
        }
    }

    private func askPlan() async {
        stage = .work; fail = nil
        do {
            let _: Ok = try await state.api.request("POST", "api/shifts/release", body: ["site": info.place, "why": "ohne-plan"])
            Haptics.notify(.success)
            stage = .asked
        } catch {
            stage = .ask
            fail = error.localizedDescription
        }
    }

    // MARK: Wege

    private func start(_ far: [String: Any]?) {
        let label = info.label
        Task {
            await state.startShift(label: label.isEmpty ? nil : label, far: far)
            if state.activeShift != nil { dismiss() }
        }
    }

    private func other() {
        dismiss()
        state.pickSiteAsk = true
    }

    private func notify() {
        let site = state.sites.first { $0.name.lowercased() == info.place.lowercased() }
        let limit = info.limitM ?? 1000
        Task {
            if let lat = site?.lat, let lng = site?.lng, lat != 0 || lng != 0 {
                let ok = await ArrivalNote.plan(site: info.place, lat: lat, lng: lng, radius: limit)
                state.notice = ok ? T("Ich melde mich, sobald du bei %@ bist.", info.place) : T("Öffne Stundello am Objekt und starte dort die Schicht.")
            }
            dismiss()
        }
    }

    private func look() async {
        guard let res: Look = try? await state.api.get("api/shifts/release"), let m = res.mine, m.usedAt == nil,
              (m.site ?? "").lowercased() == info.place.lowercased() else { return }
        by = m.byName ?? ""
        if let w = Why(rawValue: m.why ?? "") { why = w }
        let next: Stage = m.status == "frei" ? .free : m.status == "nein" ? .no : .asked
        if next != stage {
            if next == .free { Haptics.notify(.success) }
            stage = next
        }
    }

    private func ask() async {
        guard let why else { return }
        stage = .work; fail = nil
        var body: [String: Any] = ["site": info.place, "why": why.rawValue]
        let text = note.trimmingCharacters(in: .whitespacesAndNewlines)
        if !text.isEmpty { body["note"] = text }
        if let geo = await state.location.currentPoint(fresh: true) { body["geo"] = geo }
        do {
            let _: Ok = try await state.api.request("POST", "api/shifts/release", body: body)
            Haptics.notify(.success)
            stage = .asked
        } catch {
            stage = .ask
            fail = error.localizedDescription
        }
    }

    private func pin() async {
        stage = .work; fail = nil
        guard let geo = await state.location.currentPoint(fresh: true) else {
            stage = .ask
            fail = T("Dafür brauche ich deinen Standort. Erlaube ihn und versuch es noch einmal.")
            return
        }
        do {
            let _: Ok = try await state.api.request("PATCH", "api/shifts/release", body: ["site": info.place, "pin": true, "geo": geo])
            await state.refreshCompany()
            Haptics.notify(.success)
            stage = .pinned
        } catch {
            stage = .ask
            fail = error.localizedDescription
        }
    }
}

/// Mitteilung bei der Ankunft am Objekt. Das System beobachtet den Umkreis selbst, die App läuft dafür nicht mit.
/// Gestartet wird nichts: die Mitteilung öffnet die App, den Start tippt die Person.
enum ArrivalNote {
    private static let id = "ankunft"

    static func plan(site: String, lat: Double, lng: Double, radius: Double) async -> Bool {
        let center = UNUserNotificationCenter.current()
        guard (try? await center.requestAuthorization(options: [.alert, .sound])) == true else { return false }
        let region = CLCircularRegion(center: CLLocationCoordinate2D(latitude: lat, longitude: lng), radius: min(max(radius, 150), 400), identifier: id)
        region.notifyOnEntry = true
        region.notifyOnExit = false
        let content = UNMutableNotificationContent()
        content.title = T("Du bist da.")
        content.body = T("%@. Öffne Stundello und starte die Schicht.", site)
        content.sound = .default
        center.removePendingNotificationRequests(withIdentifiers: [id])
        do {
            try await center.add(UNNotificationRequest(identifier: id, content: content, trigger: UNLocationNotificationTrigger(region: region, repeats: false)))
            return true
        } catch { return false }
    }

    static func cancel() {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
    }
}
