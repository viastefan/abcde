import SwiftUI

// MARK: - Bild-Helfer

enum PhotoLink {
    /// Blob-/Web-Adresse oder Data-URL → URL.
    static func url(_ s: String) -> URL? {
        if s.hasPrefix("http") || s.hasPrefix("data:") { return URL(string: s) }
        return URL(string: s, relativeTo: AppConfig.baseURL)?.absoluteURL
    }
}

/// Bild von der Adresse oder direkt aus einer Data-URL. Kommt es nicht an, steht ein ruhiges Zeichen da statt eines Ladekreises ohne Ende.
struct LinkPhoto: View {
    let url: String
    var fill = true
    var tone: Color = Palette.soft

    private var inline: UIImage? {
        guard url.hasPrefix("data:"), let comma = url.firstIndex(of: ","),
              let data = Data(base64Encoded: String(url[url.index(after: comma)...])) else { return nil }
        return UIImage(data: data)
    }

    var body: some View {
        if let inline { shown(Image(uiImage: inline)) }
        else {
            AsyncImage(url: PhotoLink.url(url)) { phase in
                if let image = phase.image { shown(image) }
                else if phase.error != nil { Image(systemName: "photo").font(.mark(22, .semibold)).foregroundStyle(tone).accessibilityLabel(T("Das Bild ließ sich nicht laden.")) }
                else { ProgressView().tint(tone) }
            }
        }
    }

    @ViewBuilder private func shown(_ image: Image) -> some View {
        if fill { image.resizable().scaledToFill() } else { image.resizable().scaledToFit() }
    }
}

struct TaskThumb: View {
    let photo: AreaPhoto
    var size: CGFloat = 96
    var body: some View {
        LinkPhoto(url: photo.url)
            .frame(width: size, height: size)
            .background(Palette.fill)
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
            .overlay(alignment: .topLeading) { if size > 80 { mark } }
    }

    /// Nur auf großen Bildern: auf den kleinen in der Zeile lief das Wort über den Rand.
    @ViewBuilder private var mark: some View {
        if photo.kind == "soll" {
            Text(T("So soll es sein")).font(.pt(14, .heavy)).foregroundStyle(Palette.startGlyph).lineLimit(1).minimumScaleFactor(0.7)
                .padding(.horizontal, 8).padding(.vertical, 4).background(Palette.live, in: Capsule()).padding(6)
        } else if photo.kind == "schaden" {
            Text(T("Schaden")).font(.pt(14, .heavy)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
                .padding(.horizontal, 8).padding(.vertical, 4).background(Palette.danger, in: Capsule()).padding(6)
        }
    }
}

struct PhotoViewer: View {
    let photo: AreaPhoto
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        ZStack(alignment: .topTrailing) {
            Color.black.ignoresSafeArea()
            LinkPhoto(url: photo.url, fill: false, tone: .white)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            Button { dismiss() } label: {
                Image(systemName: "xmark").font(.mark(16, .bold)).foregroundStyle(.white)
                    .frame(width: 42, height: 42).background(.white.opacity(0.2), in: Circle())
            }
            .accessibilityLabel(T("Schließen"))
            .padding(20)
        }
    }
}

// MARK: - Aufgabe (Detail)

/// Eine Aufgabe: Priorität, Bilder (Soll-Zustand der Leitung und Fotos aus der Arbeit),
/// Bereiche nach Priorität sortiert, je Bereich ein Blatt mit Hinweis und Bildern.
struct TaskDetailView: View {
    @EnvironmentObject private var state: AppState
    let taskId: String
    @State private var areaSheet: String?
    @State private var viewer: AreaPhoto?
    @State private var finishing = false
    @State private var ask = false
    @State private var askBack = false
    /// Foto-Pflicht: „Abgeben" öffnet gleich die Kamera, das Bild geht mit der Abgabe raus.
    @State private var shooting = false
    /// Bereich, den die Leitung nach Abgabe oder Abnahme wieder öffnen will.
    @State private var reopen: String?
    @State private var askDelete = false
    @State private var telling = false
    @State private var problem = ""
    @Environment(\.dismiss) private var dismiss

    private var task: SchiftaTask? { state.tasks.first { $0.id == taskId } }
    private var isLead: Bool { state.lens == .admin }
    /// Löschen darf die Leitung, die Kraft nur ihre selbst angelegte Aufgabe (so prüft es auch der Server).
    private func canDelete(_ task: SchiftaTask) -> Bool {
        let me = state.me?.email.lowercased() ?? ""
        return isLead || (!me.isEmpty && task.createdBy?.lowercased() == me && task.forEmail?.lowercased() == me)
    }

