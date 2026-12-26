import SwiftUI

// MARK: - Ein Auftrag im Ganzen

struct GigSheet: View {
    @EnvironmentObject private var state: AppState
    let gig: MarketGig
    @ObservedObject var model: MarketModel
    let onProfile: () -> Void
    let onPass: () -> Void
    @State private var confirm = false
    @State private var asTeam = false
    @State private var sure = false

    private var won: Bool { model.won == gig.id }
    private var isLead: Bool { gig.bookings != nil }
    private var booking: MarketBooking? { gig.mine.flatMap { $0.isOn ? $0 : nil } }
    private var me: String { model.data?.myEmail ?? "" }
    private var team: MarketTeam? {
        guard let t = model.data?.team, t.owner == me, t.people.count > 1, gig.spots - gig.taken >= t.people.count else { return nil }
        return t
    }
    private func act(_ body: [String: Any]) {
        var b = body
        b["id"] = gig.id
        Task { await model.call(state, b) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                head
                facts
                if let m = gig.match, booking == nil, gig.state == "offen" { MatchWhy(match: m) }
                if let n = gig.note, !n.isEmpty {
                    Text(n).font(Typo.body).foregroundStyle(Palette.ink).padding(16).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
                }
                if let e = model.error { Text(e).font(Typo.strong).foregroundStyle(Palette.danger) }
                if isLead { lead } else if let b = booking { mine(b) } else if gig.state == "offen" { take }
                // Hier treffen sich Fremde: die andere Seite lässt sich immer melden und blockieren.
                if !isLead { MarketSafety(gigId: gig.id, name: gig.company.name, email: nil, model: model).padding(.top, 6) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 30).padding(.bottom, 40)
        }
        .scrollDismissesKeyboard(.interactively)
        .pageBackground()
        .animation(.spring(response: 0.5, dampingFraction: 0.75), value: won)
    }

    private var head: some View {
        VStack(alignment: .leading, spacing: 2) {
            if won {
                Image(systemName: "checkmark").font(.fixed(38, .heavy)).foregroundStyle(.white)
                    .frame(width: 84, height: 84).background(Color(hex: 0x41556A), in: Circle()).padding(.bottom, 12)
                    .transition(.scale(scale: 0.2).combined(with: .opacity))
                Text(T("Du hast den Auftrag")).font(.pt(30, .heavy)).tracking(-1).foregroundStyle(Palette.ink)
            } else {
                Text(gig.name).font(.pt(18, .heavy)).foregroundStyle(gig.color)
            }
            Text(MarketKind.eur(gig.total)).font(.pt(64, .heavy)).tracking(-3.4).monospacedDigit().foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
            Text(gig.pay.type == "fest" ? T("je Person, Festpreis") : T("je Person, %@ je Stunde", MarketKind.eur(gig.pay.amount))).font(Typo.body).foregroundStyle(Palette.soft)
        }
    }

    private var whereText: String {
        if let a = gig.address { return [gig.site, a].compactMap { $0 }.joined(separator: ", ") }
        let town = [gig.zip ?? "", gig.city].filter { !$0.isEmpty }.joined(separator: " ")
        return gig.km.map { "\(town), \($0) km" } ?? town
    }
    private var firm: String {
        guard let s = gig.company.stars else { return gig.company.name }
        let stars: String = String(format: "%.1f", s).replacingOccurrences(of: ".", with: ",")
        return "\(gig.company.name), ★ \(stars)"
    }
    private var facts: some View {
        VStack(spacing: 0) {
            fact(T("Wann"), "\(MarketKind.day(gig.date)), \(gig.start) \(T("bis")) \(gig.end)")
            if let a = gig.address, let url = URL(string: "maps://?q=" + (a.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")) {
                Link(destination: url) { fact(T("Wo"), whereText, link: true) }
            } else { fact(T("Wo"), whereText) }
            fact(T("Plätze"), T("%d von %d frei", gig.spots - gig.taken, gig.spots))
            fact(T("Material"), gig.material == false ? T("Bitte mitbringen") : T("Ist vor Ort"))
            if !isLead { fact(T("Von"), firm) }
        }
    }
    private func fact(_ k: String, _ v: String, link: Bool = false) -> some View {
        VStack(spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 18) {
                Text(k).font(Typo.body).foregroundStyle(Palette.soft)
                Spacer(minLength: 0)
                Text(v).font(Typo.strong).foregroundStyle(link ? Color(hex: 0x4B627A) : Palette.ink).multilineTextAlignment(.trailing)
            }
            .padding(.vertical, 13)
        }
    }

