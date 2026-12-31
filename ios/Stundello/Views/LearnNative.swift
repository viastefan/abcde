import SwiftUI

// MARK: - Wissen (`GET/POST /api/wissen`, Web: WissenView.tsx)

struct LearnResponse: Decodable {
    struct Region: Decodable, Hashable { var country: String; var state: String?; var countryName: String; var stateName: String }
    struct Land: Decodable, Hashable, Identifiable { var id: String; var name: String }
    struct Country: Decodable, Hashable, Identifiable { var id: String; var name: String; var stateWord: String?; var states: [Land] }
    struct Holiday: Decodable, Hashable { var date: String; var name: String }
    struct Rule: Decodable, Hashable, Identifiable { var id: String; var icon: String; var title: String; var value: String; var text: String; var source: String; var url: String }
    struct Law: Decodable, Hashable { var title: String; var text: String; var url: String }
    struct Lesson: Decodable, Hashable { var title: String; var points: [String]; var tip: String? }
    struct Question: Decodable, Hashable { var q: String; var options: [String]; var right: Int; var why: String }
    struct Course: Decodable, Hashable, Identifiable { var id: String; var title: String; var text: String; var icon: String; var tone: String; var lessons: [Lesson]; var quiz: [Question] }
    struct Article: Decodable, Hashable, Identifiable { var slug: String; var title: String; var text: String; var img: String; var id: String { slug } }
    var region: Region
    var canEdit: Bool?
    var countries: [Country]?
    var stand: String?
    var holidays: LossyList<Holiday>?
    var rules: LossyList<Rule>?
    var laws: LossyList<Law>?
    var courses: LossyList<Course>?
    var done: [String]?
    var articles: LossyList<Article>?
}

private func learnIcon(_ name: String, _ size: CGFloat) -> some View {
    Image("i3d-" + name).resizable().scaledToFit().frame(width: size, height: size).accessibilityHidden(true)
}

