import QuickLook
import SwiftUI

/// Vom Mitarbeiter zum Inhaber (Stefan, 16.12.2026). Normal bleibt die bisherige Stelle daneben
/// bestehen. Nur wer ganz wechselt, verliert den Zugang, und das erst nach PDF-Angebot und getipptem Wort.
struct OwnCompanySheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var leave = false
    @State private var typed = ""
    @State private var busy = false
    @State private var error: String?

    private var old: String? { state.company?.company?.name }
    private var word: String { T("LÖSCHEN") }
    private var ready: Bool {
        !name.trimmingCharacters(in: .whitespaces).isEmpty && (!leave || typed.trimmingCharacters(in: .whitespaces).uppercased() == word)
    }

    var body: some View {
        FormSheet(title: T("Eigene Firma"), button: leave ? T("Wechseln und Stelle beenden") : T("Firma anlegen"), ready: ready, busy: busy, error: error, go: send) {
            FormHero(hint: T("Name deiner Firma"), text: $name)
            if let old {
                VStack(spacing: 10) {
                    choice(false, T("Stelle behalten"), T("Du bleibst bei %@ und wechselst oben im Profil hin und her. Nichts geht verloren.", old))
                    choice(true, T("Ganz wechseln"), T("Dein Zugang zu %@ endet sofort.", old))
                }
                if leave {
                    VStack(alignment: .leading, spacing: 16) {
                        Text(T("Plan, Aufgaben und Chat dort siehst du danach nicht mehr. Deine Arbeitszeiten behält die Firma, das schreibt das Gesetz vor. Sichere dir vorher alles.")).font(Typo.body).foregroundStyle(Palette.soft)
                            .fixedSize(horizontal: false, vertical: true)
                        AllPdfButton(soft: true)
                        Text(T("Tippe %@ ein, wenn du sicher bist.", word)).font(Typo.strong).foregroundStyle(Palette.danger)
                        TextField(word, text: $typed).textInputAutocapitalization(.characters).autocorrectionDisabled().fieldStyle()
                    }
                    .padding(20).cardGround()
                    .transition(.opacity)
                }
            }
        }
    }

    private func choice(_ value: Bool, _ title: String, _ text: String) -> some View {
        let on = leave == value
        return Button { Haptics.select(); withAnimation(.schifta) { leave = value; typed = "" } } label: {
            HStack(alignment: .top, spacing: 14) {
                Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.mark(22, .bold)).foregroundStyle(on ? Palette.ink : Palette.faint)
                VStack(alignment: .leading, spacing: 4) {
                    Text(title).font(.pt(18, .heavy)).foregroundStyle(Palette.ink)
                    Text(text).font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
            }
            .padding(20).frame(maxWidth: .infinity, alignment: .leading)
            .background(on ? Palette.fill : Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    private func send() {
        guard ready, !busy else { return }
        busy = true; error = nil
        Task {
            defer { busy = false }
            do {
                _ = try await state.api.raw("POST", "api/company", body: ["action": "create", "name": name.trimmingCharacters(in: .whitespaces), "mode": leave ? "leave" : "keep", "confirm": leave ? "LÖSCHEN" : ""])
                Haptics.notify(.success)
                dismiss()
                await state.reloadAccount()
                // Neue Rolle, neue Einführung: nach Land und alten Daten wurde beim Anmelden als Kraft nie gefragt. Erst wenn dieses Blatt zu ist.
                try? await Task.sleep(for: .milliseconds(700))
                let mail = Substring((state.me?.email ?? "").lowercased())
                let seen = (UserDefaults.standard.string(forKey: "schifta.onboarded") ?? "").split(separator: ",").filter { $0 != mail }
                UserDefaults.standard.set(seen.joined(separator: ","), forKey: "schifta.onboarded")
            } catch { self.error = state.handle(error) }
        }
    }
}

/// Ein Tipp, alles in einer Datei: Übersicht, Rechnungen und Belege (`api/export/pdf?kind=all`).
struct AllPdfButton: View {
    /// Als Zeile in „Mehr" statt als Taste.
    var row = false
    /// Grau, wenn darunter schon die blaue Haupttaste steht.
    var soft = false
    @EnvironmentObject private var state: AppState
    @State private var busy = false
    @State private var file: URL?

    var body: some View {
        Button { load() } label: {
            if row {
                HStack {
                    RowLabel(symbol: "doc.text.fill", title: T("Alles als eine PDF"))
                    if busy { ProgressView().tint(Palette.ink) }
                }
                .padding(.horizontal, 12)
            } else {
                HStack(spacing: 10) {
                    if busy { ProgressView().tint(soft ? Palette.ink : Palette.keyGlyph) } else { Image(systemName: "arrow.down.doc.fill").font(.mark(17, .bold)) }
                    Text(T("Alles als eine PDF")).font(Typo.strong)
                }
                .foregroundStyle(soft ? Palette.ink : Palette.keyGlyph).frame(maxWidth: .infinity, minHeight: 48).background(soft ? AnyShapeStyle(Palette.fill) : Palette.key, in: Capsule())
            }
        }
        .buttonStyle(PressStyle()).disabled(busy)
        .quickLookPreview($file)
    }

    private func load() {
        busy = true
        Haptics.tap()
        Task {
            defer { busy = false }
            do { file = try await state.api.download("GET", "api/export/pdf", query: ["kind": "all"], fallbackName: "alles-von-mir.pdf"); Haptics.notify(.success) }
            catch { state.notice = state.handle(error) }
        }
    }
}