    private func sorted(_ areas: [TaskArea]) -> [TaskArea] {
        areas.filter { $0.isHigh && !$0.isDone } + areas.filter { !$0.isHigh && !$0.isDone } + areas.filter { $0.isDone }
    }

    var body: some View {
        page
            .alert(T("Wieder öffnen?"), isPresented: Binding(get: { reopen != nil }, set: { if !$0 { reopen = nil } }), presenting: reopen) { area in
                Button(T("Abbrechen"), role: .cancel) {}
                Button(T("Wieder öffnen")) { Task { await state.toggleArea(taskId: taskId, areaId: area) } }
            } message: { _ in Text(T("Die Abgabe gilt dann nicht mehr.")) }
            .alert(T("Aufgabe löschen?"), isPresented: $askDelete) {
                Button(T("Abbrechen"), role: .cancel) {}
                Button(T("Löschen"), role: .destructive) { remove() }
            } message: { Text(T("Bereiche und Fotos sind dann weg.")) }
            .alert(T("Was ist das Problem?"), isPresented: $telling) {
                TextField(T("Kurz beschreiben"), text: $problem)
                Button(T("Abbrechen"), role: .cancel) { problem = "" }
                Button(T("Melden")) { tell() }
            }
    }

    private func remove() {
        Task {
            guard await TaskEdit.delete(state, id: taskId) else { return }
            Haptics.notify(.success)
            dismiss()
            // Erst schließt die Seite, dann verschwindet die Zeile: sonst blitzt „gibt es nicht mehr" auf.
            try? await Task.sleep(for: .milliseconds(400))
            withAnimation(.schifta) { state.tasks.removeAll { $0.id == taskId } }
        }
    }

    private func tell() {
        let text = problem.trimmingCharacters(in: .whitespacesAndNewlines)
        problem = ""
        guard !text.isEmpty else { return }
        Task { if await TaskEdit.report(state, taskId: taskId, text: text) { Haptics.notify(.success); state.notice = T("Gemeldet") } }
    }

    /// Haken an einem Bereich. Ist die Aufgabe schon abgegeben oder abgenommen, fragt die App vorher: ein einziger Tipp nahm die
    /// Abgabe der Kraft oder die Abnahme der Leitung sonst ohne ein Wort zurück.
    private func toggle(_ task: SchiftaTask, _ area: TaskArea) {
        let sent = task.stage == .waiting || task.stage == .accepted
        if !sent { Task { await state.toggleArea(taskId: task.id, areaId: area.id) } }
        else if isLead { reopen = area.id }
        else if task.stage == .waiting { askBack = true }
    }

    private var page: some View {
        ScrollView {
            if let task {
                VStack(alignment: .leading, spacing: 22) {
                    header(task)
                    if !task.openIssues.isEmpty { problems(task) }

                    if !task.allPhotos.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            label(T("Bilder"))
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 10) {
                                    ForEach(task.allPhotos) { p in
                                        Button { viewer = p } label: { TaskThumb(photo: p, size: 120) }.buttonStyle(PressStyle()).accessibilityLabel(T("Bild ansehen"))
                                    }
                                }
                            }
                            .padding(.horizontal, -Metrics.pagePadding).padding(.leading, Metrics.pagePadding)
                        }
                    }

                    if task.totalCount > 0 {
                        ProgressView(value: Double(task.doneCount), total: Double(task.totalCount))
                            .tint(Palette.switchOn)
                            .accessibilityLabel(T("%d von %d erledigt", task.doneCount, task.totalCount))
                    }

                    VStack(spacing: 10) {
                        ForEach(sorted(task.areaList)) { area in areaCard(task, area) }
                    }