struct LearnNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var data: LearnResponse?
    @State private var loaded = false
    @State private var failed = false
    @State private var rule: LearnResponse.Rule?
    @State private var course: LearnResponse.Course?
    @State private var picking = false
    @State private var all = false

    var body: some View {
        AreaShell(title: T("Wissen"), loaded: loaded, isEmpty: data == nil, failed: failed, icon: "i3d-wunsch", emptyTitle: T("Gerade nichts da"), emptyText: "", onRefresh: load) {
            if let d = data { content(d) }
        }
        .sheet(item: $rule) { r in ruleSheet(r).presentationDetents([.medium, .large]).schiftaSheet() }
        .sheet(isPresented: $picking, onDismiss: { Task { await load() } }) { if let d = data { RegionSheet(data: d).presentationDetents(Metrics.tall).schiftaSheet() } }
        .sheet(isPresented: $all) { if let d = data { CourseList(courses: d.courses?.items ?? [], done: Set(d.done ?? [])) { c in all = false; DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { course = c } }.presentationDetents(Metrics.tall).schiftaSheet() } }
        .fullScreenCover(item: $course) { c in
            CourseRunView(course: c, again: data?.done?.contains(c.id) == true) { done in data?.done = done }.environmentObject(state)
        }
        .task { await load() }
    }

    /// Aufbau wie „Discover" in der Developer-App von Apple (Stefan, 31.12.2026, 11:08: „Lass so wie hier die Wissens-Seite aussehen"):
    /// eine große Bildkarte mit dem nächsten Kurs, darunter Reihen mit fetter Überschrift und breiten Bildern zum Durchschieben.
    @ViewBuilder private func content(_ d: LearnResponse) -> some View {
        let courses = d.courses?.items ?? []
        let done = Set(d.done ?? [])
        if !courses.isEmpty {
            hero(courses, done)
            head(T("Kurse")) { all = true }
            strip { ForEach(courses) { c in Button { Haptics.tap(); course = c } label: { CourseTile(course: c, done: done.contains(c.id)).frame(width: 268) }.buttonStyle(PressStyle()) } }
        }
        let articles = d.articles?.items ?? []
        if !articles.isEmpty {
            head(T("Beiträge"))
            strip {
                ForEach(articles) { a in
                    if let u = absoluteURL("/blog/" + a.slug) {
                        Link(destination: u) {
                            VStack(alignment: .leading, spacing: 0) {
                                Color.clear.frame(width: 268, height: 151).overlay { if let img = absoluteURL(a.img) { SitePicture(url: img) { Palette.fill } } }.clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                                under(a.title, a.text)
                            }
                            .frame(width: 268, alignment: .leading)
                        }
                    }
                }
            }
        }
        let rules = d.rules?.items ?? []
        if !rules.isEmpty {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(T("Regeln für %@", d.region.countryName)).font(.pt(22, .bold)).tracking(-0.5).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85).accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                if d.canEdit == true {
                    Button { Haptics.tap(); picking = true } label: {
                        HStack(spacing: 5) {
                            Text(d.region.stateName).lineLimit(1)
                            Image(systemName: "chevron.down").font(.mark(10, .bold))
                        }
                        .font(.pt(14, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 12).frame(minHeight: 32).background(Palette.fill, in: Capsule())
                        .frame(minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Region ändern"))
                } else {
                    Text(d.region.stateName).font(.pt(14, .semibold)).foregroundStyle(Palette.soft).lineLimit(1)
                }
            }
            .padding(.top, 26)
            // Je drei untereinander, zum Weiterschieben, wie die Listen im App Store.
            strip {
                LazyHGrid(rows: Array(repeating: GridItem(.fixed(76), spacing: 10), count: min(3, rules.count)), spacing: 10) {
                    ForEach(rules) { r in
                        Button { Haptics.tap(); rule = r } label: {
                            HStack(spacing: 14) {
                                learnIcon(r.icon, 40)
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(r.value).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink)
                                    Text(r.title).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                                }
                                .lineLimit(1).minimumScaleFactor(0.8)
                                Spacer(minLength: 0)
                            }
                            .padding(.horizontal, 14).frame(width: 300, height: 76).cardGround(22).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
            }
        }
        let holidays = d.holidays?.items ?? []
        if !holidays.isEmpty {
            head(T("Nächste Feiertage"))
            strip {
                ForEach(holidays, id: \.date) { h in
                    let day = Fmt.date(fromDayKey: h.date)
                    HStack(spacing: 14) {
                        VStack(spacing: -2) {
                            Text(day.map { String(Calendar.current.component(.day, from: $0)) } ?? "").font(.fixed(24, .bold)).foregroundStyle(Palette.ink)
                            Text(day.map { $0.formatted(.dateTime.month(.abbreviated).locale(Locale(identifier: L10n.shared.localeIdentifier))) } ?? "").font(.fixed(14, .semibold)).foregroundStyle(Palette.soft)
                        }
                        .frame(width: 44)
                        Text(h.name).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 14).frame(width: 220, height: 76).cardGround(22)
                    .accessibilityElement(children: .combine)
                }
            }
        }
        let laws = d.laws?.items ?? []
        if !laws.isEmpty {
            head(T("Gesetze zum Nachlesen"))
            Card(padding: 8) {
                VStack(spacing: 0) {
                    ForEach(laws, id: \.url) { l in
                        if let u = URL(string: l.url) {
                            Link(destination: u) {
                                HStack(spacing: 12) {
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(l.title).font(Typo.strong).foregroundStyle(Palette.ink)
                                        Text(l.text).font(Typo.small).foregroundStyle(Palette.soft)
                                    }.multilineTextAlignment(.leading)
                                    Spacer(minLength: 0)
                                    Image(systemName: "arrow.up.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
                                }.padding(.horizontal, 12).padding(.vertical, 11).contentShape(Rectangle())
                            }
                        }
                    }
                }
            }
        }
        Text(T("Stand %@. Das ist eine Orientierung und ersetzt keine Rechtsberatung.", d.stand ?? "")).font(Typo.small).foregroundStyle(Palette.soft).padding(.top, 8)
    }

    /// Eine Reihe zum Durchschieben, die bis an den Bildschirmrand läuft.
    private func strip<C: View>(@ViewBuilder _ items: () -> C) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: 10) { items() }.padding(.horizontal, Metrics.pagePadding)
        }
        .scrollClipDisabled()
        .padding(.horizontal, -Metrics.pagePadding)
    }

    /// Fette Überschrift; mit Ziel steht ein Pfeil daneben, wie bei Apple.
    private func head(_ title: String, go: (() -> Void)? = nil) -> some View {
        Button { Haptics.tap(); go?() } label: {
            HStack(spacing: 5) {
                Text(title).font(.pt(22, .bold)).tracking(-0.5).foregroundStyle(Palette.ink)
                if go != nil { Image(systemName: "chevron.right").font(.mark(15, .bold)).foregroundStyle(Palette.faint) }
            }
            .frame(minHeight: 36).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(go == nil).padding(.top, 22).accessibilityAddTraits(.isHeader)
    }

    private func under(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink)
            Text(text).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
        }
        .lineLimit(2).multilineTextAlignment(.leading).padding(.top, 10).padding(.trailing, 6).frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Die große Bildkarte: der nächste Kurs, unten auf weichem Glas der Titel. Ist alles geschafft, zeigt sie den letzten.
    private func hero(_ all: [LearnResponse.Course], _ done: Set<String>) -> some View {
        let n = all.filter { done.contains($0.id) }.count
        let c = all.first { !done.contains($0.id) } ?? all[all.count - 1]
        return Button { Haptics.tap(); course = c } label: {
            Color.clear.frame(height: 372)
                .overlay { CoursePicture(course: c) }
                .overlay(alignment: .bottom) {
                    // Das Bild läuft nach unten weich ins Glas, ohne Kante.
                    Rectangle().fill(.ultraThinMaterial).environment(\.colorScheme, .dark).frame(height: 190)
                        .overlay { LinearGradient(colors: [.black.opacity(0), .black.opacity(0.42)], startPoint: .top, endPoint: .bottom) }
                        .mask { LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.5), .init(color: .black, location: 1)], startPoint: .top, endPoint: .bottom) }
                }
                .overlay(alignment: .bottomLeading) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(n == all.count ? T("Alle Kurse geschafft") : n == 0 ? T("Fang mit einem Kurs an") : T("%d von %d Kursen geschafft", n, all.count)).font(.pt(14, .semibold)).opacity(0.86)
                        Text(c.title).font(.pt(28, .bold)).tracking(-0.7).lineLimit(2).minimumScaleFactor(0.85)
                        Text(c.text).font(.pt(17, .medium)).opacity(0.9).lineLimit(2)
                    }
                    .multilineTextAlignment(.leading).foregroundStyle(.white).padding(22)
                }
                .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous)).contentShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .combine)
    }

    private func ruleSheet(_ r: LearnResponse.Rule) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                learnIcon(r.icon, 72)
                Text(r.title).font(Typo.strong).foregroundStyle(Palette.soft)
                Text(r.value).sheetTitle()
                Text(r.text).font(Typo.body).foregroundStyle(Palette.ink)
                if let u = URL(string: r.url) { Link(T("Quelle: %@", r.source), destination: u).font(Typo.strong).foregroundStyle(Palette.link).padding(.top, 6) }
            }.frame(maxWidth: .infinity, alignment: .leading).padding(24).padding(.top, 8)
        }.pageBackground()
    }

    private func load() async {
        do { let r: LearnResponse = try await state.api.get("api/wissen", cacheKey: "wissen"); withAnimation(.schifta) { data = r }; failed = false }
        catch {
            if data == nil { data = state.api.cached(LearnResponse.self, key: "wissen") }
            failed = data == nil && !(error is CancellationError)
            state.handle(error)
        }
        loaded = true
    }
}

