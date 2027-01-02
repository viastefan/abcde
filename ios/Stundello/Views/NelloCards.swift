import AVFoundation
import SwiftUI

/// Karten in Nellos Antworten, wie im Web (`NelloAnswer.tsx`, Daten aus `lib/ai/show.ts`): Aufgaben, Menschen, eine Schicht oder der Monat.
struct NelloShow: Codable, Equatable {
    struct Item: Codable, Equatable {
        struct Room: Codable, Equatable { var index: Int; var name: String? }
        var id: String?, title: String?, site: String?, day: String?, late: Bool?, done: Int?, total: Int?, room: Room?
        var name: String?, email: String?, text: String?, value: String?
    }
    var kind: String
    var items: [Item]?, more: Int?
    var site: String?, day: String?, date: String?, time: String?
    var month: String?, days: [String: Double]?
    /// Wochenplan zum Freigeben oder Ändern (`kind: "weekplan"`) und Einsätze zum Absagen mit Grund (`kind: "cancel"`), siehe NelloWeekPlan.swift.
    var plan: NelloPlan? = nil
    var cancel: NelloCancel? = nil
}

struct NelloCard: View {
    let show: NelloShow
    @EnvironmentObject private var state: AppState
    @State private var task: Box?
    private struct Box: Identifiable { let id: String }

    var body: some View {
        content
            .padding(6).frame(maxWidth: .infinity, alignment: .leading).cardGround(22)
            .sheet(item: $task) { b in NavigationStack { TaskDetailView(taskId: b.id) }.environmentObject(state).schiftaSheet() }
    }

    @ViewBuilder private var content: some View {
        switch show.kind {
        case "tasks":
            rows { x in
                Button { if let id = x.id { Haptics.tap(); task = Box(id: id) } } label: {
                    line(title: x.title ?? "", small: x.site ?? "", day: x.day ?? "", late: x.late == true, value: (x.total ?? 0) > 1 ? "\(x.done ?? 0)/\(x.total ?? 0)" : "") {
                        SiteBadge(name: x.site ?? x.title ?? "", size: 38)
                    } tail: { if let r = x.room { PrioTag(index: r.index, size: 26) } }
                }
                .buttonStyle(PressStyle())
            }
        case "people":
            rows { x in person(x) }
        case "shift":
            VStack(alignment: .leading, spacing: 10) {
                line(title: show.site ?? "", small: show.day ?? "", late: false, value: "") { SiteBadge(name: show.site ?? "", size: 44) } tail: { EmptyView() }
                Text(verbatim: (show.time ?? "").replacingOccurrences(of: "–", with: " – ")).font(.pt(28, .heavy)).tracking(-0.8).monospacedDigit().foregroundStyle(Palette.ink)
                    .padding(.horizontal, 10).padding(.bottom, 12)
            }
        default:
            if let m = show.month, let start = Fmt.date(fromDayKey: m + "-01") {
                DotDays(month: start, hours: Dictionary((show.days ?? [:]).compactMap { k, v in Int(k.suffix(2)).map { ($0, v) } }, uniquingKeysWith: +)).padding(12)
            }
        }
    }