                    if task.totalCount > 0 { finishArea(task) }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 8)
                .padding(.bottom, 32)
                .animation(.schifta, value: task.doneCount)
            } else {
                EmptyState(symbol: "checklist", title: T("Diese Aufgabe gibt es nicht mehr"))
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .pageBackground()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let task {
                HeadItem(.topBarTrailing) {
                    Menu {
                        if isLead {
                            Button { Task { await TaskEdit.setPriority(state, task: task, high: !task.isHigh) } } label: {
                                Label(task.isHigh ? T("Nicht mehr wichtig") : T("Als wichtig markieren"), systemImage: task.isHigh ? "flag.slash" : "flag.fill")
                            }
                            Button { Task { await TaskEdit.setPhoto(state, task: task, on: task.needsPhoto != true) } } label: {
                                Label(task.needsPhoto == true ? T("Kein Foto mehr verlangen") : T("Foto verlangen"), systemImage: "camera")
                            }
                        }
                        Button { telling = true } label: { Label(T("Problem melden"), systemImage: "exclamationmark.bubble") }
                        if canDelete(task) {
                            Button(role: .destructive) { askDelete = true } label: { Label(T("Aufgabe löschen"), systemImage: "trash") }
                        }
                    } label: { HeadIcon("ellipsis") }.accessibilityLabel(T("Mehr"))
                }
            }
        }
        .sheet(item: Binding(get: { areaSheet.map { AreaRef(id: $0) } }, set: { areaSheet = $0?.id })) { ref in
            AreaDetailSheet(taskId: taskId, areaId: ref.id)
                .presentationDetents([.medium, .large]).schiftaSheet()
        }
        .fullScreenCover(item: $viewer) { PhotoViewer(photo: $0) }
        .fullScreenCover(isPresented: $shooting) { CameraView { image, _ in if let image, let task { finish(task, photo: image) } }.ignoresSafeArea() }
        .alert(isLead ? T("Als erledigt markieren?") : T("Aufgabe abgeben?"), isPresented: $ask) {
            Button(T("Abbrechen"), role: .cancel) {}
            Button(isLead ? T("Erledigt") : T("Abgeben")) { if let task { finish(task) } }
        } message: {
            Text(((task.map { !$0.isComplete && $0.totalCount > 1 } ?? false) ? T("%d von %d Bereichen sind noch offen und werden mit abgehakt.", (task?.totalCount ?? 0) - (task?.doneCount ?? 0), task?.totalCount ?? 0) + " " : "")
                 + (isLead ? T("Sie gilt damit als abgenommen.") : T("Deine Leitung bekommt sofort Bescheid und nimmt sie ab.")))
        }
        .alert(T("Abgabe zurückholen?"), isPresented: $askBack) {
            Button(T("Abbrechen"), role: .cancel) {}
            Button(T("Zurückholen")) { Task { await state.withdrawTask(taskId) } }
        } message: { Text(T("Deine Leitung kann sie dann noch nicht abnehmen.")) }
        // Öffnet die Leitung eine Abgabe, sieht die Person gleich „Gesehen".
        .task(id: task?.finishedAt) { if isLead, let task, task.stage == .waiting, task.seenAt == nil { await state.seenTask(task.id) } }
    }

    @ViewBuilder
    private func finishArea(_ task: SchiftaTask) -> some View {
        switch task.stage {
        case .waiting, .accepted:
            TaskTimeline(task: task)
            if isLead, task.stage == .waiting { TaskReviewPanel(task: task) }
            else if !isLead, task.stage == .waiting {
                Button { askBack = true } label: {
                    Text(T("Abgabe zurückholen")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 46).background(Palette.smallKey, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        default:
            if task.stage == .back { TaskStatus(task: task, large: true) }
            Button { if task.photoMissing, !isLead { Haptics.tap(); shooting = true } else { ask = true } } label: {
                Group {
                    if finishing { ProgressView().tint(Palette.keyGlyph) } else {
                        Text(isLead ? T("Als erledigt markieren") : task.photoMissing ? T("Foto machen und abgeben") : task.isComplete ? T("Abgeben") : T("Alles abhaken und abgeben")).font(.pt(17, .bold))
                    }
                }
                .foregroundStyle(Palette.keyGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
            }
            .buttonStyle(PressStyle()).disabled(finishing)
        }
    }

    private func finish(_ task: SchiftaTask, photo: UIImage? = nil) {
        // Ein noch offener Hinweis wird beim Schließen der Tastatur gespeichert.
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        Haptics.firm()
        finishing = true
        withAnimation(.easeOut(duration: 0.2)) {
            state.taskCeremony = TaskCeremony(title: task.title ?? T("Aufgabe"), site: task.siteName, areas: task.totalCount)
        }
        dismiss()
        Task {
            if let n = await state.finishTask(task.id, photo: photo) { state.taskCeremony?.told = n }
            else { withAnimation { state.taskCeremony = nil } }
            finishing = false
        }
    }

    private struct AreaRef: Identifiable { let id: String }

    private func label(_ t: String) -> some View {
        Text(t).font(.pt(14, .heavy)).foregroundStyle(Palette.faint)
    }

    private func header(_ task: SchiftaTask) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if task.isHigh {
                Label(T("Wichtig"), systemImage: "flag.fill")
                    .font(.pt(13, .heavy)).foregroundStyle(Palette.startGlyph)
                    .padding(.horizontal, 12).padding(.vertical, 6).background(Palette.live, in: Capsule())
            }
            Text(task.title ?? T("Aufgabe")).sheetTitle()
            // Wann und für wen: das stand auf der Aufgabe selbst nirgends.
            if !whenWho(task).isEmpty { Text(whenWho(task)).font(.pt(15, .medium)).foregroundStyle(Palette.soft) }
            if let site = task.siteName, !site.isEmpty { siteCard(site) }
            if let note = task.note, !note.isEmpty { Text(note).font(Typo.body).foregroundStyle(Palette.soft).textMenu(note) }
            if task.needsPhoto == true {
                HStack(spacing: 10) {
                    Image(systemName: task.photoMissing ? "camera" : "checkmark").font(.mark(17, .semibold)).foregroundStyle(Palette.calm).contentTransition(.symbolEffect(.replace))
                    Text(task.photoMissing ? T("Zum Abgeben braucht es ein Foto.") : T("Foto ist dabei.")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                }
                .padding(.top, 4).accessibilityElement(children: .combine)
            }
        }
    }

    private func whenWho(_ task: SchiftaTask) -> String {
        var parts: [String] = []
        if let d = Fmt.date(fromDayKey: task.date) {
            let c = Calendar.current
            parts.append(c.isDateInToday(d) ? T("Heute") : c.isDateInTomorrow(d) ? T("Morgen") : Fmt.dayShort(d))
        }
        if let time = task.dueTime, !time.isEmpty { parts.append(T("%@ Uhr", time)) }
        if isLead, let mail = task.forEmail?.lowercased(), let m = state.company?.members?.items.first(where: { $0.email.lowercased() == mail }) {
            parts.append(Who.shown(m.displayName, mail) == m.displayName ? T("für %@", m.displayName) : T("für mich"))
        }
        return parts.joined(separator: " · ")
    }

    /// Offene Meldungen zu dieser Aufgabe. Kamen bisher nur als Nachricht an, auf der Aufgabe war nichts davon zu sehen.
    private func problems(_ task: SchiftaTask) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(task.openIssues) { p in
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(p.text).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                        Text([Who.short(p.by ?? "", p.byEmail, among: []), Fmt.stamp(iso: p.at)].filter { !$0.isEmpty }.joined(separator: " · "))
                            .font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    }
                    Spacer(minLength: 8)
                    Button { Haptics.tap(); Task { await TaskEdit.solve(state, taskId: task.id, issue: p.id) } } label: {
                        Text(T("Behoben")).font(.pt(14, .semibold)).foregroundStyle(Palette.smallKeyGlyph).lineLimit(1).fixedSize()
                            .padding(.horizontal, 14).frame(height: 36).background(Palette.smallKey, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
                .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
        }
    }

    /// Zu welchem Objekt die Aufgabe gehört: Bild, Name und Adresse, ein Tipp öffnet es (Stefan, 26.12.2026, 08:00).
    @ViewBuilder private func siteCard(_ name: String) -> some View {
        let site = state.sites.first { $0.name.lowercased() == name.lowercased() }
        let card = HStack(spacing: 12) {
            SitePhotoBadge(name: name, size: 46)
            VStack(alignment: .leading, spacing: 1) {
                Text(name).font(.pt(16, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                if let line = site?.addressLine { Text(line).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading) }
            }
            Spacer(minLength: 0)
        }
        .padding(10)
        .cardGround(22)
        .contentShape(Rectangle())
        .padding(.top, 8)
        if let site {
            NavigationLink { ObjectDetailView(row: ObjectRow(id: site.id, name: site.name, city: site.city, address: site.addressLine)) } label: { card }
                .buttonStyle(PressStyle())
        } else { card }
    }

    private func areaCard(_ task: SchiftaTask, _ area: TaskArea) -> some View {
        AreaInlineCard(task: task, area: area, isLead: isLead, open: { areaSheet = area.id }, show: { viewer = $0 }, toggle: { toggle(task, area) })
    }
}

/// Der Weg einer Abgabe: abgegeben, angekommen, gesehen, abgenommen. Jeder Schritt mit Uhrzeit, live vom Server.
struct TaskTimeline: View {
    let task: SchiftaTask
    private struct Step { let title: String; let sub: String; let done: Bool }
    private func at(_ iso: String?) -> String { ISODate.parse(iso).map { Fmt.time($0) } ?? "" }
    private var steps: [Step] {
        let ok = task.stage == .accepted
        return [
            Step(title: T("Abgegeben"), sub: [(task.finishedBy ?? "").split(separator: " ").first.map(String.init), at(task.finishedAt)].compactMap { $0 }.joined(separator: ", "), done: true),
            Step(title: T("Bei der Leitung angekommen"), sub: at(task.finishedAt), done: true),
            Step(title: T("Gesehen"), sub: task.seenAt == nil ? T("Noch nicht geöffnet") : [(task.seenBy ?? "").split(separator: " ").first.map(String.init), at(task.seenAt)].compactMap { $0 }.joined(separator: ", "), done: task.seenAt != nil),
            Step(title: ok ? T("Abgenommen") : T("Abnahme"), sub: ok ? [task.review.map { Who.short($0.by ?? "", $0.byEmail, among: []) }, at(task.review?.at)].compactMap { $0 }.joined(separator: ", ") : T("Wartet auf die Leitung"), done: ok),
        ]
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
                HStack(alignment: .top, spacing: 14) {
                    VStack(spacing: 0) {
                        ZStack {
                            Circle().fill(s.done ? Palette.calm : Palette.fill)
                            if s.done { Image(systemName: "checkmark").font(.mark(10, .heavy)).foregroundStyle(Palette.startGlyph) }
                        }
                        .frame(width: 24, height: 24)
                        if i < steps.count - 1 { Capsule().fill(steps[i + 1].done ? Palette.calm.opacity(0.5) : Palette.fill).frame(width: 3, height: 22).padding(.vertical, 3) }
                    }
                    VStack(alignment: .leading, spacing: 0) {
                        Text(s.title).font(.pt(15, .semibold)).foregroundStyle(s.done ? Palette.ink : Palette.soft)
                        Text(s.sub).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    }
                    Spacer(minLength: 0)
                }
            }
            if let r = task.review, task.stage == .accepted, r.stars != nil || !(r.text ?? "").isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 10) {
                        if let n = r.stars { Stars(count: n, size: 18) }
                        if (r.points ?? 0) > 0 { Text(T("+%d Punkte", r.points ?? 0)).font(.pt(15, .semibold)).foregroundStyle(Palette.send) }
                    }
                    if let t = r.text, !t.isEmpty { Text(t).font(.pt(15, .medium)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
                }
                .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.fill, in: RoundedRectangle(cornerRadius: 16, style: .continuous)).padding(.top, 14)
            }
        }
        .padding(18)
        .cardGround(26).environment(\.onCard, true)
        .animation(.schifta, value: task)
    }
}

