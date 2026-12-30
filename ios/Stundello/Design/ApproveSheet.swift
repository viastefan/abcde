import SwiftUI

/// Vor jeder Zustimmung ein ruhiges Blatt mit der Sache selbst (Stefan, 30.12.2026, 03:00: „egal wo ich auf Zustimmen klicke, kommt immer
/// so ein Pop-up mit der jeweiligen Logik"). Oben wer und was, darunter die Fakten, dann was die Zustimmung auslöst. Die Tasten haften unten.
struct ApproveAsk: Identifiable {
    let id = UUID()
    /// Frage als Titel, z. B. „Urlaub genehmigen?".
    var title: String
    var name: String?
    var email: String?
    /// Zeile unter dem Namen, z. B. Art und Zeitraum.
    var line: String?
    var rows: [(String, String)] = []
    /// Was danach passiert, je Zeile ein Satz. Nur was der Server wirklich tut.
    var effects: [String] = []
    /// Etwas, das man vorher wissen muss (in zartem Rot).
    var warning: String?
    var button: String = T("Zustimmen")
    var run: () -> Void
}

struct ApproveSheet: View {
    let ask: ApproveAsk
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Text(ask.title).font(.pt(24, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                if let name = ask.name {
                    HStack(spacing: 12) {
                        Avatar(name: name, size: 48, email: ask.email, live: false)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                            if let l = ask.line { Text(l).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                        }
                        Spacer(minLength: 0)
                    }
                } else if let l = ask.line {
                    Text(l).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                if !ask.rows.isEmpty {
                    VStack(spacing: 12) {
                        ForEach(Array(ask.rows.enumerated()), id: \.offset) { _, r in
                            HStack(alignment: .firstTextBaseline, spacing: 14) {
                                Text(r.0).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                                Spacer(minLength: 0)
                                Text(r.1).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).multilineTextAlignment(.trailing)
                            }
                        }
                    }
                    .padding(16).frame(maxWidth: .infinity).background(Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
                if !ask.effects.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        Text(T("Das passiert danach")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
                        ForEach(Array(ask.effects.enumerated()), id: \.offset) { i, e in
                            HStack(alignment: .top, spacing: 12) {
                                Text("\(i + 1)").font(.fixed(13, .bold)).monospacedDigit().foregroundStyle(Spark.blue)
                                    .frame(width: 26, height: 26).background(Spark.blue.opacity(0.12), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                                Text(e).font(.pt(16, .regular)).foregroundStyle(Palette.ink).lineSpacing(2)
                                    .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading).padding(.top, 2)
                            }
                        }
                    }
                }
                if let w = ask.warning {
                    Text(w).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                        .padding(.horizontal, 16).padding(.vertical, 13).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
            }
            .padding(.horizontal, 24).padding(.top, 28).padding(.bottom, 16)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            HStack(spacing: 10) {
                Button { Haptics.tap(); dismiss() } label: {
                    Text(T("Abbrechen")).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                }
                Button { Haptics.firm(); dismiss(); ask.run() } label: {
                    Text(ask.button).font(Typo.strong).foregroundStyle(Palette.startGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.action, in: Capsule())
                }
            }
            .buttonStyle(PressStyle()).padding(.horizontal, 24).padding(.top, 10).padding(.bottom, 12)
        }
    }
}

extension View {
    /// Blatt in halber Höhe, lässt sich bei viel Inhalt ganz aufziehen.
    func approveSheet(_ ask: Binding<ApproveAsk?>) -> some View {
        sheet(item: ask) { a in ApproveSheet(ask: a).presentationDetents([.medium, .large]).schiftaSheet() }
    }
}
