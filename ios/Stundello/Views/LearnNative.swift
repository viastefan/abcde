import SwiftUI

// MARK: - Wissen (`GET/POST /api/wissen`, Web: WissenView.tsx)

struct LearnResponse: Decodable {
    struct Region: Decodable, Hashable { var country: String; var state: String?; var countryName: String; var stateName: String }
    struct Land: Decodable, Hashable, Identifiable { var id: String; var name: String }
    struct Country: Decodable, Hashable, Identifiable { var id: String; var name: String; var states: [Land] }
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

    var body: some View {
        AreaShell(title: T("Wissen"), loaded: loaded, isEmpty: data == nil, failed: failed, icon: "i3d-wunsch", emptyTitle: T("Gerade nichts da"), emptyText: "", onRefresh: load) {
            if let d = data { content(d) }
        }
        .sheet(item: $rule) { r in ruleSheet(r).presentationDetents([.medium, .large]).schiftaSheet() }
        .sheet(isPresented: $picking, onDismiss: { Task { await load() } }) { if let d = data { RegionSheet(data: d).presentationDetents(Metrics.tall).schiftaSheet() } }
        .fullScreenCover(item: $course) { c in
            CourseRunView(course: c, again: data?.done?.contains(c.id) == true) { done in data?.done = done }.environmentObject(state)
        }
        .task { await load() }
    }

