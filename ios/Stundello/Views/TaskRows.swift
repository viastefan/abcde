import SwiftUI

// MARK: - Häkchen mit Effekt

/// Schlichter Kreis: erledigt in Kupfer, das Häkchen in der Farbe des Grundes (dunkel bei Dunkel).
/// Nur im Moment des Abhakens springt ein kurzer Funken-Ring heraus, dazu ein Haptik-Tipp.
struct TaskCheck: View {
    let done: Bool
    /// Abgegeben, aber noch nicht abgenommen: heller Kreis mit Haken in der Farbe, erst die Abnahme füllt ihn.
    var waiting = false
    /// Wie viel geschafft ist (0…1): der Kreis füllt sich als Ring, statt Balken und „0 von 2" darunter (Stefan, 26.12.2026, 23:17).
    var part: Double = 0
    /// Die Dringlichkeit steckt im Kreis selbst: je kräftiger das Blau, desto früher ist die Aufgabe dran (Stefan, 02.01.2027, 00:51:
    /// „Priorität mehr verstecken … den blauen Kreis so kennzeichnen, so checkt man A B nicht").
    var ring: Color? = nil
    let action: () -> Void
    @State private var burst = false
    /// Funken nur beim Abhaken, nie auf schon erledigten Zeilen.
    @State private var sparks = false
    @State private var pop = false