/// Das Bild eines Kurses liegt in der App, damit nichts nachlädt. Neue Kurse ohne Bild bekommen ihr Zeichen groß auf Blau.
private struct CoursePicture: View {
    let course: LearnResponse.Course
    var body: some View {
        if UIImage(named: "kurs-" + course.id) != nil {
            Image("kurs-" + course.id).resizable().scaledToFill().accessibilityHidden(true)
        } else {
            ZStack {
                LinearGradient(colors: [Color(light: 0xCFE2FB, dark: 0x16324F), Color(light: 0x8FBDF7, dark: 0x1D4C86)], startPoint: .topLeading, endPoint: .bottomTrailing)
                learnIcon(course.icon, 92)
            }
        }
    }
}

/// Breites Bild mit kleinem Schild, darunter Titel und Satz.
private struct CourseTile: View {
    let course: LearnResponse.Course
    let done: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Color.clear.aspectRatio(16 / 9, contentMode: .fit)
                .overlay { CoursePicture(course: course) }
                .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(alignment: .bottomTrailing) {
                    HStack(spacing: 5) {
                        if done { Image(systemName: "checkmark").font(.mark(11, .bold)) }
                        Text(done ? T("Geschafft") : course.lessons.count == 1 ? T("1 Lektion") : T("%d Lektionen", course.lessons.count))
                    }
                    .font(.pt(14, .semibold)).foregroundStyle(.white).padding(.horizontal, 10).frame(height: 26)
                    .background(.ultraThinMaterial, in: Capsule()).environment(\.colorScheme, .dark).padding(10)
                }
            VStack(alignment: .leading, spacing: 2) {
                Text(course.title).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink)
                Text(course.text).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            }
            .lineLimit(2).multilineTextAlignment(.leading).padding(.top, 10).padding(.trailing, 6)
        }
        .frame(maxWidth: .infinity, alignment: .topLeading).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

