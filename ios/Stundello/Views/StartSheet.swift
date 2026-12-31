import SwiftUI

/// Vor dem Start (Stefan, 31.12.2026, 18:20: „im Pop-up auch nochmal sichtbar zeigen, wie viel Uhr es jetzt genau ist, live, und mit Start,
/// ab dann startet es"). Oben das Objekt, groß die laufende Uhr mit Sekunden, darunter der Schalter für den Live-Standort und EINE Taste.
/// Der Live-Standort ist jedes Mal aus, bis die Person ihn selbst einschaltet. Ersetzt die Systemfrage mit drei Tasten: die konnte keine
/// laufende Uhr zeigen. Web: StartClock.tsx, Android: StartSheet.kt.
struct StartSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let site: String
    /// Entfernung zum Objekt in Metern, wenn die Person weiter weg steht.
    var away: Double? = nil
    /// Wird nach dem Schließen gerufen (`onDismiss` beim Aufrufer), hier nur die Wahl.
    let choose: (_ live: Bool) -> Void

    @State private var live = false
    @State private var height: CGFloat = 430

    private var plan: ScheduleEntry? {
        let today = Fmt.dayKey(Date()), key = site.lowercased()
        return state.schedule.first { $0.date == today && $0.place(state.sites).lowercased() == key }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                head
                NowClock().padding(.top, 26)
                SecondRuler().padding(.top, 14)
                Text(T("Deine Zeit läuft ab jetzt.")).font(Typo.body).foregroundStyle(Palette.soft).padding(.top, 14)
                if let away {
                    Text(T("Du bist gerade %@ vom Objekt entfernt.", FarStartSheet.far(away)))
                        .font(.pt(15, .semibold)).foregroundStyle(TagTone.yellow.ink).multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.horizontal, 16).padding(.vertical, 10)
                        .background(TagTone.yellow.wash, in: RoundedRectangle(cornerRadius: 18, style: .continuous)).padding(.top, 14)
                }
                share.padding(.top, 24)
                BigButton(title: T("Jetzt starten"), busy: state.busyShift) { Haptics.notify(.success); choose(live); dismiss() }.padding(.top, 12)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 16)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround().presentationDetents([.height(height + Metrics.gripSpace)]).schiftaSheet()
    }

    private var head: some View {
        HStack(spacing: 14) {
            if !site.isEmpty { SitePhotoBadge(name: site, size: 48) }
            VStack(alignment: .leading, spacing: 1) {
                Text(site.isEmpty ? T("Schicht starten") : site).font(.pt(20, .bold)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.75)
                Text(plan.map { T("Heute geplant, %@", $0.timeRange) } ?? T("Heute nicht geplant")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
            }
            Spacer(minLength: 8)
            Button { Haptics.tap(); dismiss() } label: {
                Image(systemName: "xmark").font(.mark(15, .bold)).foregroundStyle(Palette.ink).frame(width: 40, height: 40).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityLabel(T("Abbrechen"))
        }
    }

    private var share: some View {
        Toggle(isOn: $live) {
            VStack(alignment: .leading, spacing: 2) {
                Text(T("Live-Standort")).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(T("Geteilt wird nur während der Schicht und nur, solange die App offen ist.")).font(Typo.small).foregroundStyle(Palette.soft)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .tint(Palette.calm)
        .onChange(of: live) { _, _ in Haptics.select() }
        .padding(.leading, 18).padding(.trailing, 14).padding(.vertical, 14)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }
}

/// Jede volle Sekunde ein Takt, genau auf der Sekunde.
struct EverySecond<Content: View>: View {
    @ViewBuilder let content: (Date) -> Content
    @State private var from = Date(timeIntervalSinceReferenceDate: Date().timeIntervalSinceReferenceDate.rounded(.down))
    var body: some View { TimelineView(.periodic(from: from, by: 1)) { content($0.date) } }
}

/// Die Uhrzeit, groß und live: Stunden und Minuten fett, die Sekunden leiser daneben. Die Ziffern rollen wie in der Uhr des Systems.
struct NowClock: View {
    var body: some View {
        EverySecond { now in
            let s = Calendar.current.component(.second, from: now)
            HStack(alignment: .firstTextBaseline, spacing: 5) {
                Text(Fmt.time(now)).font(.fixed(76, .heavy)).tracking(-3.5).foregroundStyle(Palette.ink)
                    .contentTransition(.numericText()).animation(.snappy(duration: 0.35), value: Fmt.time(now))
                Text(String(format: "%02d", s)).font(.fixed(30, .bold)).tracking(-0.8).foregroundStyle(Palette.faint)
                    .contentTransition(.numericText()).animation(.snappy(duration: 0.35), value: s)
            }
            .monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
            .environment(\.layoutDirection, .leftToRight)
            .accessibilityElement(children: .ignore).accessibilityLabel(T("Es ist %@ Uhr", Fmt.time(now)))
        }
    }
}

/// Sechzig feine Marken, eine je Sekunde: so sieht man, dass die Uhr wirklich läuft.
struct SecondRuler: View {
    var body: some View {
        EverySecond { now in
            let s = Calendar.current.component(.second, from: now)
            HStack(spacing: 0) {
                ForEach(0..<60, id: \.self) { i in
                    Capsule().fill(i <= s ? Palette.calm : Palette.ink.opacity(0.12))
                        .frame(width: 2, height: i == s ? 20 : i % 15 == 0 ? 14 : 9)
                        .frame(maxWidth: .infinity)
                }
            }
            .frame(height: 20).animation(.snappy(duration: 0.3), value: s)
            .environment(\.layoutDirection, .leftToRight)
        }
        .accessibilityHidden(true)
    }
}

/// Die Uhrzeit in der Taste „Schicht starten": der Doppelpunkt atmet im Sekundentakt, die Minuten rollen weiter.
struct KeyClock: View {
    let now: Date
    var body: some View {
        let parts = Fmt.time(now).split(separator: ":").map(String.init)
        HStack(spacing: 1) {
            Text(parts.first ?? "")
            Text(":").opacity(Calendar.current.component(.second, from: now) % 2 == 0 ? 1 : 0.28).offset(y: -1)
            Text(parts.last ?? "")
        }
        .font(.pt(17, .bold)).monospacedDigit().tracking(-0.3).fixedSize()
        .contentTransition(.numericText()).animation(.easeInOut(duration: 0.4), value: Fmt.time(now))
        .environment(\.layoutDirection, .leftToRight)
    }
}
