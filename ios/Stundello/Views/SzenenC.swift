#if DEBUG
import SwiftUI

// Szenen 170 bis 179 (Agent C, 02.01.2027): Nello als Haupteingabe. Alles Beispieldaten auf dem Gerät.
//  170 Pille mit Orb, zu (Leitung) · 171 offen mit Vorschlägen (Leitung) · 172 offen mit Vorschlägen (Mitarbeit)
//  173 Eingabe-Pille auf „Beanstandungen" · 174 „Unfall melden": Feld offen, bleibt auf dem Gerät
//  175 Sprechen, Nello groß in der Mitte · 176 Sprechen, Satz mit Marken und Gesicht, „Freigeben" und „Im Chat weiter"
//  177 „Schicht starten" per Stimme: „Welche?" · 178 „Nello und Sprachmodell" neu · 179 Blatt „Was deine KI einträgt"
enum SzenenC {
    /// Diese Szenen zeigen die Sicht der Leitung. Die Rolle wird hier selbst gesetzt, unabhängig von der Liste in `SzenenSeiten`.
    private static let lead: Set<Int> = [170, 171, 173, 176, 178, 179]

    @MainActor @ViewBuilder
    static func seite(_ nr: Int, _ state: AppState) -> some View {
        Group {
            switch nr {
            case 170, 171, 172: MainTabView()
            case 173: ZStack { NavigationStack { ComplaintsNativeView() }; MiniSearch() }
            case 174: ZStack { NavigationStack { IncidentsNativeView() }; MiniSearch(open: true) }
            case 175: AvenVoiceView(sample: "")
            case 176: AvenVoiceView(sample: "Plane Lena am Freitag 17 bis 19 Uhr ins Büro am Stadtpark")
            case 177: AvenVoiceView(sample: "Schicht starten")
            case 178: NavigationStack { NelloModelPage() }
            default: NavigationStack { ConnectorsNativeView() }
            }
        }
        .onAppear {
            // „Welche?": zwei Einsätze heute, damit Nello nachfragen muss.
            if nr == 177 {
                let day = Fmt.dayKey(Date())
                state.schedule = [ScheduleEntry(id: "c1", date: day, startTime: "08:00", endTime: "11:00", title: "Reinigung", label: "Praxis Dr. Sommer"),
                                  ScheduleEntry(id: "c2", date: day, startTime: "14:00", endTime: "17:00", title: "Reinigung", label: "Büro am Stadtpark")]
            }
            guard lead.contains(nr), state.me?.role != "lead" else { return }
            state.me?.role = "lead"
            state.company?.isOwner = true
            state.company?.myMemberRole = "admin"
        }
    }

    /// Was zwei verbundene Dienste dürfen: bei Claude sind Ansagen aus, ChatGPT liest nur.
    nonisolated static var rechte: [String: Any] {
        let an: [String: Bool] = ["lesen": true, "planen": true, "aufgaben": true, "nachrichten": true, "eintragen": true, "verwalten": true]
        var claude = an, chatgpt = an
        claude["nachrichten"] = false; claude["verwalten"] = false
        for k in ["planen", "aufgaben", "nachrichten", "eintragen", "verwalten"] { chatgpt[k] = false }
        return ["rights": ["claude": claude, "chatgpt": chatgpt, "gemini": an, "muse": an, "cursor": an, "ki": an]]
    }
}
#endif
