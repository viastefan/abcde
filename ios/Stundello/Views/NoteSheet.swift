import SwiftUI

/// Eine Nachricht ganz, in ihrem eigenen Blatt (Stefan, 02.01.2027: „Tipp öffnet ein eigenes Fenster mit der ganzen Nachricht, modern").
/// Oben Art und Marke in ihrer Farbe (dieselbe wie in der Liste, damit man sie wiedererkennt), dann Titel, wer und wann, der volle
/// Text. Unten angeheftet die passende Handlung: antworten und dorthin, wo es weitergeht. Löschen mit einem Tipp oben rechts.
/// Die Höhe folgt dem Inhalt (`fittedSheet`).
struct NoteSheet: View {
    @EnvironmentObject private var state: AppState
    let pack: InboxPack
    /// War beim Öffnen ungelesen: „Neu" bleibt im Blatt stehen, auch wenn die Liste sie schon als gelesen führt.
    let fresh: Bool
    /// Liegt im Papierkorb: die Taste oben holt sie zurück statt zu löschen.
    var trashed = false
    let go: () -> Void
    let reply: () -> Void
    let delete: () -> Void
    @State private var picked: PickedText?

    private var n: AppNotification { pack.first }
    private var icon: String { InboxView.icon(n.kind) }
    private var chat: Bool { n.kind == "chat.message" }

    /// Die Marken der Liste, in derselben Reihenfolge und Farbe.
    private var marks: [NoteMark] {
        var out: [NoteMark] = []
        if n.isInvite { out.append(NoteMark(text: T("Einladung"), tone: .green)) }
        if let m = NoteMark.of(n) { out.append(m) }
        if fresh, out.isEmpty { out.append(NoteMark(text: T("Neu"), tone: .blue)) }
        return out
    }
    /// Die Farbe des Blatts: die der ersten Marke. Ohne Marke bleibt es ruhig.
    private var tone: TagTone? { marks.first?.tone }

    private var title: String { chat ? ChatTitle(n, state).line : n.shownTitle }
    /// Wer es ausgelöst hat, wenn es ein Mensch aus dem Team war.
    private var who: String? {
        if chat { return nil }
        guard let mail = n.replyTo?.lowercased(), mail.contains("@") else { return nil }
        return (state.company?.members?.items ?? []).first { $0.email.lowercased() == mail }.map { Who.shown($0.displayName, $0.email) }
    }
    private var whenLine: String { [who, Fmt.stamp(iso: n.createdAt)].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ") }
    private var goal: String? { trashed ? nil : state.goalName(n) }
    private var canReply: Bool { !trashed && n.replyTo != nil }
    /// Alles zum Kopieren: Titel und Text.
    private var fullText: String { ([title] + pack.all.reversed().compactMap { $0.shownBody }).filter { !$0.isEmpty }.joined(separator: "\n") }

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    head
                    VStack(alignment: .leading, spacing: 6) {
                        Text(title).font(.pt(22, .heavy)).tracking(-0.5).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                            .accessibilityAddTraits(.isHeader)
                        if !whenLine.isEmpty { Text(whenLine).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
                    }
                    if let plan = n.plan { planLine(plan) }
                    texts
                    if let files = n.files?.items, !files.isEmpty { ChatFileList(files: files, mine: false) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 20)
            }
            .scrollBounceBehavior(.basedOnSize)
            if goal != nil || canReply { keys }
        }
        // Die Farbe der Marke läuft oben weich ins Blatt: dringend gelb, Risiko rot, erledigt und Einladung grün, neu in der Farbe der App.
        .background(alignment: .top) {
            if let tone {
                LinearGradient(colors: [tone.fill.opacity(0.9), tone.fill.opacity(0)], startPoint: .top, endPoint: .bottom)
                    .frame(height: 170).ignoresSafeArea(edges: .top).allowsHitTesting(false)
            }
        }
        .sheetGround()
        .sheet(item: $picked) { TextPickSheet(text: $0.text) }
    }

    /// Zeichen der Art, daneben die Marken; rechts Löschen mit einem Tipp.
    private var head: some View {
        HStack(alignment: .center, spacing: 10) {
            GlowIcon(name: icon, tone: InboxView.tone(icon), size: 44)
                .background((tone?.fill ?? Palette.fill).opacity(tone == nil ? 1 : 0.9), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            WrapRow(spacing: 6) {
                ForEach(marks, id: \.text) { StateTag(text: $0.text, tone: $0.tone) }
                if pack.all.count > 1 { Text(T("%d Nachrichten", pack.all.count)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).frame(height: 22) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Button { Haptics.tap(); delete() } label: {
                Image(systemName: trashed ? "arrow.uturn.backward" : "trash").font(.mark(16, .semibold)).foregroundStyle(Palette.ink)
                    .frame(width: 44, height: 44).background(Palette.ink.opacity(0.06), in: Circle()).contentShape(Circle())
            }
            .buttonStyle(PressStyle())
            .accessibilityLabel(trashed ? T("Zurückholen") : T("Löschen"))
        }
    }

    /// Der Einsatz, um den es geht: Tag, Zeit und Ort in einer Zeile.
    private func planLine(_ plan: NotificationPlan) -> some View {
        let day = Fmt.date(fromDayKey: plan.date).map { Calendar.current.isDateInToday($0) ? T("Heute") : Calendar.current.isDateInTomorrow($0) ? T("Morgen") : Fmt.dayShort($0) }
        let time = [plan.startTime, plan.endTime].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: "–")
        return HStack(spacing: 10) {
            Image(systemName: "calendar").font(.mark(16, .regular)).foregroundStyle(Palette.ink).frame(width: 24)
            Text([day ?? "", time, plan.place ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 14).padding(.vertical, 12)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    /// Der volle Text. Mehrere Nachrichten aus demselben Gespräch stehen nacheinander da, die älteste zuerst, jede mit ihrer Uhrzeit.
    @ViewBuilder private var texts: some View {
        let list = pack.all.count > 1 ? Array(pack.all.reversed()) : [n]
        VStack(alignment: .leading, spacing: 12) {
            ForEach(list) { item in
                if let body = item.shownBody, !body.isEmpty {
                    VStack(alignment: .leading, spacing: 3) {
                        if list.count > 1 { Text(Fmt.time(iso: item.createdAt)).font(.pt(14, .medium)).foregroundStyle(Palette.faint) }
                        Text(body).font(.pt(17, .medium)).foregroundStyle(Palette.ink).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
        .contentShape(Rectangle())
        .contextMenu {
            Button { UIPasteboard.general.string = fullText; Haptics.notify(.success) } label: { Label(T("Kopieren"), systemImage: "doc.on.doc") }
            ShareLink(item: fullText) { Label(T("Senden an"), systemImage: "arrowshape.turn.up.right") }
            Button { picked = PickedText(text: fullText) } label: { Label(T("Text auswählen"), systemImage: "text.cursor") }
        }
    }

    /// Unten angeheftet, alle gleich breit und nie hoch: antworten (leise) und weiter zum Ziel (die eine Haupttaste).
    private var keys: some View {
        HStack(spacing: 10) {
            if canReply {
                Button { Haptics.tap(); reply() } label: {
                    Text(T("Antworten")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                        .frame(maxWidth: .infinity, minHeight: 48).background(goal == nil ? Palette.key : AnyShapeStyle(Palette.ink.opacity(0.07)), in: Capsule()).contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
            }
            if let goal {
                Button { go() } label: {
                    Text(goal).font(.pt(17, .semibold)).foregroundStyle(Palette.keyGlyph).lineLimit(1).minimumScaleFactor(0.85)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule()).contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 12)
    }
}