private struct CourseList: View {
    let courses: [LearnResponse.Course]
    let done: Set<String>
    let open: (LearnResponse.Course) -> Void
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                Text(T("Kurse")).sheetTitle()
                ForEach(courses) { c in Button { Haptics.tap(); open(c) } label: { CourseTile(course: c, done: done.contains(c.id)) }.buttonStyle(PressStyle()) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 26).padding(.bottom, 32)
        }
        .sheetGround()
    }
}

private struct RegionSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let data: LearnResponse
    @State private var country = ""
    @State private var region = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}
    private var lands: [RegionLand] {
        (data.countries ?? []).map { c in RegionLand(id: c.id, name: c.name, word: c.stateWord ?? (c.id == "CH" ? T("Kanton") : T("Bundesland")), states: c.states.map { .init(id: $0.id, name: $0.name) }) }
    }

    var body: some View {
        FormSheet(title: T("Wo arbeitet ihr?"), button: T("Übernehmen"), ready: !region.isEmpty, busy: busy, error: error, go: save) {
            if !country.isEmpty { RegionWheel(lands: lands, country: $country, region: $region) }
        }
        .onAppear { country = data.region.country; region = data.region.state ?? "" }
    }
    private func save() {
        guard !busy else { return }
        busy = true; error = nil
        let body: [String: Any] = ["country": country, "state": region]
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("PATCH", "api/region", body: body); Haptics.notify(.success); dismiss() }
            catch { self.error = state.handle(error) }
        }
    }
}