    /// Neu gesetzt (Stefan, 31.12.2026, 05:10: „Wissen viel besser darstellen, ausarbeiten"): oben, wie weit man ist und womit es
    /// weitergeht; Kurse und Feiertage zum Durchschieben; Regeln als Kacheln statt als lange Liste; Region klein beim Titel.
    @ViewBuilder private func content(_ d: LearnResponse) -> some View {
        let courses = d.courses?.items ?? []
        let done = Set(d.done ?? [])
        if !courses.isEmpty {
            progress(courses, done)
            SectionTitle(text: T("Kurse")).padding(.top, 18)
            strip { ForEach(courses) { c in courseTile(c, done.contains(c.id)) } }
        }
        let rules = d.rules?.items ?? []
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(T("Regeln für %@", d.region.countryName)).sectionHead()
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
        .padding(.top, 18)
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 10, alignment: .top), GridItem(.flexible(), spacing: 10, alignment: .top)], spacing: 10) {
            ForEach(rules) { r in
                Button { Haptics.tap(); rule = r } label: {
                    VStack(alignment: .leading, spacing: 0) {
                        learnIcon(r.icon, 34)
                        Spacer(minLength: 12)
                        Text(r.value).font(.pt(17, .bold)).foregroundStyle(Palette.ink).lineLimit(2).minimumScaleFactor(0.8)
                        Text(r.title).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).padding(.top, 1)
                    }
                    .multilineTextAlignment(.leading)
                    .padding(14).frame(maxWidth: .infinity, minHeight: 126, alignment: .leading).cardGround(22).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
        }
        let holidays = d.holidays?.items ?? []
        if !holidays.isEmpty {
            SectionTitle(text: T("Nächste Feiertage")).padding(.top, 18)
            strip {
                ForEach(holidays, id: \.date) { h in
                    let day = Fmt.date(fromDayKey: h.date)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(day.map { Fmt.dayShort($0) } ?? h.date).font(.pt(14, .semibold)).foregroundStyle(Palette.soft).lineLimit(1)
                        Spacer(minLength: 8)
                        Text(h.name).font(.pt(16, .bold)).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                    }
                    .padding(14).frame(width: 152, height: 96, alignment: .leading).cardGround(22)
                }
            }
        }
        let laws = d.laws?.items ?? []
        if !laws.isEmpty {
            SectionTitle(text: T("Gesetze zum Nachlesen")).padding(.top, 18)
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
        let articles = d.articles?.items ?? []
        if !articles.isEmpty {
            SectionTitle(text: T("Beiträge")).padding(.top, 18)
            strip {
                ForEach(articles) { a in
                    if let u = absoluteURL("/blog/" + a.slug) {
                        Link(destination: u) {
                            VStack(alignment: .leading, spacing: 0) {
                                Color.clear.frame(height: 132).overlay { if let img = absoluteURL(a.img) { SitePicture(url: img) { Palette.fill } } }.clipped()
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(a.title).font(.pt(16, .bold)).foregroundStyle(Palette.ink).lineLimit(2)
                                    Text(a.text).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2)
                                }
                                .multilineTextAlignment(.leading).padding(14).frame(maxWidth: .infinity, minHeight: 92, alignment: .topLeading)
                            }
                            .frame(width: 248)
                            .background(Palette.surface).clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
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

    /// Kopf: ein Kreis mit dem Stand und der nächste Kurs, ein Tipp startet ihn.
    private func progress(_ all: [LearnResponse.Course], _ done: Set<String>) -> some View {
        let n = all.filter { done.contains($0.id) }.count
        let next = all.first { !done.contains($0.id) }
        return Button { if let next { Haptics.tap(); course = next } } label: {
            HStack(spacing: 16) {
                ZStack {
                    Circle().stroke(Palette.ink.opacity(0.08), lineWidth: 6)
                    Circle().trim(from: 0, to: CGFloat(n) / CGFloat(max(1, all.count))).stroke(Palette.calm, style: StrokeStyle(lineWidth: 6, lineCap: .round)).rotationEffect(.degrees(-90))
                    Text(verbatim: "\(n)/\(all.count)").font(.fixed(16, .bold)).monospacedDigit().foregroundStyle(Palette.ink)
                }
                .frame(width: 64, height: 64)
                VStack(alignment: .leading, spacing: 3) {
                    Text(n == all.count ? T("Alle Kurse geschafft") : n == 0 ? T("Fang mit einem Kurs an") : T("%d von %d Kursen geschafft", n, all.count))
                        .font(.pt(19, .bold)).tracking(-0.3).foregroundStyle(Palette.ink).lineLimit(2).minimumScaleFactor(0.85)
                    if let next { Text(T("Weiter mit: %@", next.title)).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).fixedSize(horizontal: false, vertical: true) }
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if next != nil {
                    Image(systemName: "arrow.right").font(.mark(15, .bold)).foregroundStyle(Palette.ink)
                        .frame(width: 40, height: 40).background(Palette.fill, in: Circle())
                }
            }
            .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(26).environment(\.onCard, true).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(next == nil)
    }

    private func courseTile(_ c: LearnResponse.Course, _ done: Bool) -> some View {
        Button { Haptics.tap(); course = c } label: {
            VStack(alignment: .leading, spacing: 0) {
                learnIcon(c.icon, 58)
                Spacer(minLength: 10)
                Text(c.title).font(.pt(16, .bold)).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                Text(done ? T("Geschafft") : T("%d Lektionen", c.lessons.count)).font(.pt(14, .semibold)).foregroundStyle(done ? Palette.good : Palette.soft).padding(.top, 3)
            }
            .padding(16).frame(width: 158, height: 188, alignment: .leading).cardGround(26).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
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

private struct RegionSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let data: LearnResponse
    @State private var country = ""
    @State private var region = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}
    private var states: [LearnResponse.Land] { data.countries?.first { $0.id == country }?.states ?? [] }

    var body: some View {
        FormSheet(title: T("Wo arbeitet ihr?"), button: T("Übernehmen"), ready: !region.isEmpty, busy: busy, error: error, go: save) {
            WrapRow(spacing: 8) { ForEach(data.countries ?? []) { c in PickChip(c.name, on: country == c.id) { if country != c.id { country = c.id; region = "" } } } }
            WrapRow(spacing: 8) { ForEach(states) { s in PickChip(s.name, on: region == s.id) { region = s.id } } }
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
                    learnIcon(end ? "pokal" : course.icon, 84)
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
                        Text(again ? T("Wiederholen geht jederzeit.") : T("Der Kurs steht jetzt in deinem Wissen.")).font(Typo.body).foregroundStyle(Palette.soft)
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
                BigButton(title: end ? T("Fertig") : at == total - 1 ? T("Abschließen") : T("Weiter"), busy: false) { if end { dismiss() } else { step(1) } }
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
        guard at >= total else { return }
        Task {
            do { let r: Done = try await state.api.request("POST", "api/wissen", body: ["course": course.id]); if let d = r.done { onDone(d) } }
            catch { state.notice = state.handle(error) }
        }
    }
}