    /// Eine Person, groß und mit Bild (Stefan, 31.12.2026, 05:22: „größere Container, mit Bild, alles drin"): ist der Text ein Objekt
    /// der Firma, steht dessen Bild da und das Gesicht daran; Zeit oder Wert stehen in einer eigenen Zeile, nichts wird abgeschnitten.
    private func person(_ x: NelloShow.Item) -> some View {
        let name = x.name ?? "", text = x.text ?? "", value = x.value ?? ""
        let site = state.sites.first { $0.name.lowercased() == text.lowercased() }?.name
        return HStack(alignment: .center, spacing: 14) {
            if let site {
                SitePhotoBadge(name: site, size: 62)
                    .overlay(alignment: .bottomTrailing) {
                        Avatar(name: name, size: 30, email: x.email, live: false)
                            .padding(2).background(Palette.surface, in: Circle()).offset(x: 8, y: 8)
                    }
                    .padding(.trailing, 6).padding(.bottom, 6)
            } else {
                Avatar(name: name, size: 56, email: x.email, live: false)
            }
            VStack(alignment: .leading, spacing: 3) {
                Text(Who.shown(name, x.email)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                if !text.isEmpty { Text(text).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(2).fixedSize(horizontal: false, vertical: true) }
                if !value.isEmpty {
                    HStack(spacing: 6) {
                        Image(systemName: "clock").font(.mark(12, .semibold)).foregroundStyle(Palette.soft)
                        Text(verbatim: value.replacingOccurrences(of: "–", with: " – ")).font(.pt(15, .semibold)).monospacedDigit().foregroundStyle(Palette.ink).lineLimit(1)
                    }
                    .padding(.top, 1)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.leading, 10).padding(.trailing, 12).padding(.vertical, 12).frame(minHeight: 86).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private func rows<R: View>(@ViewBuilder _ row: @escaping (NelloShow.Item) -> R) -> some View {
        let items = show.items ?? []
        return VStack(alignment: .leading, spacing: 2) {
            ForEach(items.indices, id: \.self) { i in row(items[i]) }
            if let n = show.more, n > 0 { Text(T("und %d weitere", n)).font(Typo.small).foregroundStyle(Palette.soft).padding(.horizontal, 10).padding(.vertical, 8) }
        }
    }

    private func line<L: View, E: View>(title: String, small: String, day: String = "", late: Bool, value: String, @ViewBuilder lead: () -> L, @ViewBuilder tail: () -> E) -> some View {
        HStack(spacing: 12) {
            lead()
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(.pt(16, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                if !small.isEmpty || !day.isEmpty {
                    HStack(spacing: 8) {
                        if !small.isEmpty { Text(small).foregroundStyle(Palette.soft).lineLimit(1) }
                        // Nur der Tag wird rot, nie das Objekt.
                        if !day.isEmpty { Text(day).foregroundStyle(late ? Palette.danger : Palette.soft).fixedSize() }
                    }
                    .font(.pt(14, .medium))
                }
            }
            Spacer(minLength: 0)
            tail()
            if !value.isEmpty { Text(value).font(.pt(15, .semibold)).monospacedDigit().foregroundStyle(Palette.ink).fixedSize() }
        }
        .padding(.leading, 6).padding(.trailing, 10).padding(.vertical, 8).frame(minHeight: 54).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// Wo Nello nachgesehen hat: die echten Schritte aus der Antwort, leise und aufklappbar.
struct NelloLooked: View {
    let steps: [String]
    @State private var open = false
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button { Haptics.tap(); withAnimation(.schifta) { open.toggle() } } label: {
                HStack(spacing: 7) {
                    Image(systemName: "magnifyingglass").font(.mark(13, .semibold))
                    Text(T("Nachgesehen")).font(.pt(15, .medium))
                    Image(systemName: "chevron.down").font(.mark(10, .bold)).rotationEffect(.degrees(open ? 180 : 0))
                }
                .foregroundStyle(Palette.soft).frame(minHeight: 34).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            if open {
                VStack(alignment: .leading, spacing: 5) { ForEach(steps.indices, id: \.self) { i in Text(steps[i]).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) } }
                    .padding(.leading, 21).transition(.opacity)
            }
        }
    }
}

/// Liest eine Antwort vor, mit der natürlichsten Stimme, die das iPhone für die Sprache hat.
@MainActor
final class NelloReader: NSObject, ObservableObject, AVSpeechSynthesizerDelegate {
    @Published private(set) var reading = false
    private let voice = AVSpeechSynthesizer()
    override init() { super.init(); voice.delegate = self }

    func toggle(_ text: String) {
        if reading { stop(); return }
        let u = AVSpeechUtterance(string: text.replacingOccurrences(of: "•", with: "").replacingOccurrences(of: "(\\d{1,2}:\\d{2})\\s*[–-]\\s*(\\d{1,2}:\\d{2})", with: "$1 bis $2", options: .regularExpression))
        let code = L10n.shared.localeIdentifier.replacingOccurrences(of: "_", with: "-"), base = String(code.prefix(2))
        u.voice = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix(base) }.max { $0.quality.rawValue < $1.quality.rawValue } ?? AVSpeechSynthesisVoice(language: code)
        reading = true
        voice.speak(u)
    }
    func stop() { voice.stopSpeaking(at: .immediate); reading = false }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) { Task { @MainActor in self.reading = false } }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) { Task { @MainActor in self.reading = false } }
}

/// Leise Leiste unter der letzten Antwort: kopieren, vorlesen, noch einmal fragen, melden (Melden verlangt Apple für KI-Antworten).
struct NelloAnswerBar: View {
    let question: String
    let answer: String
    var again: (() -> Void)?
    @EnvironmentObject private var state: AppState
    @StateObject private var reader = NelloReader()
    @State private var copied = false
    @State private var asking = false
    @State private var sent = false

    var body: some View {
        HStack(spacing: 2) {
            key(copied ? "checkmark" : "square.on.square", copied ? T("Kopiert") : T("Kopieren")) {
                UIPasteboard.general.string = NelloText.plain(answer)
                copied = true
                Task { try? await Task.sleep(nanoseconds: 1_600_000_000); copied = false }
            }
            key(reader.reading ? "stop.fill" : "speaker.wave.2", reader.reading ? T("Anhalten") : T("Vorlesen")) { reader.toggle(NelloText.plain(answer)) }
            if let again { key("arrow.clockwise", T("Noch einmal fragen"), again) }
            key("hand.thumbsdown", T("Stimmt etwas nicht?")) { asking = true }.disabled(sent).opacity(sent ? 0.4 : 1)
            if sent { Text(T("Danke, wir sehen es uns an.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).padding(.leading, 6).transition(.opacity) }
        }
        .padding(.leading, -11)
        .animation(.schifta, value: sent)
        .onDisappear { reader.stop() }
        .confirmationDialog(T("Was stimmt nicht?"), isPresented: $asking, titleVisibility: .visible) {
            Button(T("Falsche Angabe")) { report(T("Falsche Angabe")) }
            Button(T("Falsch verstanden")) { report(T("Falsch verstanden")) }
            Button(T("Etwas anderes")) { report(T("Etwas anderes")) }
            Button(T("Abbrechen"), role: .cancel) {}
        }
    }

    private func key(_ symbol: String, _ label: String, _ run: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); run() } label: {
            Image(systemName: symbol).font(.mark(15, .medium)).foregroundStyle(Palette.soft).contentTransition(.symbolEffect(.replace)).frame(width: 40, height: 38).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }

    private func report(_ why: String) {
        sent = true
        Task {
            do { _ = try await state.api.raw("POST", "api/ai/report", body: ["question": question, "answer": answer, "why": why]) }
            catch { sent = false; state.notice = state.handle(error) }
        }
    }
}

/// Das Licht der Kugel auf der Seite. Solange Nello denkt, wandert es langsam.
struct NelloGlow: View {
    var busy = false
    var quiet = false
    @Environment(\.accessibilityReduceMotion) private var calm
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: !busy || calm)) { tl in
            let x = busy && !calm ? sin(tl.date.timeIntervalSinceReferenceDate * 0.9) * 0.16 : 0
            GeometryReader { g in
                let w = g.size.width, h = g.size.height
                ZStack {
                    EllipticalGradient(colors: [Color(hex: 0x6CB2FA).opacity(scheme == .dark ? 0.26 : 0.30), .clear], center: UnitPoint(x: 0.5 + x, y: 0.44), startRadiusFraction: 0, endRadiusFraction: 0.5)
                    EllipticalGradient(colors: [(scheme == .dark ? Color(hex: 0x96BEFF).opacity(0.10) : Color(hex: 0xF6E2C4).opacity(0.42)), .clear], center: UnitPoint(x: 0.74 - x, y: 0.34), startRadiusFraction: 0, endRadiusFraction: 0.36)
                }
                .frame(width: w * 1.3, height: h).offset(x: -w * 0.15)
            }
        }
        .opacity(quiet && !busy ? 0.7 : 1)
        .animation(.easeInOut(duration: 0.7), value: busy)
        .allowsHitTesting(false).accessibilityHidden(true)
    }
}