/// Abnahme durch die Leitung: Sterne, Rückmeldung, abnehmen oder mit Grund zurückgeben.
struct TaskReviewPanel: View {
    @EnvironmentObject private var state: AppState
    let task: SchiftaTask
    @State private var stars = 0
    @State private var text = ""
    @State private var returning = false
    @State private var again: Set<String> = []
    @State private var busy = false
    @State private var error: String?

    private var name: String {
        let m = state.company?.members?.items.first { $0.email.lowercased() == (task.forEmail ?? "").lowercased() }
        return m?.displayName.split(separator: " ").first.map(String.init) ?? T("Die Person")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 2) {
                Text(returning ? T("Was fehlt noch?") : T("Wie ist es geworden?")).font(.pt(20, .heavy)).tracking(-0.3).foregroundStyle(Palette.ink)
                Text(returning ? T("%@ sieht deinen Grund sofort.", name) : T("Deine Sterne bringen %@ Punkte.", name)).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            }
            if returning {
                if task.areaList.count > 1 {
                    WrapRow(spacing: 8) {
                        ForEach(task.areaList) { a in
                            PickChip(a.label ?? T("Bereich"), on: again.contains(a.id)) { if again.contains(a.id) { again.remove(a.id) } else { again.insert(a.id) } }
                        }
                    }
                }
            } else {
                HStack(spacing: 6) {
                    ForEach(1...5, id: \.self) { i in
                        Button { Haptics.select(); withAnimation(.spring(response: 0.3, dampingFraction: 0.55)) { stars = i }; error = nil } label: {
                            Image(systemName: "star.fill").font(.mark(30, .bold)).foregroundStyle(i <= stars ? Color(hex: 0xE8A31B) : Palette.ink.opacity(0.12))
                                .scaleEffect(i == stars ? 1.12 : 1).frame(maxWidth: .infinity, minHeight: 48).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("%d von 5 Sternen", i)).accessibilityAddTraits(i == stars ? .isSelected : [])
                    }
                }
            }
            TextField(returning ? T("z. B. Boden im Wartezimmer noch einmal wischen") : T("Rückmeldung, wenn du magst"), text: $text, axis: .vertical).lineLimit(2...8).fieldStyle()
            if let error { Text(error).font(.pt(15, .medium)).foregroundStyle(Palette.danger).padding(12).frame(maxWidth: .infinity, alignment: .leading).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous)) }
            VStack(spacing: 8) {
                PrimaryButton(title: returning ? T("Zurückgeben") : T("Abnehmen"), isLoading: busy, isEnabled: returning ? !text.trimmingCharacters(in: .whitespaces).isEmpty : stars > 0) { send() }
                Button { withAnimation(.schifta) { returning.toggle(); error = nil } } label: {
                    Text(returning ? T("Doch abnehmen") : T("Noch nicht gut, zurückgeben")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 46).background(Palette.smallKey, in: Capsule())
                }
                .buttonStyle(PressStyle()).disabled(busy)
            }
        }
        .padding(18)
        .cardGround(26).environment(\.onCard, true)
    }

    private func send() {
        busy = true; error = nil
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        Task {
            error = await state.reviewTask(task.id, ok: !returning, stars: stars, text: text.trimmingCharacters(in: .whitespacesAndNewlines), areas: Array(again))
            busy = false
            Haptics.notify(error == nil ? .success : .error)
        }
    }
}