    @ViewBuilder private var take: some View {
        if gig.address == nil { Text(T("Die genaue Adresse siehst du nach der Zusage.")).font(Typo.body).foregroundStyle(Palette.soft) }
        if model.data?.me == nil {
            BigButton(title: T("Profil anlegen und annehmen"), busy: false, go: onProfile)
            Text(T("Dauert eine Minute.")).font(Typo.small).foregroundStyle(Palette.soft).frame(maxWidth: .infinity)
        } else {
            if let team {
                PairSwitch(left: T("Allein"), right: "\(team.name) (\(team.people.count))", isRight: $asTeam)
            }
            if model.data?.pass?.ok != true {
                BigButton(title: T("Freischalten und annehmen"), busy: false, go: onPass)
                small(T("Einmal Gewerbe und Steuernummer angeben, danach reicht ein Tipp."))
            } else if confirm {
                VStack(alignment: .leading, spacing: 10) {
                    Text(T("Kurz bestätigen")).font(Typo.section).foregroundStyle(Palette.ink)
                    PassTick(text: T("Ich nehme diesen Auftrag als selbstständiges Unternehmen an, zu Zeit, Ort und Preis wie angegeben."), on: true)
                    PassTick(text: T("Ich führe ihn eigenverantwortlich aus und stelle dem Betrieb selbst eine Rechnung."), on: true)
                    BigButton(title: gig.mode == "sofort" ? T("Verbindlich annehmen") : T("Verbindlich anfragen"), busy: model.busy) {
                        Haptics.firm()
                        act(["action": "take", "asTeam": asTeam && team != nil, "agree": true])
                    }
                    .padding(.top, 6)
                }
                .transition(.opacity)
            } else {
                BigButton(title: gig.mode == "sofort" ? T("Auftrag annehmen") : T("Anfragen"), busy: false) { Haptics.tap(); withAnimation(.soft) { confirm = true } }
                small(gig.mode == "sofort" ? T("Du bist sofort fest dabei.") : T("%@ entscheidet und sagt dir Bescheid.", gig.company.name))
            }
        }
    }

    private func small(_ t: String) -> some View {
        Text(t).font(Typo.small).foregroundStyle(Palette.soft).multilineTextAlignment(.center).frame(maxWidth: .infinity)
    }

    @ViewBuilder private func mine(_ b: MarketBooking) -> some View {
        if b.deal == true { DealLink(gigId: gig.id, email: nil) }
        if b.status == "angefragt" { Text(T("Wartet auf Antwort von %@.", gig.company.name)).font(Typo.body).foregroundStyle(Palette.soft) }
        GigTalk(gig: gig, booking: b, isLead: false, me: me, model: model)
        if gig.isLive && b.person.email == me { away(T("Doch nicht"), T("Wirklich absagen?")) { act(["action": "leave"]) } }
    }

    @ViewBuilder private var lead: some View {
        let all = (gig.bookings ?? []).sorted { a, b in
            let x = a.status == "angefragt" ? 0 : 1, y = b.status == "angefragt" ? 0 : 1
            return x == y ? (a.match?.score ?? 0) > (b.match?.score ?? 0) : x < y
        }
        if all.isEmpty && gig.isLive { Text(T("Noch hat sich niemand gemeldet. Du bekommst sofort Bescheid.")).font(Typo.body).foregroundStyle(Palette.soft) }
        ForEach(all) { b in applicant(b) }
        if gig.isLive { away(T("Auftrag absagen"), T("Wirklich absagen? Alle bekommen Bescheid.")) { act(["action": "cancel"]) } }
    }