    var body: some View {
        Button(action: action) {
            ZStack {
                // Immer Kreise (Stefan, 15.12.2026).
                Circle()
                    .strokeBorder(done ? Color.clear : ring ?? Palette.faint.opacity(0.42), lineWidth: ring == nil ? 2 : 2.5)
                if !done, part > 0 {
                    Circle().inset(by: 1.25).trim(from: 0, to: part).stroke(Palette.calm, style: StrokeStyle(lineWidth: 2.5, lineCap: .round)).rotationEffect(.degrees(-90)).animation(.schifta, value: part)
                }
                Circle()
                    .fill(waiting ? Palette.send.opacity(0.18) : Palette.calm)
                    .scaleEffect(done ? 1 : 0.2)
                    .opacity(done ? 1 : 0)
                Image(systemName: "checkmark")
                    .font(.mark(13, .heavy))
                    .foregroundStyle(waiting ? Palette.send : Palette.startGlyph)
                    .scaleEffect(done ? 1 : 0.2)
                    .opacity(done ? 1 : 0)
                ForEach(0..<8, id: \.self) { i in
                    Circle()
                        .fill(i.isMultiple(of: 2) ? Palette.live : Palette.sun)
                        .frame(width: 5, height: 5)
                        .offset(y: burst ? -26 : -10)
                        .rotationEffect(.degrees(Double(i) * 45))
                        .scaleEffect(burst ? 0.2 : 1)
                        .opacity(sparks && !burst ? 1 : 0)
                }
            }
            .frame(width: 26, height: 26)
            .scaleEffect(pop ? 1.18 : 1)
            .contentShape(Rectangle().inset(by: -8))
        }
        .buttonStyle(PressStyle())
        .sensoryFeedback(.success, trigger: done) { _, new in new && Haptics.enabled }
        .onChange(of: done) { _, new in
            guard new else { sparks = false; burst = false; return }
            sparks = true
            burst = false
            withAnimation(.spring(response: 0.28, dampingFraction: 0.45)) { pop = true }
            withAnimation(.easeOut(duration: 0.55).delay(0.05)) { burst = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.22) {
                withAnimation(.spring(response: 0.3, dampingFraction: 0.7)) { pop = false }
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { sparks = false }
        }
        .animation(.spring(response: 0.32, dampingFraction: 0.62), value: done)
        .accessibilityLabel(done ? T("Erledigt") : T("Offen"))
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: - Mini-Zähler

/// Kleiner „1/2"-Container neben der Aufgabe (Stefan, 15.12.2026); die Zahl rollt live mit.
struct TaskCountChip: View {
    let done: Int
    let total: Int
    private var full: Bool { total > 0 && done >= total }

    var body: some View {
        Text(verbatim: "\(done)/\(total)")
            .font(.pt(14, .bold))
            .contentTransition(.numericText(value: Double(done)))
            .foregroundStyle(full ? Palette.live : Palette.soft)
            .lineLimit(1)
            .fixedSize()
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(full ? Palette.live.opacity(0.12) : Palette.fill, in: Capsule())
            .animation(.schifta, value: done)
            .accessibilityLabel(T("%d von %d Bereichen erledigt", done, total))
    }
}

// MARK: - Aufgaben je Objekt

/// Fortschritt als Stücke, eines je Bereich (Stefan, 26.12.2026, 13:15: „Aufgaben neuartiger, nicht so klein"): man sieht ohne zu lesen,
/// wie viel noch offen ist. Ab neun Bereichen wird es eine durchgehende Linie.
struct TaskSteps: View {
    let done: Int
    let total: Int
    var body: some View {
        HStack(spacing: 10) {
            Group {
                if total <= 8 {
                    HStack(spacing: 4) { ForEach(0..<max(1, total), id: \.self) { i in Capsule().fill(i < done ? Palette.calm : Palette.ink.opacity(0.10)) } }
                } else {
                    GeometryReader { g in Capsule().fill(Palette.ink.opacity(0.10)).overlay(alignment: .leading) { Capsule().fill(Palette.calm).frame(width: g.size.width * CGFloat(done) / CGFloat(max(1, total))) } }
                }
            }
            .frame(maxWidth: 128).frame(height: 5)
            Text(T("%d von %d", done, total)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).contentTransition(.numericText(value: Double(done))).lineLimit(1)
            Spacer(minLength: 0)
        }
        .animation(.schifta, value: done)
        .accessibilityElement(children: .ignore).accessibilityLabel(T("%d von %d Bereichen erledigt", done, total))
    }
}

/// Aufgaben am selben Objekt liegen zusammen in einem Kasten, Bild und Name stehen nur einmal oben (Stefan, 26.12.2026, 08:05).
struct TaskSiteGroups<Row: View>: View {
    @EnvironmentObject private var state: AppState
    let tasks: [SchiftaTask]
    /// Auf der Aufgaben-Seite groß: Objekt mit Bild und Adresse, auf „Heute" klein.
    var large = false
    /// Räume, mit denen an diesen Objekten angefangen wird: sie stehen in der Karte ihres Objekts (Stefan, 26.12.2026, 22:22).
    var rooms: [RoomsNow.Site] = []
    var openRooms: (String) -> Void = { _ in }
    @ViewBuilder let row: (SchiftaTask) -> Row

    private struct Pack: Identifiable { let id: String; let name: String; var tasks: [SchiftaTask] }
    private var packs: [Pack] {
        var out: [Pack] = []
        for t in tasks {
            let name = (t.siteName ?? "").trimmingCharacters(in: .whitespaces)
            if let i = out.firstIndex(where: { $0.id == name.lowercased() }) { out[i].tasks.append(t) }
            else { out.append(Pack(id: name.lowercased(), name: name, tasks: [t])) }
        }
        for s in rooms where !out.contains(where: { $0.id == s.site.lowercased() }) { out.append(Pack(id: s.site.lowercased(), name: s.site, tasks: [])) }
        return out
    }

    @ViewBuilder private func siteHead(_ name: String) -> some View {
        let site = state.sites.first { $0.name.lowercased() == name.lowercased() }
        let head = HStack(spacing: 13) {
            SitePhotoBadge(name: name, size: 54)
            VStack(alignment: .leading, spacing: 1) {
                Text(name).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                if let l = site?.addressLine { Text(l).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading) }
            }
            Spacer(minLength: 0)
        }
        .contentShape(Rectangle())
        if let site {
            NavigationLink { ObjectDetailView(row: ObjectRow(id: site.id, name: site.name, city: site.city, address: site.addressLine)) } label: { head }.buttonStyle(PressStyle())
        } else { head }
    }

    var body: some View {
        VStack(spacing: 10) {
            ForEach(packs) { p in
                VStack(alignment: .leading, spacing: large ? 22 : 18) {
                    if !p.name.isEmpty {
                        if large { siteHead(p.name) } else {
                            // Das Objekt führt die Karte an: Bild und Name so groß wie überall sonst. Wie viele offen sind, sieht man darunter.
                            HStack(spacing: 12) {
                                SitePhotoBadge(name: p.name, size: 40)
                                Text(p.name).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                                Spacer(minLength: 0)
                            }
                        }
                    }
                    if let s = rooms.first(where: { $0.site.lowercased() == p.id }) { FirstRooms(rooms: s.rooms) { openRooms(s.site) } }
                    ForEach(p.tasks) { t in row(t).transition(.opacity) }
                }
                .padding(large ? 18 : 16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .cardGround(26)
            }
        }
    }
}


// MARK: - Zeile

struct TaskRowView: View {
    @EnvironmentObject private var state: AppState
    let task: SchiftaTask
    var showDate: Bool = false
    var assignee: String? = nil
    /// Im Objekt-Kasten steht der Name schon oben und in der Zeile nicht noch einmal.
    var hideSite = false
    /// Aufgaben-Seite (Stefan, 26.12.2026, 08:33): größer, der ganze Titel in bis zu zwei Zeilen, und jeder Bereich lässt sich
    /// direkt hier abhaken, ohne die Aufgabe zu öffnen.
    var large = false
    @State private var sending = false
    /// Bereiche sind eingefahren, nur was Priorität A hat, steht gleich da (Stefan, 26.12.2026, 22:37).
    @State private var wide = false
    private func isFirst(_ a: TaskArea) -> Bool { (a.room ?? task.room)?.index == 0 }
    private enum Ask: String, Identifiable { case submit, withdraw; var id: String { rawValue } }
    @State private var ask: Ask?
    @State private var shooting = false

    private var stage: SchiftaTask.Stage { task.stage }
    private var done: Bool { stage == .waiting || stage == .accepted || sending }
    private var isLead: Bool { state.lens == .admin }
    /// Liegen geblieben: das Datum steht in ruhigem Bernstein, mehr Farbe braucht es nicht.
    private var late: Bool { showDate && !done && (task.date ?? "") < Fmt.dayKey(Date()) && !(task.date ?? "").isEmpty }

    private var meta: String {
        var parts: [String] = []
        if showDate, let date = Fmt.date(fromDayKey: task.date) { parts.append(Fmt.dayShort(date)) }
        if let time = task.dueTime, !time.isEmpty { parts.append(T("%@ Uhr", time)) }
        if !hideSite, let site = task.siteName, !site.isEmpty { parts.append(site) }
        if let assignee { parts.append(assignee) }
        if task.photoMissing, stage != .waiting, stage != .accepted { parts.append(T("mit Foto")) }
        var text = parts.joined(separator: " · ")
        if let note = task.note, !note.isEmpty { text += (text.isEmpty ? "" : "\n") + note }
        return text
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            line
            if large, !done, task.areaList.count > 1 {
                ForEach(wide ? task.areaList : task.areaList.filter(isFirst)) { a in areaLine(a) }.transition(.opacity)
                if !task.areaList.allSatisfy(isFirst) {
                    Button { Haptics.tap(); withAnimation(.schifta) { wide.toggle() } } label: {
                        HStack(spacing: 6) {
                            Text(wide ? T("Weniger anzeigen") : T("Alle Bereiche anzeigen")).font(.pt(14, .semibold))
                            Image(systemName: "chevron.down").font(.mark(10, .bold)).rotationEffect(.degrees(wide ? 180 : 0))
                        }
                        .foregroundStyle(Palette.soft).padding(.leading, 38).frame(minHeight: 36).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            TaskStatus(task: task, sending: sending, large: large) { hand() }
                .padding(.leading, 38)
        }
        .animation(.schifta, value: stage)
        .animation(.schifta, value: sending)
        // Native Rückfrage: ein Tipp zu viel gibt nichts ab (Stefan, 26.12.2026, 08:56).
        .fullScreenCover(isPresented: $shooting) { CameraView { image, _ in if let image { submit(image) } }.ignoresSafeArea() }
        .alert(ask == .withdraw ? T("Abgabe zurückholen?") : isLead ? T("Als erledigt markieren?") : T("Aufgabe abgeben?"), isPresented: Binding(get: { ask != nil }, set: { if !$0 { ask = nil } }), presenting: ask) { a in
            Button(T("Abbrechen"), role: .cancel) {}
            Button(a == .withdraw ? T("Zurückholen") : isLead ? T("Erledigt") : T("Abgeben")) { a == .withdraw ? withdraw() : submit() }
        } message: { a in
            Text(explain(a))
        }
    }

    /// Der Satz unter der Frage. In Schritten zusammengesetzt, sonst rechnet der Übersetzer lange an einer einzigen Zeile.
    private func explain(_ a: Ask) -> String {
        if a == .withdraw { return isLead ? T("Sie ist dann wieder offen.") : T("Deine Leitung kann sie dann noch nicht abnehmen.") }
        let then = isLead ? T("Sie gilt damit als abgenommen.") : T("Deine Leitung bekommt sofort Bescheid und nimmt sie ab.")
        guard !task.isComplete, task.totalCount > 1 else { return then }
        return T("%d von %d Bereichen sind noch offen und werden mit abgehakt.", task.totalCount - task.doneCount, task.totalCount) + " " + then
    }

    private func areaLine(_ a: TaskArea) -> some View {
        Button {
            Haptics.select()
            // Der letzte Haken fragt gleich, ob abgegeben werden soll.
            let last = !a.isDone && task.doneCount == task.totalCount - 1
            Task {
                await state.toggleArea(taskId: task.id, areaId: a.id)
                // Nur wenn der Haken wirklich ankam: ohne Netz springt er zurück und es wird nichts gefragt.
                if last, state.tasks.first(where: { $0.id == task.id })?.isComplete == true { hand() }
            }
        } label: {
            HStack(spacing: 10) {
                ZStack {
                    RoundedRectangle(cornerRadius: 7, style: .continuous).fill(a.isDone ? Palette.calm : Palette.fill)
                    if !a.isDone, let r = a.room ?? task.room { RoundedRectangle(cornerRadius: 7, style: .continuous).strokeBorder(RoomPriority.ring(r.index), lineWidth: 2) }
                    if a.isDone { Image(systemName: "checkmark").font(.mark(11, .heavy)).foregroundStyle(Palette.startGlyph) }
                }
                .frame(width: 22, height: 22)
                Text(a.label ?? T("Bereich")).font(.pt(15, .medium)).foregroundStyle(a.isDone ? Palette.faint : Palette.ink)
                    .multilineTextAlignment(.leading)
                if a.isHigh, !a.isDone { Image(systemName: "flag.fill").font(.mark(11, .semibold)).foregroundStyle(Palette.danger).accessibilityLabel(T("Wichtig")) }
                Spacer(minLength: 0)
            }
            .padding(.leading, 38).frame(minHeight: 38).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityAddTraits(a.isDone ? .isSelected : [])
    }

    private var line: some View {
        // Kreis etwas kleiner und genau mittig neben dem Text (Stefan, 26.12.2026, 07:48).
        HStack(alignment: .top, spacing: 12) {
            TaskCheck(done: done, waiting: stage != .accepted, part: task.totalCount > 1 ? Double(task.doneCount) / Double(task.totalCount) : 0, ring: task.room.map { RoomPriority.ring($0.index) }) { tap() }
            NavigationLink {
                TaskDetailView(taskId: task.id)
            } label: {
                VStack(alignment: .leading, spacing: 5) {
                    Text(task.title ?? T("Aufgabe"))
                        // Wieder groß und ganz ausgeschrieben, bis zu zwei Zeilen (Stefan, 26.12.2026, 13:15: „zu klein").
                        // Nichts wird mehr durchgestrichen: der Kreis und die Zeile darunter sagen, wo sie steht (08:56).
                        .font(.pt(17, .semibold))
                        .foregroundStyle(done ? Palette.soft : Palette.ink)
                        .lineLimit(2).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    if !meta.isEmpty {
                        Text(meta)
                            .font(.pt(14, .medium))
                            .foregroundStyle(late ? Palette.amber : Palette.soft)
                            .multilineTextAlignment(.leading)
                            .lineLimit(2)
                    }
                    // Erst wenn angefangen ist, in Worten; auf der Aufgaben-Seite stehen die Bereiche ohnehin darunter.
                    if task.totalCount > 1, !done, task.doneCount > 0, !large {
                        Text(T("%d von %d erledigt", task.doneCount, task.totalCount)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).contentTransition(.numericText())
                    }
                }
                .padding(.top, 2)
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            // Der Raum bestimmt, was zuerst kommt. Kein Buchstabe mehr an der Zeile (02.01.2027): der Kreis trägt die Farbe, nur das Erste heißt „Zuerst".
            if let r = task.room, !done, r.index == 0 { FirstTag().padding(.top, 2).accessibilityLabel(T("Zuerst dran") + ", " + r.name) }
        }
        // Statt Drei-Punkte-Menü: lange drücken (Stefan, 15.12.2026).
        .contextMenu {
            if stage != .accepted {
                Button { tap() } label: {
                    Label(done ? T("Zurückholen") : isLead ? T("Als erledigt markieren") : T("Abgeben"), systemImage: done ? "arrow.uturn.backward" : "paperplane")
                }
            }
        }
    }

    private func tap() {
        guard !sending else { return }
        Haptics.tap()
        switch stage {
        case .accepted: break
        case .waiting: ask = .withdraw
        default: hand()
        }
    }

    /// Abgeben, von jeder Taste aus derselbe Weg: fehlt das verlangte Foto, geht zuerst die Kamera auf. Vorher fragten der letzte
    /// Haken und „Abgeben" ohne Foto, und der Server lehnte ab.
    private func hand() { if task.photoMissing, !isLead { shooting = true } else { ask = .submit } }

    private func submit(_ photo: UIImage? = nil) {
        withAnimation(.schifta) { sending = true }
        Task {
            if await state.finishTask(task.id, photo: photo) != nil { Haptics.notify(.success) }
            withAnimation(.schifta) { sending = false }
        }
    }
    private func withdraw() { Task { await state.withdrawTask(task.id) } }
}

// MARK: - Stand der Abgabe

/// Wo die Aufgabe steht (Stefan, 26.12.2026, 08:56): wird übermittelt, angekommen, gesehen, abgenommen mit Sternen,
/// oder zurück mit Grund. Der Stand kommt live vom Server, dieselbe Zeile auf „Heute" und in „Aufgaben".
struct TaskStatus: View {
    @EnvironmentObject private var state: AppState
    let task: SchiftaTask
    var sending = false
    var large = false
    var submit: () -> Void = {}

    private var isLead: Bool { state.lens == .admin }
    private func clock(_ iso: String?) -> String { ISODate.parse(iso).map { Fmt.time($0) } ?? "" }

    var body: some View {
        if sending {
            HStack(spacing: 7) {
                ProgressView().controlSize(.mini)
                Text(T("Wird übermittelt …")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
            }
            .frame(minHeight: 22).transition(.opacity)
        } else {
            switch task.stage {
            case .open: EmptyView()
            case .ready:
                HStack(spacing: 8) {
                    Text(T("Alles erledigt")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                    Spacer(minLength: 0)
                    small(isLead ? T("Erledigt") : T("Abgeben"), submit)
                }
            case .waiting:
                HStack(spacing: 7) {
                    line(task.seenAt == nil ? "clock" : "eye",
                         isLead ? T("Abgegeben um %@", clock(task.finishedAt))
                         : task.seenAt == nil ? T("Angekommen um %@, wartet auf Abnahme", clock(task.finishedAt))
                         : T("%@ hat es gesehen, wartet auf Abnahme", first(task.seenBy)))
                    if isLead {
                        Spacer(minLength: 0)
                        NavigationLink { TaskDetailView(taskId: task.id) } label: { face(T("Prüfen")) }.buttonStyle(PressStyle())
                    }
                }
            case .accepted:
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 8) {
                        if let n = task.review?.stars { Stars(count: n, size: 13) }
                        Text((task.review?.points ?? 0) > 0 ? T("Abgenommen, +%d Punkte", task.review?.points ?? 0) : T("Abgenommen"))
                            .font(.pt(14, .semibold)).foregroundStyle(Palette.send).lineLimit(1)
                    }
                    if large, let t = task.review?.text, !t.isEmpty { Text(said(t)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                }
            case .back:
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Bitte noch einmal")).font(.pt(14, .semibold)).foregroundStyle(Palette.danger)
                    if let t = task.review?.text, !t.isEmpty { Text(said(t)).font(.pt(14, .medium)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
                }
                .padding(.horizontal, 12).padding(.vertical, 9).frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
        }
    }

    /// Wer es geschrieben hat, dahinter der Satz. Die eigene Rückmeldung steht unter „Ich".
    private func said(_ t: String) -> String {
        let who = Who.short(task.review?.by ?? "", task.review?.byEmail, among: [])
        return who.isEmpty ? t : who + ": " + t
    }
    private func first(_ s: String?) -> String { (s ?? "").split(separator: " ").first.map(String.init) ?? T("Leitung") }
    private func line(_ symbol: String, _ text: String) -> some View {
        HStack(spacing: 6) {
            Image(systemName: symbol).font(.mark(12, .semibold)).foregroundStyle(Palette.send).contentTransition(.symbolEffect(.replace))
            Text(text).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
        }
        .frame(minHeight: 22)
    }
    private func face(_ t: String) -> some View {
        Text(t).font(.pt(14, .semibold)).foregroundStyle(Palette.smallKeyGlyph).lineLimit(1).fixedSize()
            .padding(.horizontal, 14).frame(height: 34).background(Palette.smallKey, in: Capsule())
    }
    private func small(_ t: String, _ go: @escaping () -> Void) -> some View { Button(action: go) { face(t) }.buttonStyle(PressStyle()) }
}

/// Bewertung als Sterne.
struct Stars: View {
    let count: Int
    var size: CGFloat = 14
    var body: some View {
        HStack(spacing: size * 0.18) {
            ForEach(1...5, id: \.self) { i in
                Image(systemName: "star.fill").font(.mark(size, .bold)).foregroundStyle(i <= count ? Color(hex: 0xE8A31B) : Palette.ink.opacity(0.14))
            }
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(T("%d von 5 Sternen", count))
    }
}

// MARK: - Abschnitts-Kopf mit Status-Punkt

struct TaskGroupHeader: View {
    enum Tone { case today, overdue, upcoming }
    let title: String
    let count: Int
    let tone: Tone

    private var color: Color {
        switch tone {
        case .today: return Palette.ink
        case .overdue: return Color(light: 0xB7791F, dark: 0xE8B45A)
        case .upcoming: return Palette.soft
        }
    }

    var body: some View {
        // Klarer (Stefan, 25.12.2026: „was macht das für einen Sinn"): kein Kreis mehr davor, der wie ein Haken-Feld aussah.
        // Unter „Liegen geblieben" steht, was das ist: Aufgaben früherer Tage, die noch nicht abgehakt oder noch nicht abgegeben sind.
        VStack(alignment: .leading, spacing: 3) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(title)
                    .font(.pt(24, .bold))
                    .tracking(-0.4)
                    .foregroundStyle(color)
                Text("\(count)")
                    .font(.pt(20, .semibold))
                    .foregroundStyle(Palette.faint)
                Spacer(minLength: 0)
            }
            if tone == .overdue {
                Text(T("Von früheren Tagen, noch nicht fertig")).font(Typo.small).foregroundStyle(Palette.soft)
            }
        }
        .accessibilityAddTraits(.isHeader)
    }
}