/// Bereich direkt bearbeiten (Stefan, 15.12.2026): Haken, Foto und Hinweis ohne extra Blatt.
struct AreaInlineCard: View {
    @EnvironmentObject private var state: AppState
    let task: SchiftaTask
    let area: TaskArea
    let isLead: Bool
    let open: () -> Void
    let show: (AreaPhoto) -> Void
    let toggle: () -> Void
    @State private var busy = false
    @State private var hint = ""
    @FocusState private var focused: Bool

    var body: some View {
        Card(padding: 14) {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .center, spacing: 14) {
                    TaskCheck(done: area.isDone, action: toggle)
                    Button(action: open) {
                        HStack(spacing: 8) {
                            Text(area.label ?? T("Bereich"))
                                .font(Typo.strong).foregroundStyle(area.isDone ? Palette.soft : Palette.ink)
                                .multilineTextAlignment(.leading)
                            if area.isHigh && !area.isDone {
                                Text(T("Zuerst")).font(.pt(14, .heavy)).foregroundStyle(Palette.startGlyph)
                                    .padding(.horizontal, 8).padding(.vertical, 3).background(Palette.live, in: Capsule())
                            }
                            Spacer(minLength: 0)
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                    PhotoMenu(take: { images in Task { busy = true; await TaskEdit.addPhotos(state, taskId: task.id, areaId: area.id, images: images); busy = false } }) {
                        Group {
                            if busy { ProgressView() } else { Image(systemName: "camera.fill").font(.mark(14, .bold)).foregroundStyle(Palette.ink) }
                        }
                        .frame(width: 38, height: 38).background(Palette.fill, in: Circle()).accessibilityLabel(T("Foto hinzufügen"))
                    }
                    .disabled(busy)
                }
                if !area.photoList.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(area.photoList) { p in Button { show(p) } label: { TaskThumb(photo: p, size: 58) }.buttonStyle(PressStyle()).accessibilityLabel(T("Bild ansehen")) }
                        }
                    }
                    .padding(.leading, 44)
                }
                if isLead {
                    HStack(spacing: 8) {
                        Image(systemName: "text.bubble.fill").font(.mark(13, .regular)).foregroundStyle(Palette.faint)
                        TextField(T("Hinweis fürs Team …"), text: $hint, axis: .vertical)
                            .font(Typo.small).lineLimit(1...8).focused($focused).submitLabel(.done)
                            .onSubmit { save() }
                            .onChange(of: focused) { _, f in if !f { save() } }
                    }
                    .padding(.leading, 44)
                } else if let h = area.hint, !h.isEmpty, !area.isDone {
                    Label(h, systemImage: "text.bubble.fill").font(Typo.small).foregroundStyle(Palette.soft).padding(.leading, 44)
                }
            }
        }
        .onAppear { hint = area.hint ?? "" }
        // Zurück getippt, während die Tastatur noch offen war: der Hinweis geht trotzdem raus.
        .onDisappear { if isLead { save() } }
    }

    private func save() {
        let h = hint.trimmingCharacters(in: .whitespacesAndNewlines)
        guard h != (area.hint ?? "") else { return }
        Task { await TaskEdit.setHint(state, task: task, areaId: area.id, hint: h) }
    }
}