/// Ein Kurs: Lektion für Lektion, am Ende ein paar Fragen.
private struct CourseRunView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let course: LearnResponse.Course
    let again: Bool
    let onDone: ([String]) -> Void
    @State private var at = 0
    @State private var pick: Int?
    /// Der Stand am Ende: erst wenn der Server ihn hat, gilt der Kurs als geschafft.
    @State private var saving = false
    @State private var problem: String?
    private struct Done: Decodable { var done: [String]? }

    private var total: Int { course.lessons.count + course.quiz.count }
    private var lesson: LearnResponse.Lesson? { at < course.lessons.count ? course.lessons[at] : nil }
    private var question: LearnResponse.Question? { let i = at - course.lessons.count; return i >= 0 && i < course.quiz.count ? course.quiz[i] : nil }
    private var end: Bool { at >= total }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                HStack(spacing: 5) {
                    ForEach(0..<max(total, 1), id: \.self) { i in Capsule().fill(i <= at ? Palette.ink : Palette.fill).frame(height: 6) }
                }
                .accessibilityElement().accessibilityLabel(T("Schritt %1$d von %2$d", min(at + 1, total), total))
                Button { dismiss() } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen"))
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 12)
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if end || question != nil { learnIcon(end ? "pokal" : course.icon, 84) }
                    else if at == 0 { Color.clear.frame(height: 190).overlay { CoursePicture(course: course) }.clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous)) }
                    if let l = lesson {
                        Text(course.title).font(Typo.strong).foregroundStyle(Palette.soft)
                        Text(l.title).sheetTitle()
                        ForEach(l.points, id: \.self) { p in
                            Text(p).font(.pt(18, .semibold)).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, alignment: .leading).padding(18)
                                .cardGround(26)
                        }
                        if let t = l.tip { Text(t).font(Typo.body).foregroundStyle(Palette.soft) }
                    } else if let q = question {
                        Text(T("Kurze Frage")).font(Typo.strong).foregroundStyle(Palette.soft)
                        Text(q.q).sheetTitle()
                        ForEach(Array(q.options.enumerated()), id: \.offset) { i, o in option(q, i, o) }
                        if let pick { Text((pick == q.right ? T("Richtig.") : T("Nicht ganz.")) + " " + q.why).font(.pt(17, .semibold)).foregroundStyle(Palette.ink) }
                    } else {
                        Text(course.title).font(Typo.strong).foregroundStyle(Palette.soft)
                        Text(T("Geschafft")).sheetTitle()
                        if let problem {
                            Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                                .frame(maxWidth: .infinity, alignment: .leading).padding(16).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        } else {
                            Text(again ? T("Wiederholen geht jederzeit.") : T("Der Kurs steht jetzt in deinem Wissen.")).font(Typo.body).foregroundStyle(Palette.soft)
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 24).padding(.vertical, 28)
                .id(at).transition(.opacity)
            }
            HStack(spacing: 10) {
                if at > 0, !end {
                    Button { step(-1) } label: {
                        Text(T("Zurück")).font(.pt(18, .heavy)).foregroundStyle(Palette.ink).padding(.horizontal, 26).frame(minHeight: 48).background(Palette.fill, in: Capsule())
                    }.buttonStyle(PressStyle())
                }
                BigButton(title: end ? (problem == nil ? T("Fertig") : T("Noch einmal")) : at == total - 1 ? T("Abschließen") : T("Weiter"), busy: saving) {
                    if !end { step(1) } else if problem != nil { finish() } else { dismiss() }
                }
                    .disabled(question != nil && pick == nil)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 12)
        }
        .background(Palette.paper.ignoresSafeArea())
    }

    private func option(_ q: LearnResponse.Question, _ i: Int, _ o: String) -> some View {
        let right = pick != nil && i == q.right
        let wrong = pick == i && i != q.right
        return Button { Haptics.notify(i == q.right ? .success : .error); withAnimation(.schifta) { pick = i } } label: {
            HStack {
                Text(o).font(Typo.strong).multilineTextAlignment(.leading)
                Spacer(minLength: 8)
                if right { Image(systemName: "checkmark").font(.mark(16, .heavy)) } else if wrong { Image(systemName: "xmark").font(.mark(16, .heavy)) }
            }
            .foregroundStyle(right ? Palette.pickedInk : wrong ? Palette.danger : Palette.ink)
            .padding(.horizontal, 20).frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
            .background(right ? Palette.picked : Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        }
        .buttonStyle(PressStyle()).disabled(pick != nil)
    }

    private func step(_ n: Int) {
        Haptics.tap()
        withAnimation(.schifta) { pick = nil; at = max(0, at + n) }
        if at >= total { finish() }
    }

    private func finish() {
        guard !saving else { return }
        saving = true
        Task {
            defer { saving = false }
            do {
                let r: Done = try await state.api.request("POST", "api/wissen", body: ["course": course.id])
                if let d = r.done { onDone(d) }
                withAnimation(.schifta) { problem = nil }
                Haptics.notify(.success)
            } catch {
                // Die Meldung der App steht unter diesem Fenster, darum hier selbst.
                let text = state.handle(error)
                withAnimation(.schifta) { problem = text.isEmpty ? T("Hat nicht geklappt. Tippe noch einmal.") : text }
            }
        }
    }
}
