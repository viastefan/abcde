import SwiftUI

// Aufträge entstehen nur noch im Gespräch mit Nello (Stefan, 26.12.2026, 10:53): Ein Satz genügt („Morgen von 17 bis 20 Uhr zwei Leute
// für die Praxis, 22 Euro"). Was Nello versteht, erscheint oben als kleine Marken, gefragt wird nur nach dem, was fehlt. Zum Schluss
// steht der fertige Auftrag als Karte da, und eingestellt wird erst mit der Taste. Lesen: `POST api/ai/fill`, Thema „auftrag".

struct MarketPostSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var model: MarketModel
    /// Wer den Auftrag direkt angefragt bekommt.
    var ask: [MarketHelper] = []
    /// Ersatz bei Ausfall: Objekt und Zeit stehen schon fest.
    var cover: CoverNeed? = nil
    let onDone: () -> Void

    private struct Line: Identifiable, Equatable { let id = UUID(); let mine: Bool; let text: String }
    private struct Option: Identifiable, Equatable { let label: String; let value: String; var id: String { value } }
    private struct Question: Equatable { let field: String; let options: [Option] }

    @State private var lines: [Line] = []
    @State private var have: [String: Any] = [:]
    @State private var asked: Question?
    @State private var finished = false
    @State private var thinking = false
    @State private var input = ""
    @State private var fresh: UUID?
    @State private var place: MarketPlacePick?
    @State private var elsewhere = false
    @State private var instant = false
    @State private var material = false
    /// Der Betrieb hakt jeden Punkt einzeln ab (`POST_KEYS` in lib/market-data.ts).
    @State private var ticked: Set<String> = []
    private static let ticks = ["selbst", "ergebnis", "rechnung"]
    private func tick(_ k: String) -> String {
        switch k {
        case "selbst": return T("Wir vergeben diesen Auftrag an ein selbstständiges Unternehmen, nicht an Angestellte.")
        case "ergebnis": return T("Wir geben nur das Ergebnis vor. Niemand kommt in unser Team, in unseren Dienstplan oder unter unsere Anweisung.")
        default: return T("Wir zahlen direkt auf Rechnung und wissen, dass wir für den Mindestlohn mitgebrachter Leute mithaften können.")
        }
    }
    @State private var retry: String?
    @FocusState private var typing: Bool
    @StateObject private var talk = AvenDictation()

    // MARK: Werte

    private var spots: Int { max(1, have.number("spots") ?? 1) }
    private var amount: Double { have["amount"] as? Double ?? Double(have.number("amount") ?? 0) }
    private var fixed: Bool { have.words("payType") == "fest" }
    private var minutes: Int {
        func m(_ k: String) -> Int { let p = (have.words(k) ?? "").split(separator: ":").compactMap { Int($0) }; return p.count == 2 ? p[0] * 60 + p[1] : 0 }
        let d = m("endTime") - m("startTime")
        return d > 0 ? d : d + 1440
    }
    private var perHead: Double { fixed ? amount : (Double(minutes) / 60 * amount * 100).rounded() / 100 }
    private var tooLow: Bool { amount > 0 && perHead / (Double(minutes) / 60) < 15 }
    private var placeName: String? { have.words("siteName") ?? place.map { [$0.zip, $0.city].filter { !$0.isEmpty }.joined(separator: " ") } }

    private struct Fact: Identifiable { let id: String; let icon: String; let text: String }
    private var facts: [Fact] {
        var f: [Fact] = []
        if let p = placeName { f.append(.init(id: "siteName", icon: "mappin", text: p)) }
        if let d = Fmt.date(fromDayKey: have.words("date")) { f.append(.init(id: "date", icon: "calendar", text: Fmt.dayShort(d))) }
        if let a = have.words("startTime") { f.append(.init(id: have.words("endTime") == nil ? "startTime" : "endTime", icon: "clock", text: have.words("endTime").map { a + " – " + $0 } ?? T("ab %@", a))) }
        if let k = have.words("kind") { f.append(.init(id: "kind", icon: "bubbles.and.sparkles", text: MarketKind.name(k))) }
        if have["spots"] != nil { f.append(.init(id: "spots", icon: "person.2", text: spots == 1 ? T("1 Person") : T("%d Personen", spots))) }
        if amount > 0 { f.append(.init(id: "amount", icon: "eurosign", text: MarketKind.eur(amount) + " " + (fixed ? T("fest") : T("je Std.")))) }
        return f
    }

    // MARK: Aufbau

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HStack(spacing: 12) {
                        AvenIris(size: 44, mood: thinking ? .thinking : .idle).frame(width: 44, height: 44)
                        VStack(alignment: .leading, spacing: 0) {
                            Text(T("Auftrag einstellen")).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                            if !ask.isEmpty { Text(T("Fragt direkt an: %@", ask.map(\.name).joined(separator: ", "))).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1) }
                        }
                    }
                    .padding(.top, 20)
                    ForEach(lines) { bubble($0) }
                    if thinking {
                        HStack(spacing: 12) {
                            AvenIris(size: 28, count: 220, mood: .thinking, morphs: false)
                            ShimmerText(text: T("Nello denkt …"))
                        }
                        .transition(.opacity.combined(with: .scale(scale: 0.7, anchor: .leading)))
                    }
                    if let retry {
                        Button { self.retry = nil; send(retry, again: true) } label: {
                            Label(T("Nochmal versuchen"), systemImage: "arrow.clockwise").font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                                .padding(.horizontal, 16).frame(minHeight: 42).background(Palette.surface, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                    if elsewhere, !thinking { placePick.transition(.opacity) }
                    if finished { card.transition(.asymmetric(insertion: .scale(scale: 0.92, anchor: .top).combined(with: .opacity), removal: .opacity)) }
                    Color.clear.frame(height: 1).id("end")
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 16)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: lines.count) { _, _ in toEnd(proxy) }
            .onChange(of: finished) { _, _ in toEnd(proxy) }
            .onChange(of: thinking) { _, _ in toEnd(proxy) }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { foot }
        .pageBackground()
        .animation(.schifta, value: thinking)
        .task { begin() }
        .onChange(of: talk.on) { _, on in UIApplication.shared.isIdleTimerDisabled = on }
        .onDisappear { talk.stop(); UIApplication.shared.isIdleTimerDisabled = false }
    }

    private func toEnd(_ p: ScrollViewProxy) { DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { withAnimation(.schifta) { p.scrollTo("end", anchor: .bottom) } } }

    private func bubble(_ l: Line) -> some View {
        HStack {
            if l.mine { Spacer(minLength: 48) }
            Group {
                if l.mine { Text(l.text).font(.pt(17, .semibold)).foregroundStyle(Palette.startGlyph) }
                else { RevealText(text: AttributedString(l.text), live: l.id == fresh).font(.pt(20, .semibold)).foregroundStyle(Palette.ink) }
            }
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, l.mine ? 18 : 0).padding(.vertical, l.mine ? 12 : 0)
            .background { if l.mine { RoundedRectangle(cornerRadius: 24, style: .continuous).fill(Palette.calm) } }
            if !l.mine { Spacer(minLength: 12) }
        }
        .transition(.asymmetric(insertion: .offset(y: 18).combined(with: .opacity), removal: .opacity))
    }

    // MARK: Unten: was schon klar ist, Antworten zum Antippen, Eingabe

    private var foot: some View {
        VStack(alignment: .leading, spacing: 10) {
            if !finished {
                if !facts.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(facts) { f in
                                Button { change(f.id) } label: {
                                    HStack(spacing: 5) {
                                        Image(systemName: f.icon).font(.mark(11, .bold))
                                        Text(f.text).font(.pt(14, .semibold)).lineLimit(1).contentTransition(.opacity)
                                    }
                                    .foregroundStyle(Palette.link).padding(.horizontal, 11).frame(height: 32).background(Palette.calm.opacity(0.15), in: Capsule())
                                }
                                .buttonStyle(PressStyle()).disabled(thinking).accessibilityHint(T("Ändern"))
                                .transition(.scale(scale: 0.5).combined(with: .opacity))
                            }
                        }
                    }
                    .scrollClipDisabled()
                }
                if let q = asked, !thinking, !(q.options.isEmpty && q.field != "siteName") {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(q.options) { o in key(o.label) { send(o.value, shown: o.label) } }
                            if q.field == "siteName" { key(T("Anderer Ort")) { withAnimation(.schifta) { elsewhere = true } } }
                        }
                    }
                    .scrollClipDisabled()
                    .transition(.offset(y: 12).combined(with: .opacity))
                }
                composer
            }
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.top, 12).padding(.bottom, 8)
        .background { LinearGradient(colors: [Palette.paper.opacity(0), Palette.paper], startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.3)).ignoresSafeArea(edges: .bottom).allowsHitTesting(false) }
        .animation(.schifta, value: facts.map(\.text)).animation(.schifta, value: asked)
    }
    private func key(_ t: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Text(t).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).padding(.horizontal, 16).frame(height: 42).background(Palette.surface, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private var said: String { input.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var composer: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .bottom, spacing: 8) {
                TextField(talk.on ? T("Ich höre zu") : lines.count < 2 ? T("Morgen 17 bis 20 Uhr, zwei Leute …") : T("Deine Antwort"), text: $input, axis: .vertical).lineLimit(1...5).focused($typing)
                    .font(.pt(17, .medium)).padding(.leading, 12).frame(minHeight: 44)
                    .submitLabel(.send).onSubmit { send(input) }
                Button { if talk.on { talk.stop(); if !said.isEmpty { send(input) } } else if !said.isEmpty { send(input) } else { listen() } } label: {
                    Image(systemName: !said.isEmpty ? "arrow.up" : talk.on ? "stop.fill" : "mic.fill").font(.mark(16, .bold))
                        .foregroundStyle(Palette.sendGlyph).contentTransition(.symbolEffect(.replace))
                        .frame(width: 44, height: 44).background(Palette.send, in: Circle())
                        .scaleEffect(talk.on ? 1 + 0.16 * talk.level : 1).animation(.easeOut(duration: 0.12), value: talk.level)
                }
                .buttonStyle(PressStyle()).disabled(thinking)
                .accessibilityLabel(!said.isEmpty ? T("Senden") : T("Mit Nello sprechen"))
            }
            .padding(6).cardGround(28)
            if let p = talk.problem { Text(p).font(.pt(14, .medium)).foregroundStyle(Palette.danger).padding(.horizontal, 8) }
        }
    }
    private func listen() {
        typing = false; Haptics.firm()
        talk.start(from: input, hints: Array(state.sites.map(\.name).prefix(80)), text: { input = $0 }, send: { send(input) })
    }

    private var placePick: some View {
        VStack(alignment: .leading, spacing: 10) {
            MarketPlaceField(place: $place)
            if place != nil {
                key(T("Weiter")) { let t = placeName ?? ""; withAnimation(.schifta) { elsewhere = false }; send("", shown: t) }
            }
        }
    }

    // MARK: Der fertige Auftrag

    private var card: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 12) {
                    if let s = have.words("siteName") { SitePhotoBadge(name: s, size: 46) }
                    VStack(alignment: .leading, spacing: 1) {
                        Text(placeName ?? "").font(.pt(20, .heavy)).lineLimit(1).minimumScaleFactor(0.8)
                        Text(MarketKind.name(have.words("kind") ?? "unterhalt")).font(.pt(14, .medium)).opacity(0.85)
                    }
                    Spacer(minLength: 0)
                }
                VStack(alignment: .leading, spacing: 0) {
                    Text((have.words("startTime") ?? "") + " – " + (have.words("endTime") ?? "")).font(.pt(30, .heavy)).tracking(-0.8)
                    Text([Fmt.date(fromDayKey: have.words("date")).map { Fmt.dayLong($0) }, spots == 1 ? T("1 Person") : T("%d Personen", spots)].compactMap { $0 }.joined(separator: " · ")).font(.pt(15, .medium)).opacity(0.88)
                }
                HStack(alignment: .firstTextBaseline) {
                    Text(MarketKind.eur(amount) + " " + (fixed ? T("fest") : T("je Std."))).font(.pt(15, .medium)).opacity(0.88)
                    Spacer()
                    Text(MarketKind.eur(perHead * Double(spots))).font(.pt(30, .heavy)).tracking(-0.8)
                }
            }
            .foregroundStyle(Palette.ink).padding(20)
            .background { SunkGround(radius: 28) }

            if let n = have.words("note"), n != T("Nichts Besonderes") { Text(n).font(.pt(15, .medium)).foregroundStyle(Palette.ink).padding(.horizontal, 6).fixedSize(horizontal: false, vertical: true) }
            PairSwitch(left: T("Ich wähle aus"), right: T("Sofort vergeben"), isRight: $instant)
            Toggle(isOn: $material) { Text(T("Material ist vor Ort")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink) }.tint(Palette.switchOn).padding(.horizontal, 6)
            if let e = model.error { Text(e).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).padding(.horizontal, 6) }
            else if tooLow { Text(T("Mindestens 15 € je Stunde, weniger ist für Selbstständige nicht fair.")).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).padding(.horizontal, 6) }
            ForEach(Self.ticks, id: \.self) { k in
                Button { Haptics.select(); withAnimation(.soft) { if ticked.contains(k) { ticked.remove(k) } else { ticked.insert(k) } } } label: { PassTick(text: tick(k), on: ticked.contains(k)) }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(ticked.contains(k) ? .isSelected : [])
            }
            BigButton(title: T("Jetzt einstellen"), busy: model.busy, go: post).disabled(ticked.count < Self.ticks.count || tooLow || amount <= 0 || placeName == nil)
            Menu {
                ForEach(facts) { f in Button { change(f.id) } label: { Label(f.text, systemImage: f.icon) } }
                Button { change("note") } label: { Label(T("Hinweis"), systemImage: "text.bubble") }
            } label: {
                Text(T("Etwas ändern")).font(.pt(17, .semibold)).foregroundStyle(Palette.link).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
            }
        }
        .padding(8).padding(.bottom, 8)
        .cardGround(34)
    }

    // MARK: Gespräch

    private func say(_ t: String) {
        let l = Line(mine: false, text: t); fresh = l.id
        withAnimation(.schifta) { lines.append(l) }
    }

    private func begin() {
        guard lines.isEmpty else { return }
        model.error = nil
        if let c = cover {
            // Der Ausfall steht fest: Nello weiß Objekt und Zeit schon und fragt nur noch den Rest.
            if let s = state.sites.first(where: { $0.name.lowercased() == c.site.lowercased() }) { have["siteName"] = s.name }
            have["date"] = c.date; have["startTime"] = c.start; have["endTime"] = c.end; have["spots"] = 1
            send("")
        } else {
            say(ask.isEmpty ? T("Wofür brauchst du jemanden? Sag es in einem Satz.") : T("Wofür brauchst du %@? Sag es in einem Satz.", ask[0].name))
        }
    }

    /// Eine Angabe neu: Nello fragt genau danach noch einmal.
    private func change(_ field: String) {
        guard !thinking else { return }
        Haptics.tap(); model.error = nil
        withAnimation(.schifta) {
            finished = false
            if field == "siteName" { place = nil }
            if field == "amount" { have["payType"] = nil }
            if field == "endTime" || field == "startTime" { have["startTime"] = nil; have["endTime"] = nil }
            have[field] = nil
        }
        send("")
    }

    private func send(_ words: String, shown: String? = nil, again: Bool = false) {
        let text = words.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !thinking else { return }
        talk.stop(); input = ""; typing = false; retry = nil
        if !again, let mine = shown ?? (text.isEmpty ? nil : text), !mine.isEmpty { withAnimation(.schifta) { lines.append(Line(mine: true, text: mine)) } }
        Haptics.firm()
        let before = asked
        var body: [String: Any] = ["topic": "auftrag", "text": text, "have": have, "skipped": place != nil ? ["siteName"] : [String]()]
        if let q = before, !text.isEmpty { body["asked"] = q.field }
        let out = body
        withAnimation(.schifta) { thinking = true; asked = nil }
        Task {
            // Ein Moment Ruhe, damit Frage und Antwort nacheinander kommen.
            async let pause: Void? = try? Task.sleep(nanoseconds: 420_000_000)
            do {
                let (data, _) = try await state.api.raw("POST", "api/ai/fill", body: out, timeout: 30)
                _ = await pause
                guard let j = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw URLError(.cannotParseResponse) }
                withAnimation(.spring(response: 0.5, dampingFraction: 0.86)) { thinking = false; have = j["fields"] as? [String: Any] ?? have }
                if let q = j["ask"] as? [String: Any], let f = q["field"] as? String, let question = q["question"] as? String {
                    let opts = (q["options"] as? [[String: Any]] ?? []).compactMap { o -> Option? in
                        guard let l = o["label"] as? String, let v = o["value"] as? String else { return nil }
                        return Option(label: l, value: v)
                    }
                    let missed = before?.field == f && !text.isEmpty
                    say(missed ? T("Das habe ich nicht verstanden.") + " " + question : question)
                    withAnimation(.schifta) { asked = Question(field: f, options: opts) }
                    Haptics.tick(0.6)
                } else if placeName == nil {
                    // Noch kein Objekt angelegt: dann zählt der Ort mit Postleitzahl.
                    say(T("Wo wird jemand gebraucht?"))
                    withAnimation(.schifta) { elsewhere = true }
                } else {
                    say(T("Passt das so?"))
                    withAnimation(.spring(response: 0.6, dampingFraction: 0.82)) { finished = true }
                    Haptics.notify(.success)
                }
            } catch {
                withAnimation(.schifta) { thinking = false; asked = before }
                say(state.handle(error)); retry = text
                Haptics.notify(.error)
            }
        }
    }

    private func post() {
        let note = have.words("note").flatMap { $0 == T("Nichts Besonderes") ? nil : $0 } ?? ""
        var body: [String: Any] = ["action": "post", "agree": true, "agreed": Array(ticked), "kind": have.words("kind") ?? "unterhalt", "date": have.words("date") ?? "", "start": have.words("startTime") ?? "", "end": have.words("endTime") ?? "", "spots": spots,
                                   "pay": ["type": fixed ? "fest" : "stunde", "amount": amount] as [String: Any], "mode": instant ? "sofort" : "auswahl", "material": material, "note": note]
        if let s = have.words("siteName") { body["site"] = s } else if let p = place { body["place"] = ["zip": p.zip, "city": p.city] }
        if !ask.isEmpty { body["ask"] = ask.map(\.key) }
        if let cover { body["cover"] = ["event": cover.event, "move": cover.move] }
        Task { if await model.call(state, body) { Haptics.notify(.success); onDone(); dismiss() } }
    }
}