// MARK: - Bereich (Blatt)

struct AreaDetailSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let taskId: String
    let areaId: String
    @State private var busy = false
    @State private var hintDraft = ""
    @State private var editingHint = false
    @State private var viewer: AreaPhoto?

    private var task: SchiftaTask? { state.tasks.first { $0.id == taskId } }
    private var area: TaskArea? { task?.areaList.first { $0.id == areaId } }
    private var isLead: Bool { state.lens == .admin }

    var body: some View {
        NavigationStack {
            FootScroll {
                if let task, let area {
                    VStack(alignment: .leading, spacing: 22) {
                        VStack(alignment: .leading, spacing: 6) {
                            if let site = task.siteName { Text(site).font(.pt(15, .semibold)).foregroundStyle(Palette.soft) }
                            Text(area.label ?? T("Bereich")).sheetTitle()
                        }

                        if isLead {
                            Toggle(isOn: Binding(get: { area.isHigh }, set: { v in Task { await TaskEdit.setAreaPriority(state, task: task, areaId: area.id, high: v) } })) {
                                Label(T("Hohe Priorität – zuerst erledigen"), systemImage: "flag.fill").font(Typo.strong).foregroundStyle(Palette.ink)
                            }
                            .tint(Palette.switchOn)
                        } else if area.isHigh {
                            Label(T("Hohe Priorität – zuerst erledigen"), systemImage: "flag.fill").font(Typo.strong).foregroundStyle(Palette.live)
                        }

                        VStack(alignment: .leading, spacing: 8) {
                            label(T("Hinweis"))
                            if editingHint {
                                TextField(T("z. B. Hinten rechts besonders gründlich"), text: $hintDraft, axis: .vertical).lineLimit(2...8).fieldStyle()
                                Button { Task { await TaskEdit.setHint(state, task: task, areaId: area.id, hint: hintDraft); editingHint = false } } label: {
                                    Text(T("Speichern")).font(Typo.strong).foregroundStyle(Palette.smallKeyGlyph)
                                        .padding(.horizontal, 20).padding(.vertical, 11).background(Palette.smallKey, in: Capsule())
                                }
                                .buttonStyle(PressStyle())
                            } else if let hint = area.hint, !hint.isEmpty {
                                Text(hint).font(Typo.body).foregroundStyle(Palette.ink).textMenu(hint)
                                if isLead { Button(T("Ändern")) { hintDraft = hint; editingHint = true }.font(Typo.strong).foregroundStyle(Palette.soft) }
                            } else if isLead {
                                Button { hintDraft = ""; editingHint = true } label: {
                                    Label(T("Hinweis hinzufügen"), systemImage: "plus").font(Typo.strong).foregroundStyle(Palette.ink)
                                        .padding(.horizontal, 16).padding(.vertical, 10).background(Palette.fill, in: Capsule())
                                }
                                .buttonStyle(PressStyle())
                            } else {
                                Text(T("Kein besonderer Hinweis.")).font(Typo.body).foregroundStyle(Palette.soft)
                            }
                        }

                        VStack(alignment: .leading, spacing: 10) {
                            label(T("Bilder"))
                            if !area.photoList.isEmpty {
                                LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 10)], spacing: 10) {
                                    ForEach(area.photoList) { p in
                                        Button { viewer = p } label: { TaskThumb(photo: p, size: 104) }.buttonStyle(PressStyle()).accessibilityLabel(T("Bild ansehen"))
                                    }
                                }
                            }
                            PhotoMenu(take: { images in Task { busy = true; await TaskEdit.addPhotos(state, taskId: taskId, areaId: areaId, images: images); busy = false } }) {
                                HStack(spacing: 8) {
                                    if busy { ProgressView() } else { Image(systemName: "camera.fill") }
                                    Text(isLead ? T("Bild hinzufügen (zeigt, wie es sein soll)") : T("Foto hinzufügen"))
                                }
                                .font(Typo.strong).foregroundStyle(Palette.ink)
                                .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                            }
                            .disabled(busy)
                        }
                    }
                    .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 30)
                }
            } foot: {
                // Abgegeben oder abgenommen: hier lässt sich nichts mehr abhaken, also steht auch keine Taste da.
                if let task, let area, task.stage != .waiting, task.stage != .accepted { check(area) }
            }
            .pageBackground()
            .toolbar { HeadItem(.topBarTrailing) { Button { dismiss() } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen")) } }
            .fullScreenCover(item: $viewer) { PhotoViewer(photo: $0) }
        }
    }

    private func label(_ t: String) -> some View {
        Text(t).font(.pt(14, .heavy)).foregroundStyle(Palette.faint)
    }

    private func check(_ area: TaskArea) -> some View {
        Button { Task { await state.toggleArea(taskId: taskId, areaId: areaId) } } label: {
            Label(area.isDone ? T("Wieder öffnen") : T("Als erledigt markieren"), systemImage: area.isDone ? "arrow.uturn.backward" : "checkmark")
                .font(.pt(17, .bold)).foregroundStyle(area.isDone ? Palette.smallKeyGlyph : Palette.keyGlyph)
                .frame(maxWidth: .infinity, minHeight: 48)
                .background(area.isDone ? Palette.smallKey : Palette.key, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }
}

// MARK: - Änderungen der Leitung

@MainActor
enum TaskEdit {
    private static func areaBody(_ task: SchiftaTask, change: (inout [String: Any], TaskArea) -> Void) -> [[String: Any]] {
        task.areaList.map { a in
            var d: [String: Any] = ["id": a.id, "label": a.label ?? "", "icon": a.icon ?? "check"]
            change(&d, a)
            return d
        }
    }

    private static func send(_ state: AppState, taskId: String, body: [String: Any]) async {
        var b = body; b["id"] = taskId; b["action"] = "update"
        do {
            let res: TaskResponse = try await state.api.request("PATCH", "api/tasks", body: b)
            if let t = res.task, let i = state.tasks.firstIndex(where: { $0.id == taskId }) { state.tasks[i] = t }
        } catch { state.notice = state.handle(error) }
    }

    static func setPriority(_ state: AppState, task: SchiftaTask, high: Bool) async {
        await send(state, taskId: task.id, body: ["priority": high ? "hoch" : "normal"])
    }

    static func setPhoto(_ state: AppState, task: SchiftaTask, on: Bool) async { await send(state, taskId: task.id, body: ["needsPhoto": on]) }

    static func setAreaPriority(_ state: AppState, task: SchiftaTask, areaId: String, high: Bool) async {
        let areas = areaBody(task) { d, a in if a.id == areaId { d["priority"] = high ? "hoch" : "normal" } }
        await send(state, taskId: task.id, body: ["areas": areas])
    }

    /// Bilder an einen Bereich: von der Leitung als Vorbild, von der Kraft als Nachweis.
    static func addPhotos(_ state: AppState, taskId: String, areaId: String, images: [UIImage]) async {
        let kind = state.lens == .admin ? "soll" : "kontrolle"
        for image in images {
            guard let url = PhotoEncoder.dataURL(from: image, maxSide: 1400, quality: 0.75) else { state.notice = T("Das Foto ließ sich nicht speichern."); continue }
            do {
                let res: TaskResponse = try await state.api.request("PATCH", "api/tasks", body: [
                    "id": taskId, "action": "areaPhoto", "areaId": areaId, "photo": url, "kind": kind,
                ])
                if let t = res.task, let i = state.tasks.firstIndex(where: { $0.id == taskId }) { state.tasks[i] = t }
                Haptics.tap()
            } catch { state.notice = state.handle(error) }
        }
    }

    private static func act(_ state: AppState, taskId: String, body: [String: Any]) async -> Bool {
        var b = body; b["id"] = taskId
        do {
            let res: TaskResponse = try await state.api.request("PATCH", "api/tasks", body: b)
            if let t = res.task, let i = state.tasks.firstIndex(where: { $0.id == taskId }) { withAnimation(.schifta) { state.tasks[i] = t } }
            return true
        } catch { state.notice = state.handle(error); return false }
    }

    static func delete(_ state: AppState, id: String) async -> Bool { await act(state, taskId: id, body: ["action": "delete"]) }
    /// Problem an die Gegenseite: von der Kraft an die Leitung oder umgekehrt.
    static func report(_ state: AppState, taskId: String, text: String) async -> Bool { await act(state, taskId: taskId, body: ["action": "issue", "text": text]) }
    static func solve(_ state: AppState, taskId: String, issue: String) async { _ = await act(state, taskId: taskId, body: ["action": "resolveIssue", "issueId": issue]) }

    static func setHint(_ state: AppState, task: SchiftaTask, areaId: String, hint: String) async {
        let areas = areaBody(task) { d, a in if a.id == areaId { d["hint"] = hint } }
        await send(state, taskId: task.id, body: ["areas": areas])
    }
}