    private func line(_ p: MarketPerson) -> String {
        let n = p.jobs ?? 0
        return [n == 1 ? T("1 Auftrag") : T("%d Aufträge", n), p.city ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
    }
    private func applicant(_ b: MarketBooking) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 13) {
                Avatar(name: b.person.name, size: 56, email: b.person.email, url: b.person.avatarUrl)
                VStack(alignment: .leading, spacing: 2) {
                    Text(b.team?.name ?? b.person.name).font(.pt(19, .heavy)).foregroundStyle(Palette.ink)
                    HStack(spacing: 7) {
                        if let s = b.person.stars { StarText(value: s) }
                        Text(line(b.person)).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                }
                Spacer(minLength: 0)
                if b.status != "angefragt" {
                    let ok = b.status == "bestaetigt"
                    let c = ok ? Color(hex: 0x41556A) : Palette.soft
                    Text(ok ? T("Kommt") : T("Abgesagt")).font(.pt(14, .bold)).foregroundStyle(c).padding(.horizontal, 11).padding(.vertical, 5).background(c.opacity(0.15), in: Capsule())
                }
            }
            if let t = b.team { Text(t.people.map(\.name).joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft) }
            if b.status == "angefragt", let m = b.match { MatchWhy(match: m, plain: true) }
            if b.person.checked == true { Label(T("Gewerbe und Versicherung angegeben"), systemImage: "checkmark.seal.fill").font(.pt(15, .semibold)).foregroundStyle(Color(hex: 0x41556A)) }
            if b.deal == true { DealLink(gigId: gig.id, email: b.person.email) }
            SkillTags(person: b.person)
            if let a = b.person.about, !a.isEmpty { Text(a).font(Typo.body).foregroundStyle(Palette.ink) }
            if b.status == "angefragt" && gig.isLive {
                HStack(spacing: 8) {
                    half(T("Zusagen"), filled: true) { act(["action": "decide", "email": b.person.email, "yes": true]) }
                    half(T("Ablehnen"), filled: false) { act(["action": "decide", "email": b.person.email, "yes": false]) }
                }
            }
            if b.isOn { GigTalk(gig: gig, booking: b, isLead: true, me: me, model: model) }
            MarketSafety(gigId: gig.id, name: b.person.name, email: b.person.email, model: model)
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
        .opacity(b.status == "abgelehnt" ? 0.55 : 1)
    }
    private func half(_ t: String, filled: Bool, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Text(t).font(.pt(16, .heavy)).foregroundStyle(filled ? Palette.startGlyph : Palette.ink)
                .frame(maxWidth: .infinity, minHeight: 48).background(filled ? Palette.action : Palette.lift, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(model.busy)
    }
    private func away(_ t: String, _ really: String, _ go: @escaping () -> Void) -> some View {
        Button { if sure { go() } else { Haptics.tap(); withAnimation(.schifta) { sure = true } } } label: {
            Text(sure ? really : t).font(.pt(16, .bold)).foregroundStyle(Palette.danger).multilineTextAlignment(.center).frame(maxWidth: .infinity, minHeight: 50).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(model.busy)
    }
}

/// Melden und blockieren im Marktplatz (26.12.2026), wie `Safety` im Web. Meldungen gehen an das Stundello-Team, nie an die
/// gemeldete Seite. Blockieren wirkt in beide Richtungen.
struct MarketSafety: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let gigId: String
    let name: String
    /// Leitung: wen es betrifft. Sonst ist es der Betrieb des Auftrags.
    let email: String?
    @ObservedObject var model: MarketModel
    @State private var asking = false
    @State private var blocking = false
    @State private var thanks = false

    var body: some View {
        Group {
            if thanks {
                Text(T("Danke. Wir sehen es uns an.")).font(Typo.small).foregroundStyle(Palette.soft)
            } else {
                HStack(spacing: 22) {
                    link(T("Melden")) { asking = true }
                    link(T("Blockieren")) { blocking = true }
                }
            }
        }
        .frame(maxWidth: .infinity)
        .confirmationDialog(T("Was stimmt nicht?"), isPresented: $asking, titleVisibility: .visible) {
            ForEach(ChatSafety.reasons, id: \.self) { r in Button(ChatSafety.reason(r)) { send(["action": "report", "reason": r]) { withAnimation(.schifta) { thanks = true } } } }
            Button(T("Abbrechen"), role: .cancel) {}
        }
        .confirmationDialog(T("%@ blockieren?", name), isPresented: $blocking, titleVisibility: .visible) {
            Button(T("Blockieren"), role: .destructive) { send(["action": "block"]) { dismiss() } }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Ihr seht euch im Marktplatz nicht mehr und könnt euch nicht mehr schreiben.")) }
    }

    private func link(_ t: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Text(t).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(model.busy)
    }
    private func send(_ body: [String: Any], _ done: @escaping () -> Void) {
        var b = body
        b["id"] = gigId
        if let email { b["email"] = email }
        let out = b
        Task { if await model.call(state, out) { Haptics.notify(.success); done() } }
    }
}

/// Die eine große Taste eines Fensters.
struct BigButton: View {
    let title: String
    let busy: Bool
    let go: () -> Void
    @Environment(\.isEnabled) private var isOn
    var body: some View {
        Button(action: go) {
            Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(title) } }
                // Noch nicht bereit: ruhig grau, aber lesbar.
                .font(.pt(18, .heavy)).foregroundStyle(isOn || busy ? Palette.keyGlyph : Palette.soft)
                .frame(maxWidth: .infinity, minHeight: 48).background(isOn || busy ? Palette.key : AnyShapeStyle(Palette.fill), in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(busy)
    }
}

struct PairSwitch: View {
    let left: String
    let right: String
    @Binding var isRight: Bool
    var body: some View {
        HStack(spacing: 2) { side(left, false); side(right, true) }
            .padding(4).background(Palette.fill, in: Capsule())
    }
    private func side(_ t: String, _ v: Bool) -> some View {
        let on = isRight == v
        return Button { Haptics.select(); withAnimation(.schifta) { isRight = v } } label: {
            Text(t).font(.pt(16, .bold)).lineLimit(1).minimumScaleFactor(0.92).foregroundStyle(on ? Palette.ink : Palette.soft)
                .frame(maxWidth: .infinity, minHeight: 44)
                .background { if on { Capsule().fill(Palette.lift).shadow(color: .black.opacity(0.06), radius: 5, y: 2) } }
                .contentShape(Capsule())
        }
        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }
}

// MARK: - Nachrichten und Sterne

struct GigTalk: View {
    @EnvironmentObject private var state: AppState
    let gig: MarketGig
    let booking: MarketBooking
    let isLead: Bool
    let me: String
    @ObservedObject var model: MarketModel
    @State private var text = ""

    private var given: MarketRating? { isLead ? booking.forWorker : booking.forLead }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if gig.state == "vorbei" && booking.status == "bestaetigt" { rate }
            ForEach(Array((booking.messages ?? []).suffix(30).enumerated()), id: \.offset) { _, m in bubble(m) }
            if gig.state != "abgesagt" { composer }
        }
    }
    private func bubble(_ m: MarketMessage) -> some View {
        let mine = m.by == me
        return HStack {
            if mine { Spacer(minLength: 50) }
            Text(m.text).font(Typo.body).foregroundStyle(mine ? Palette.startGlyph : Palette.ink)
                .padding(.horizontal, 15).padding(.vertical, 11)
                .background(mine ? Palette.action : Palette.fill, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
            if !mine { Spacer(minLength: 50) }
        }
    }
    private var composer: some View {
        HStack(spacing: 6) {
            TextField(T("Nachricht schreiben"), text: $text, axis: .vertical).lineLimit(1...4).font(Typo.body).foregroundStyle(Palette.ink)
            Button {
                let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !t.isEmpty else { return }
                text = ""
                Task { if !(await model.call(state, ["action": "write", "id": gig.id, "email": booking.person.email, "text": t])) { text = t } }
            } label: {
                Image(systemName: "arrow.up").font(.mark(17, .heavy)).foregroundStyle(text.isEmpty ? Palette.ink : Palette.sendGlyph).frame(width: 44, height: 44).background(text.isEmpty ? Palette.ink.opacity(0.07) : Palette.send, in: Circle())
            }
            .buttonStyle(PressStyle()).opacity(text.isEmpty ? 0.5 : 1).accessibilityLabel(T("Senden"))
        }
        .padding(.leading, 18).padding(5)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
    }
    private var rate: some View {
        VStack(spacing: 8) {
            Text(given != nil ? T("Danke für deine Bewertung.") : isLead ? T("Wie war %@?", booking.person.name.components(separatedBy: " ").first ?? "") : T("Wie war es bei %@?", gig.company.name))
                .font(.pt(18, .heavy)).foregroundStyle(Palette.ink).multilineTextAlignment(.center)
            HStack(spacing: 6) {
                ForEach(1...5, id: \.self) { n in
                    Button { Haptics.notify(.success); Task { await model.call(state, ["action": "rate", "id": gig.id, "email": booking.person.email, "stars": n]) } } label: {
                        Image(systemName: "star.fill").font(.mark(32, .bold)).foregroundStyle(n <= (given?.stars ?? 0) ? Color(hex: 0xE8A31B) : Palette.ink.opacity(0.14)).frame(width: 46, height: 46)
                    }
                    .buttonStyle(PressStyle()).disabled(given != nil || model.busy).accessibilityLabel(T("%d Sterne", n))
                }
            }
        }
        .padding(16).frame(maxWidth: .infinity)
        .background(Color(hex: 0xE8A31B).opacity(0.13), in: RoundedRectangle(cornerRadius: 30, style: .continuous))
    }
}

// MARK: - Ort suchen

struct MarketPlacePick: Equatable { var zip: String; var city: String }

struct MarketPlaceField: View {
    @EnvironmentObject private var state: AppState
    @Binding var place: MarketPlacePick?
    @State private var q = ""
    @State private var hits: [Hit] = []
    private struct Hit: Decodable, Identifiable { var zip: String; var city: String; var state: String?; var id: String { zip + city } }
    private struct Res: Decodable { var places: [Hit] }

