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

    @ViewBuilder private func content(_ d: LearnResponse) -> some View {
        Card {
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(d.region.stateName).font(Typo.strong).foregroundStyle(Palette.ink)
                    Text(T("Feiertage, Pausen und Regeln gelten für %@.", d.region.countryName)).font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
                if d.canEdit == true {
                    Button { Haptics.tap(); picking = true } label: {
                        Text(T("Ändern")).font(.pt(15, .heavy)).foregroundStyle(Palette.ink).padding(.horizontal, 18).frame(minHeight: 44).background(Palette.fill, in: Capsule())
                    }.buttonStyle(PressStyle())
                }
            }
        }
        SectionTitle(text: T("Kurse")).padding(.top, 18)
        ForEach(d.courses?.items ?? []) { c in
            Button { Haptics.tap(); course = c } label: {
                Card {
                    HStack(spacing: 16) {
                        learnIcon(c.icon, 54)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(c.title).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(c.text).font(Typo.small).foregroundStyle(Palette.soft)
                            Text(d.done?.contains(c.id) == true ? T("Geschafft") : T("%d Lektionen", c.lessons.count)).font(Typo.small.weight(.bold)).foregroundStyle(Palette.ink).padding(.top, 2)
                        }.multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                    }
                }
            }.buttonStyle(PressStyle())
        }
        SectionTitle(text: T("Regeln für %@", d.region.countryName)).padding(.top, 18)
        Card(padding: 8) {
            VStack(spacing: 0) {
                ForEach(d.rules?.items ?? []) { r in
                    Button { Haptics.tap(); rule = r } label: {
                        HStack(spacing: 14) {
                            learnIcon(r.icon, 38)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(r.title).font(Typo.small).foregroundStyle(Palette.soft)
                                Text(r.value).font(Typo.strong).foregroundStyle(Palette.ink)
                            }.multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
                        }.padding(.horizontal, 12).padding(.vertical, 11).contentShape(Rectangle())
                    }.buttonStyle(PressStyle())
                }
            }
        }
        SectionTitle(text: T("Nächste Feiertage")).padding(.top, 18)
        Card {
            VStack(spacing: 14) {
                ForEach(d.holidays?.items ?? [], id: \.date) { h in
                    HStack {
                        Text(h.name).font(Typo.strong).foregroundStyle(Palette.ink)
                        Spacer(minLength: 8)
                        Text(Fmt.date(fromDayKey: h.date).map { Fmt.dayShort($0) } ?? h.date).font(Typo.body).foregroundStyle(Palette.soft)
                    }
                }
            }
        }
        SectionTitle(text: T("Gesetze zum Nachlesen")).padding(.top, 18)
        Card(padding: 8) {
            VStack(spacing: 0) {
                ForEach(d.laws?.items ?? [], id: \.url) { l in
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
        SectionTitle(text: T("Beiträge")).padding(.top, 18)
        ForEach(d.articles?.items ?? []) { a in
            if let u = absoluteURL("/blog/" + a.slug) {
                Link(destination: u) {
                    VStack(alignment: .leading, spacing: 0) {
                        Color.clear.frame(height: 170).overlay { if let img = absoluteURL(a.img) { SitePicture(url: img) { Palette.fill } } }.clipped()
                        VStack(alignment: .leading, spacing: 4) {
                            Text(a.title).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(a.text).font(Typo.small).foregroundStyle(Palette.soft)
                        }.multilineTextAlignment(.leading).padding(18)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Palette.surface).clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                }
            }
        }
        Text(T("Stand %@. Das ist eine Orientierung und ersetzt keine Rechtsberatung.", d.stand ?? "")).font(Typo.small).foregroundStyle(Palette.soft).padding(.top, 8)
    }

    private func ruleSheet(_ r: LearnResponse.Rule) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                learnIcon(r.icon, 72)
                Text(r.title).font(Typo.strong).foregroundStyle(Palette.soft)
                Text(r.value).font(Typo.largeTitle).foregroundStyle(Palette.ink)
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
                        Text(l.title).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                        ForEach(l.points, id: \.self) { p in
                            Text(p).font(.pt(18, .semibold)).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, alignment: .leading).padding(18)
                                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                        }
                        if let t = l.tip { Text(t).font(Typo.body).foregroundStyle(Palette.soft) }
                    } else if let q = question {
                        Text(T("Kurze Frage")).font(Typo.strong).foregroundStyle(Palette.soft)
                        Text(q.q).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                        ForEach(Array(q.options.enumerated()), id: \.offset) { i, o in option(q, i, o) }
                        if let pick { Text((pick == q.right ? T("Richtig.") : T("Nicht ganz.")) + " " + q.why).font(Typo.body.weight(.semibold)).foregroundStyle(Palette.ink) }
                    } else {
                        Text(course.title).font(Typo.strong).foregroundStyle(Palette.soft)
                        Text(T("Geschafft")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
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
                        Text(T("Zurück")).font(.pt(18, .heavy)).foregroundStyle(Palette.ink).padding(.horizontal, 26).frame(minHeight: 62).background(Palette.fill, in: Capsule())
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
            .foregroundStyle(right ? Palette.startGlyph : wrong ? Palette.danger : Palette.ink)
            .padding(.horizontal, 20).frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
            .background(right ? Palette.action : Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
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
