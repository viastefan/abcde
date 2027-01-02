#if DEBUG
import SwiftUI

// Szenen 150 bis 159 (Agent A, 02.01.2027): Konto, Rollen, Tarif. Alles Beispieldaten auf dem Gerät.
//  150 Karte „Arbeitgeber" als Kraft (fremde Firma, zwei Ansprechpersonen) · 151 dieselbe Karte bei der eigenen Firma in der Mitarbeitersicht
//  152 „Mehr" der Leitung: Wechsel der Ansicht, Ultra mit leicht gefärbter Karte, „Tarif verwalten" · 153 „Mehr" in der Mitarbeitersicht (Plus)
//  154 Firma hinzufügen, leer · 155 Firma hinzufügen, falscher Code (Fehler in einer Zeile)
//  156, 157, 158 Tarif-Blatt bei Free, Plus, Ultra (Nello je Tarif) · 159 Leitung am Objekt
enum SzenenA {
    private static func lies<T: Decodable>(_ any: Any) -> T? {
        guard let d = try? JSONSerialization.data(withJSONObject: any) else { return nil }
        return try? JSONDecoder().decode(T.self, from: d)
    }

    /// Konto und Firma der Szene, unabhängig von der Liste in `SzenenSeiten`. `owner`: das Konto führt die Firma.
    /// `staff`: die Leitung sieht die Mitarbeitersicht. Das gilt nur für dieses Bild und wird nicht gemerkt.
    @MainActor private static func stelle(_ state: AppState, owner: Bool, tarif: String, staff: Bool = false) {
        let me: [String: Any] = ["name": owner ? "Stefan Huber" : "Lena Hofer", "email": owner ? "leitung@beispiel.de" : "lena@beispiel.de", "role": owner ? "lead" : "solo"]
        if let m: MeUser = lies(me) { state.me = m }
        let orte: [[String: Any]] = [
            ["name": "Praxis Dr. Sommer", "street": "Altstadt 12", "zip": "84028", "city": "Landshut", "lat": 48.5369, "lng": 12.1522, "radiusM": 150, "leads": ["leitung@beispiel.de"]],
            ["name": "Büro am Stadtpark", "street": "Luitpoldstraße 26", "zip": "84034", "city": "Landshut", "lat": 48.5436, "lng": 12.1389, "radiusM": 150],
            ["name": "Kita Sonnenhof", "street": "Ringelstecherwiese 4", "zip": "84036", "city": "Kumhausen", "lat": 48.5270, "lng": 12.1660, "radiusM": 150]]
        let leute: [[String: Any]] = [
            ["name": "Stefan Huber", "email": "leitung@beispiel.de", "role": "lead", "memberRole": "admin"],
            ["name": "Marta Lang", "email": "marta@beispiel.de", "role": "lead", "memberRole": "admin"],
            ["name": "Lena Hofer", "email": "lena@beispiel.de", "memberRole": "worker"],
            ["name": "Anna Berger", "email": "anna@beispiel.de", "memberRole": "worker"]]
        let firma: [String: Any] = ["company": ["id": "beispiel", "name": "Glanzwerk Landshut", "ownerEmail": "leitung@beispiel.de", "tarif": tarif, "meinTarif": tarif,
                                                "tarifVon": owner ? "selbst" : "firma", "industry": "Reinigung", "sites": orte] as [String: Any],
                                    "isOwner": owner, "myMemberRole": owner ? "admin" : "worker", "members": leute]
        if let c: CompanyResponse = lies(firma) { state.company = c }
        if state.staffView != staff { state.staffView = staff }
        // Nur für dieses Bild: auf dem Gerät bleibt die Ansicht der Leitung gemerkt, sonst stünden alle späteren Szenen in der Mitarbeitersicht.
        UserDefaults.standard.set(false, forKey: "schifta.sicht-kraft")
    }

    @MainActor @ViewBuilder
    static func seite(_ nr: Int, _ state: AppState) -> some View {
        Group {
            switch nr {
            case 150, 151: NavigationStack { ScrollView { VStack(alignment: .leading, spacing: 34) { EmployerCard() }.padding(20) }.pageBackground() }
            case 152, 153: SettingsView()
            case 154: Blatt { AddFirmSheet(canFound: true).fittedSheet() }
            case 155: Blatt { AddFirmSheet(canFound: true, sample: "K7M2QX", sampleError: T("Diesen Code gibt es nicht.")).fittedSheet() }
            case 156, 157, 158: Blatt { PlanBookSheet().fittedSheet() }
            default: Blatt { SiteLeadsSheet(site: "Praxis Dr. Sommer", sample: ["leitung@beispiel.de"]).fittedSheet() }
            }
        }
        .onAppear {
            switch nr {
            case 150: stelle(state, owner: false, tarif: "team")
            case 151: stelle(state, owner: true, tarif: "team", staff: true)
            case 152: stelle(state, owner: true, tarif: "ultra")
            case 153: stelle(state, owner: true, tarif: "team", staff: true)
            case 154, 155: stelle(state, owner: false, tarif: "free")
            case 156: stelle(state, owner: true, tarif: "free")
            case 157: stelle(state, owner: true, tarif: "team")
            case 158: stelle(state, owner: true, tarif: "ultra")
            default: stelle(state, owner: true, tarif: "ultra")
            }
        }
    }

    /// Ein Fenster über einer Seite. Es geht erst auf, wenn Konto und Firma der Szene stehen.
    private struct Blatt<C: View>: View {
        @ViewBuilder let inhalt: () -> C
        @State private var offen = false
        var body: some View {
            WelcomeView().sheet(isPresented: $offen) { inhalt() }
                .onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { offen = true } }
        }
    }
}
#endif