    var body: some View {
        if let p = place {
            Button { withAnimation(.schifta) { place = nil } } label: {
                HStack(alignment: .firstTextBaseline, spacing: 9) {
                    Text(p.city).font(.pt(19, .heavy)).foregroundStyle(Palette.ink)
                    Text(p.zip).font(Typo.body).foregroundStyle(Palette.soft)
                    Spacer(minLength: 0)
                    Text(T("Ändern")).font(Typo.strong).foregroundStyle(Palette.link)
                }
                .padding(.horizontal, 18).frame(minHeight: 58).background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
            }
            .buttonStyle(PressStyle())
        } else {
            VStack(spacing: 6) {
                TextField(T("Postleitzahl oder Ort"), text: $q).textContentType(.postalCode).autocorrectionDisabled().fieldStyle()
                ForEach(hits) { h in
                    Button { Haptics.select(); withAnimation(.schifta) { place = MarketPlacePick(zip: h.zip, city: h.city); q = ""; hits = [] } } label: {
                        HStack(spacing: 10) {
                            Text(h.city).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text([h.zip, h.state ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft)
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, 18).frame(minHeight: 52).background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous)).environment(\.onCard, true)
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .task(id: q) {
                guard q.trimmingCharacters(in: .whitespaces).count >= 2 else { hits = []; return }
                try? await Task.sleep(for: .milliseconds(200))
                if Task.isCancelled { return }
                if let r: Res = try? await state.api.get("api/market", query: ["places": q]) { hits = r.places }
            }
        }
    }
}

// MARK: - Profil und Team

struct MarketProfileSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var model: MarketModel
    var onPass: () -> Void = {}
    var onSaved: () -> Void = {}
    @State private var place: MarketPlacePick?
    @State private var radius = 25
    @State private var kinds: Set<String> = []
    @State private var about = ""
    @State private var active = true
    @State private var findable = true
    @State private var business = false
    @State private var teamName = ""
    @State private var teamCode = ""
    @State private var copied = false
    @State private var open = ""
    @State private var days: Set<Int> = []
    @State private var slots: Set<String> = []
    @State private var gear: Set<String> = []
    @State private var langs: Set<String> = []
    @State private var insured = false
    @State private var years: Int?
    @State private var rate: Int?
    @State private var alertLevel = "gut"

    private var me: MarketPerson? { model.data?.me }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(me?.name ?? T("Dein Profil")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                if let me { numbers(me) } else { Text(T("Das sehen Betriebe, wenn du dich meldest.")).font(Typo.body).foregroundStyle(Palette.soft) }

                if let c = me?.complete, c < 100 { progress(c) }
                FormCard {
                    FormRow(id: "region", symbol: "mappin.and.ellipse", title: T("Region"), value: place.map { "\($0.city), \(radius) km" } ?? T("Auswählen"), missing: place == nil, open: $open) {
                        VStack(spacing: 10) {
                            MarketPlaceField(place: $place)
                            HStack(spacing: 6) { ForEach([10, 25, 50, 100], id: \.self) { r in radiusKey(r) } }
                        }
                    }
                    FormRow(id: "work", symbol: "briefcase.fill", title: T("Arbeit"), value: kinds.isEmpty ? T("Alle") : MarketKind.all.filter { kinds.contains($0) }.map { MarketKind.name($0) }.joined(separator: ", "), open: $open) {
                        WrapRow(spacing: 8) { ForEach(MarketKind.all, id: \.self) { k in
                            PickChip(title: MarketKind.name(k), on: kinds.contains(k), go: { flip(&kinds, k) }) { Circle().fill(MarketKind.color(k)).frame(width: 11, height: 11) }
                        } }
                    }
                    FormRow(id: "time", symbol: "clock.fill", title: T("Zeiten"), value: timeText, open: $open) { timePick }
                    if me != nil {
                        FormRow(id: "alert", symbol: "bell.fill", title: T("Hinweise"), value: Self.alertName(alertLevel), open: $open) {
                            VStack(alignment: .leading, spacing: 8) {
                                Text(T("Die App sagt dir von selbst Bescheid, wenn ein Auftrag zu dir passt. Du musst nicht suchen.")).font(Typo.body).foregroundStyle(Palette.soft)
                                WrapRow(spacing: 8) { ForEach(["alle", "gut", "top"], id: \.self) { a in PickChip(Self.alertName(a), on: alertLevel == a) { alertLevel = a } } }
                            }
                        }
                    }
                    FormRow(id: "exp", symbol: "star.fill", title: T("Erfahrung"), value: expText, open: $open) { expPick }
                    FormRow(id: "gear", symbol: "car.fill", title: T("Ausrüstung"), value: gear.isEmpty ? "" : "\(gear.count)", open: $open) {
                        WrapRow(spacing: 8) {
                            ForEach(MarketSkill.gear, id: \.self) { g in PickChip(MarketSkill.name(g), on: gear.contains(g)) { flip(&gear, g) } }
                            PickChip(T("Betriebshaftpflicht"), on: insured) { insured.toggle() }
                        }
                    }
                    FormRow(id: "lang", symbol: "globe", title: T("Sprachen"), value: MarketSkill.langs.filter { langs.contains($0) }.map { MarketSkill.lang($0) }.joined(separator: ", "), open: $open) {
                        WrapRow(spacing: 8) { ForEach(MarketSkill.langs, id: \.self) { l in PickChip(MarketSkill.lang(l), on: langs.contains(l)) { flip(&langs, l) } } }
                    }
                    FormRow(id: "about", symbol: "text.quote", title: T("Über dich"), value: about, open: $open) {
                        TextField(T("Ein Satz über dich, z. B. eigenes Auto und Leitern"), text: $about, axis: .vertical).lineLimit(1...4).fieldStyle()
                    }
                }

                if me != nil { toggle(T("Bei neuen Aufträgen Bescheid sagen"), T("Nur aus deinem Umkreis."), $active) }
                toggle(T("Betriebe dürfen mich finden"), T("Sie sehen Vorname, Ort, Arbeiten und Sterne und können dich anfragen."), $findable)
                if me == nil { toggle(T("Ich arbeite selbstständig"), T("Mit angemeldetem Gewerbe. Rechnung und Steuer machst du selbst."), $business) }

                if me != nil {
                    Button { Haptics.tap(); onPass() } label: {
                        HStack {
                            Text(T("Dein Gewerbe")).font(Typo.strong).foregroundStyle(Palette.ink)
                            Spacer(minLength: 8)
                            Text(model.data?.pass?.ok == true ? T("Freigeschaltet") : T("Noch nicht freigeschaltet")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
                            Image(systemName: "chevron.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
                        }
                        .padding(.horizontal, 20).frame(minHeight: 62)
                        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                    }
                    .buttonStyle(PressStyle())
                }
                if let e = model.error { Text(e).font(Typo.strong).foregroundStyle(Palette.danger) }
                BigButton(title: me == nil ? T("Profil anlegen") : T("Speichern"), busy: model.busy, go: save)
                    .disabled(place == nil || (me == nil && !business)).padding(.top, 6)
                if me != nil { team }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 28).padding(.bottom, 40)
        }
        .scrollDismissesKeyboard(.interactively)
        .pageBackground()
        .onAppear { fill(); if me == nil { open = "region" } }
    }

    private func fill() {
        guard let me else { return }
        place = MarketPlacePick(zip: me.zip ?? "", city: me.city ?? "")
        radius = me.radiusKm ?? 25
        kinds = Set(me.kinds ?? [])
        about = me.about ?? ""
        active = me.active ?? true
        findable = me.findable ?? false
        days = Set(me.days ?? []); slots = Set(me.slots ?? []); gear = Set(me.gear ?? []); langs = Set(me.langs ?? [])
        insured = me.insured ?? false
        years = me.years
        rate = me.minRate.map { Int($0.rounded()) }
        alertLevel = me.alert ?? "gut"
    }
    static func alertName(_ a: String) -> String { a == "alle" ? T("Alle im Umkreis") : a == "top" ? T("Nur die besten") : T("Gute Treffer") }
    private func flip<T: Hashable>(_ set: inout Set<T>, _ x: T) { if set.contains(x) { set.remove(x) } else { set.insert(x) } }

    private var timeText: String {
        let d: [String] = days.isEmpty || days.count == 7 ? [] : days.sorted().map { MarketSkill.day($0) }
        let t = MarketSkill.slots.filter { slots.contains($0) }.map { MarketSkill.slot($0) }
        return (d + t).isEmpty ? T("Immer") : (d + t).joined(separator: ", ")
    }
    private var expText: String {
        [years.map { MarketSkill.years($0) }, rate.map { "\($0) €/h" }].compactMap { $0 }.joined(separator: ", ")
    }
    private var timePick: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 5) {
                ForEach(0..<7, id: \.self) { d in
                    let on = days.contains(d)
                    Button { Haptics.select(); withAnimation(.schifta) { flip(&days, d) } } label: {
                        Text(MarketSkill.day(d)).font(.pt(15, .bold)).lineLimit(1).minimumScaleFactor(0.92)
                            .foregroundStyle(on ? Palette.startGlyph : Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 46).background(on ? Palette.action : Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            WrapRow(spacing: 8) { ForEach(MarketSkill.slots, id: \.self) { s in PickChip(MarketSkill.slot(s), on: slots.contains(s)) { flip(&slots, s) } } }
        }
    }
    private var expPick: some View {
        VStack(spacing: 12) {
            stepper(T("Erfahrung"), nil, years.map { MarketSkill.years($0) } ?? "–") { years = (years ?? 0) > 0 ? (years ?? 0) - 1 : nil } up: { years = min(60, (years ?? 0) + 1) }
            stepper(T("Wunsch je Stunde"), T("Das siehst nur du."), rate.map { "\($0) €" } ?? "–") { rate = (rate ?? 0) > 15 ? (rate ?? 0) - 1 : nil } up: { rate = rate.map { min(200, $0 + 1) } ?? 22 }
        }
    }
    private func stepper(_ title: String, _ sub: String?, _ value: String, down: @escaping () -> Void, up: @escaping () -> Void) -> some View {
        HStack(spacing: 6) {
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
                if let sub { Text(sub).font(Typo.small).foregroundStyle(Palette.soft) }
            }
            Spacer(minLength: 6)
            round("minus", T("Weniger"), down)
            Text(value).font(.pt(17, .heavy)).monospacedDigit().foregroundStyle(Palette.ink).lineLimit(1).frame(minWidth: 70).contentTransition(.numericText())
            round("plus", T("Mehr"), up)
        }
    }
    private func round(_ symbol: String, _ label: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            Image(systemName: symbol).font(.mark(15, .bold)).foregroundStyle(Palette.ink).frame(width: 44, height: 44).background(Palette.fill, in: Circle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }
    private func progress(_ c: Int) -> some View {
        VStack(alignment: .leading, spacing: 9) {
            Text(T("Profil zu %d %% fertig", c)).font(Typo.strong).foregroundStyle(Palette.ink)
            GeometryReader { g in
                let share: CGFloat = CGFloat(c) / 100
                Capsule().fill(Palette.fill).overlay(alignment: .leading) { Capsule().fill(Color(hex: 0x41556A)).frame(width: g.size.width * share) }
            }
            .frame(height: 8)
        }
        .padding(.vertical, 6)
    }
    private func save() {
        guard let p = place else { return }
        var body: [String: Any] = ["action": "profile", "place": ["zip": p.zip, "city": p.city], "radiusKm": radius, "kinds": Array(kinds), "about": about, "active": active, "findable": findable, "business": business]
        body["days"] = Array(days); body["slots"] = Array(slots); body["gear"] = Array(gear); body["langs"] = Array(langs)
        body["insured"] = insured
        body["alert"] = alertLevel
        // Leer heißt: Angabe wieder entfernen.
        body["years"] = years.map { "\($0)" } ?? ""
        body["minRate"] = rate.map { "\($0)" } ?? ""
        Task { if await model.call(state, body) { dismiss(); onSaved() } }
    }
    private func section(_ t: String) -> some View { Text(t).font(.pt(19, .heavy)).foregroundStyle(Palette.ink).padding(.top, 14) }
    private func starText(_ s: Double?) -> String {
        guard let s else { return T("Neu") }
        return String(format: "%.1f ★", s).replacingOccurrences(of: ".", with: ",")
    }
    private func numbers(_ me: MarketPerson) -> some View {
        HStack(spacing: 8) {
            number(starText(me.stars), T("Sterne"))
            number("\(me.jobs ?? 0)", T("Aufträge"))
            number("\(me.kept ?? 100) %", T("eingehalten"))
        }
    }
    private func number(_ a: String, _ b: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(a).font(.pt(26, .heavy)).tracking(-1).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
            Text(b).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.92)
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
    }
    private func radiusKey(_ r: Int) -> some View {
        let on = radius == r
        return Button { Haptics.select(); radius = r } label: {
            Text("\(r) km").font(.pt(15, .bold)).lineLimit(1).minimumScaleFactor(0.92).foregroundStyle(on ? Palette.startGlyph : Palette.ink)
                .frame(maxWidth: .infinity, minHeight: 46).background(on ? Palette.action : Palette.surface, in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
    private func toggle(_ t: String, _ sub: String, _ on: Binding<Bool>) -> some View {
        Toggle(isOn: on) {
            VStack(alignment: .leading, spacing: 2) {
                Text(t).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(sub).font(Typo.small).foregroundStyle(Palette.soft)
            }
        }
        .tint(Color(hex: 0x41556A)).padding(16).background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
    }

    @ViewBuilder private var team: some View {
        section(T("Dein Team"))
        if let t = model.data?.team {
            let mine = t.owner == model.data?.myEmail
            HStack(spacing: 8) {
                ForEach(t.people, id: \.email) { p in
                    slot { Avatar(name: p.name, size: 56, email: p.email, url: p.avatarUrl) } label: { p.name.components(separatedBy: " ").first ?? p.name }
                }
                ForEach(0..<max(0, 4 - t.people.count), id: \.self) { _ in
                    slot { Circle().strokeBorder(Palette.ink.opacity(0.14), lineWidth: 2.5).frame(width: 56, height: 56) } label: { T("Frei") }
                }
            }
            if mine && t.people.count < 4 {
                Button { UIPasteboard.general.string = t.code; Haptics.notify(.success); withAnimation { copied = true } } label: {
                    HStack {
                        Text(copied ? T("Kopiert") : T("Code zum Beitreten")).font(Typo.strong).foregroundStyle(Palette.soft)
                        Spacer()
                        Text(t.code).font(.pt(25, .heavy)).tracking(2).foregroundStyle(Palette.ink)
                    }
                    .padding(.horizontal, 18).frame(minHeight: 60).background(Palette.surface, in: RoundedRectangle(cornerRadius: 30, style: .continuous)).environment(\.onCard, true)
                }
                .buttonStyle(PressStyle())
            }
            Button { Task { await model.call(state, ["action": "team.leave"]) } } label: {
                Text(mine ? T("Team auflösen") : T("Team verlassen")).font(.pt(16, .bold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, minHeight: 50).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
        } else {
            Text(T("Zu zweit bis viert nehmt ihr auch größere Aufträge an, ohne eigene Firma.")).font(Typo.body).foregroundStyle(Palette.soft)
            duo(T("Name des Teams"), $teamName, T("Gründen"), ready: !teamName.trimmingCharacters(in: .whitespaces).isEmpty) { ["action": "team.make", "name": teamName] }
            duo(T("Code eingeben"), $teamCode, T("Beitreten"), ready: teamCode.count >= 6) { ["action": "team.join", "code": teamCode.uppercased()] }
        }
    }
    private func slot<C: View>(@ViewBuilder _ face: () -> C, label: () -> String) -> some View {
        VStack(spacing: 8) {
            face()
            Text(label()).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
        }
        .padding(.vertical, 14).frame(maxWidth: .infinity).background(Palette.surface, in: RoundedRectangle(cornerRadius: 30, style: .continuous)).environment(\.onCard, true)
    }
    private func duo(_ hint: String, _ text: Binding<String>, _ key: String, ready: Bool, _ body: @escaping () -> [String: Any]) -> some View {
        HStack(spacing: 8) {
            TextField(hint, text: text).autocorrectionDisabled().fieldStyle()
            Button { Task { await model.call(state, body()) } } label: {
                Text(key).font(Typo.strong).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 20).frame(minHeight: 48).background(Palette.smallKey, in: Capsule())
            }
            .buttonStyle(PressStyle()).disabled(!ready || model.busy).opacity(ready ? 1 : 0.35)
        }
    }
}

// MARK: - Auftrag einstellen

struct MarketPostSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var model: MarketModel
    /// Wer den Auftrag direkt angefragt bekommt.
    var ask: [MarketHelper] = []
    /// Ersatz bei Ausfall: Objekt und Zeit stehen schon fest.
    var cover: CoverNeed? = nil
    let onDone: () -> Void
    @State private var site: String?
    @State private var place: MarketPlacePick?
    @State private var kind = "unterhalt"
    @State private var start = MarketPostSheet.at(17)
    @State private var end = MarketPostSheet.at(20)
    @State private var spots = 1
    @State private var fixed = false
    @State private var amount = "22"
    @State private var instant = false
    @State private var material = true
    @State private var note = ""

    private static func at(_ h: Int) -> Date {
        let t = Calendar.current.date(byAdding: .day, value: 1, to: Date()) ?? Date()
        return Calendar.current.date(bySettingHour: h, minute: 0, second: 0, of: t) ?? t
    }
    private static func clock(_ t: String, on day: Date) -> Date {
        let p = t.split(separator: ":").compactMap { Int($0) }
        return Calendar.current.date(bySettingHour: p.first ?? 8, minute: p.count > 1 ? p[1] : 0, second: 0, of: day) ?? day
    }
    private var value: Double {
        let plain = amount.replacingOccurrences(of: ",", with: ".")
        return Double(plain) ?? 0
    }
    private var minutes: Int {
        let c = Calendar.current
        let a = c.component(.hour, from: start) * 60 + c.component(.minute, from: start)
        let b = c.component(.hour, from: end) * 60 + c.component(.minute, from: end)
        return b > a ? b - a : b - a + 1440
    }
    private var perHead: Double { fixed ? value : (Double(minutes) / 60 * value * 100).rounded() / 100 }
    private var whole: Double {
        let people = Double(spots)
        return perHead * people
    }
    private var tooLow: Bool { value > 0 && perHead / (Double(minutes) / 60) < 15 }
    private var ready: Bool { value > 0 && !tooLow && (site != nil || place != nil) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(T("Auftrag einstellen")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                if !ask.isEmpty { Text(T("Fragt direkt an: %@", ask.map(\.name).joined(separator: ", "))).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                section(T("Wo"))
                siteRow
                if site == nil { MarketPlaceField(place: $place) }
                section(T("Welche Arbeit?"))
                WrapRow { ForEach(MarketKind.all, id: \.self) { k in KindChip(title: MarketKind.name(k), color: MarketKind.color(k), on: kind == k) { kind = k } } }
                section(T("Wann"))
                when
                people
                section(T("Was zahlst du?"))
                money
                PairSwitch(left: T("Ich wähle aus"), right: T("Sofort vergeben"), isRight: $instant)
                Text(instant ? T("Wer zuerst annimmt, ist fest dabei.") : T("Du siehst Profil und Sterne und sagst zu.")).font(Typo.small).foregroundStyle(Palette.soft).padding(.horizontal, 6)
                Toggle(isOn: $material) { Text(T("Material ist vor Ort")).font(Typo.strong).foregroundStyle(Palette.ink) }
                    .tint(Color(hex: 0x41556A)).padding(16).background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
                TextField(T("Was ist zu tun? Schlüssel, Zugang, Besonderes"), text: $note, axis: .vertical).lineLimit(1...5).fieldStyle()
                if let e = model.error { Text(e).font(Typo.strong).foregroundStyle(Palette.danger) }
                else if tooLow { Text(T("Mindestens 15 € je Stunde, weniger ist für Selbstständige nicht fair.")).font(Typo.strong).foregroundStyle(Palette.danger) }
                HStack(alignment: .firstTextBaseline) {
                    Text(spots == 1 ? T("für eine Person") : T("%d Leute, je %@", spots, MarketKind.eur(perHead))).font(Typo.body).foregroundStyle(Palette.soft)
                    Spacer()
                    Text(MarketKind.eur(whole)).font(.pt(36, .heavy)).tracking(-1.6).monospacedDigit().foregroundStyle(Palette.ink).contentTransition(.numericText())
                }
                .padding(.top, 8)
                Text(T("Wir vergeben an ein selbstständiges Unternehmen, geben nur das Ergebnis vor und zahlen die Rechnung direkt.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                BigButton(title: T("Jetzt einstellen"), busy: model.busy, go: post).disabled(!ready)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 28).padding(.bottom, 40)
        }
        .scrollDismissesKeyboard(.interactively)
        .pageBackground()
        .onAppear {
            if let c = cover, let day = Fmt.date(fromDayKey: c.date) {
                site = state.sites.first { $0.name.lowercased() == c.site.lowercased() }?.name
                start = Self.clock(c.start, on: day); end = Self.clock(c.end, on: day)
            }
            if site == nil, place == nil { site = state.sites.first?.name }
        }
    }

    private func section(_ t: String) -> some View { Text(t).font(.pt(19, .heavy)).foregroundStyle(Palette.ink).padding(.top, 14) }
    private var siteRow: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(state.sites) { s in siteKey(s.name, on: site == s.name) { SitePhotoBadge(name: s.name, size: 38) } go: { site = s.name; place = nil } }
                siteKey(T("Anderer Ort"), on: site == nil) {
                    Image(systemName: "plus").font(.mark(17, .heavy)).foregroundStyle(Palette.startGlyph).frame(width: 38, height: 38).background(Palette.action, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                } go: { site = nil }
            }
            .padding(.horizontal, Metrics.pagePadding)
        }
        .padding(.horizontal, -Metrics.pagePadding)
    }
    private func siteKey<C: View>(_ name: String, on: Bool, @ViewBuilder _ icon: () -> C, go: @escaping () -> Void) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            VStack(alignment: .leading, spacing: 12) {
                icon()
                Text(name).font(.pt(15, .bold)).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
            }
            .padding(14).frame(width: 134, height: 118, alignment: .topLeading)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 30, style: .continuous)).environment(\.onCard, true)
            .overlay(RoundedRectangle(cornerRadius: 30, style: .continuous).strokeBorder(on ? Palette.ink : .clear, lineWidth: 2.5))
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
    private var when: some View {
        VStack(spacing: 10) {
            DatePicker(T("Tag"), selection: $start, in: Date()..., displayedComponents: .date)
            HStack {
                DatePicker(T("Von"), selection: $start, displayedComponents: .hourAndMinute)
                DatePicker(T("Bis"), selection: $end, displayedComponents: .hourAndMinute).padding(.leading, 12)
            }
        }
        .font(Typo.strong).foregroundStyle(Palette.ink).tint(Palette.switchOn)
        .padding(16).background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
    }
    private var people: some View {
        HStack(spacing: 8) {
            Text(T("Wie viele Leute?")).font(Typo.strong).foregroundStyle(Palette.ink)
            Spacer()
            stepKey("minus", T("Weniger")) { spots = max(1, spots - 1) }
            Text("\(spots)").font(.pt(24, .heavy)).monospacedDigit().foregroundStyle(Palette.ink).frame(minWidth: 34).contentTransition(.numericText())
            stepKey("plus", T("Mehr")) { spots = min(20, spots + 1) }
        }
        .padding(.leading, 18).padding(8).background(Palette.surface, in: Capsule()).environment(\.onCard, true)
    }
    private func stepKey(_ s: String, _ label: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            Image(systemName: s).font(.mark(17, .heavy)).foregroundStyle(Palette.ink).frame(width: 46, height: 46).background(Palette.fill, in: Circle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }
    private var money: some View {
        VStack(spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                TextField("22", text: $amount).keyboardType(.decimalPad).font(.pt(46, .heavy)).tracking(-2).foregroundStyle(Palette.ink).fixedSize()
                Text("€").font(.pt(30, .heavy)).foregroundStyle(Palette.soft)
                Spacer()
            }
            .padding(.horizontal, 8)
            PairSwitch(left: T("Je Stunde"), right: T("Festpreis"), isRight: $fixed)
        }
        .padding(14).background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
    }

    private func post() {
        var body: [String: Any] = ["action": "post", "agree": true, "kind": kind, "date": Fmt.dayKey(start), "start": Fmt.time(start), "end": Fmt.time(end), "spots": spots,
                                   "pay": ["type": fixed ? "fest" : "stunde", "amount": value] as [String: Any], "mode": instant ? "sofort" : "auswahl", "material": material, "note": note]
        if let site { body["site"] = site } else if let p = place { body["place"] = ["zip": p.zip, "city": p.city] }
        if !ask.isEmpty { body["ask"] = ask.map(\.key) }
        if let cover { body["cover"] = ["event": cover.event, "move": cover.move] }
        Task { if await model.call(state, body) { onDone(); dismiss() } }
    }
}
