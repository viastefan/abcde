import SwiftUI

/// Krankenkassen zur Auswahl (Stefan, 30.12.2026, 21:16: „große Liste, passend zum Standort, Standort selbst erkennen").
/// Die Region kommt aus der Postleitzahl im Formular, sonst aus der Adresse des ersten Objekts. Regionale Kassen (AOK, IKK) stehen oben,
/// darunter die bundesweit geöffneten. Die Liste ist eine Hilfe zum Antippen, keine amtliche Liste: jeder andere Name lässt sich eintragen.
enum Insurers {
    /// Bundesland aus den ersten zwei Ziffern der Postleitzahl (grob, an Landesgrenzen nicht exakt).
    static func land(zip: String) -> String? {
        guard let n = Int(zip.trimmingCharacters(in: .whitespaces).prefix(2)), zip.count >= 2 else { return nil }
        switch n {
        case 1, 2, 4, 8, 9: return "Sachsen"
        case 3, 14, 15, 16: return "Brandenburg"
        case 6, 39: return "Sachsen-Anhalt"
        case 7, 98, 99: return "Thüringen"
        case 10, 12, 13: return "Berlin"
        case 17, 18, 19: return "Mecklenburg-Vorpommern"
        case 20, 22: return "Hamburg"
        case 23, 24, 25: return "Schleswig-Holstein"
        case 28: return "Bremen"
        case 21, 26, 27, 29, 30, 31, 37, 38, 49: return "Niedersachsen"
        case 32, 33, 40, 41, 42, 44, 45, 46, 47, 48, 50, 51, 52, 53, 57, 58, 59: return "Nordrhein-Westfalen"
        case 34, 35, 36, 60, 61, 63, 64, 65: return "Hessen"
        case 54, 55, 56, 67: return "Rheinland-Pfalz"
        case 66: return "Saarland"
        case 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 88, 89: return "Baden-Württemberg"
        case 80, 81, 82, 83, 84, 85, 86, 87, 90, 91, 92, 93, 94, 95, 96, 97: return "Bayern"
        default: return nil
        }
    }

    static let regional: [String: [String]] = [
        "Bayern": ["AOK Bayern"],
        "Baden-Württemberg": ["AOK Baden-Württemberg"],
        "Hessen": ["AOK Hessen", "IKK Südwest"],
        "Niedersachsen": ["AOK Niedersachsen"],
        "Bremen": ["AOK Bremen/Bremerhaven", "IKK gesund plus"],
        "Hamburg": ["AOK Rheinland/Hamburg"],
        "Schleswig-Holstein": ["AOK NordWest"],
        "Nordrhein-Westfalen": ["AOK Rheinland/Hamburg", "AOK NordWest"],
        "Rheinland-Pfalz": ["AOK Rheinland-Pfalz/Saarland", "IKK Südwest"],
        "Saarland": ["AOK Rheinland-Pfalz/Saarland", "IKK Südwest"],
        "Berlin": ["AOK Nordost", "IKK Brandenburg und Berlin"],
        "Brandenburg": ["AOK Nordost", "IKK Brandenburg und Berlin"],
        "Mecklenburg-Vorpommern": ["AOK Nordost"],
        "Sachsen": ["AOK PLUS"],
        "Thüringen": ["AOK PLUS"],
        "Sachsen-Anhalt": ["AOK Sachsen-Anhalt", "IKK gesund plus"],
    ]

    static let nationwide: [String] = [
        "Techniker Krankenkasse (TK)", "BARMER", "DAK-Gesundheit", "KKH Kaufmännische Krankenkasse", "IKK classic", "KNAPPSCHAFT",
        "hkk Krankenkasse", "HEK – Hanseatische Krankenkasse", "BIG direkt gesund", "SBK Siemens-Betriebskrankenkasse", "mhplus Krankenkasse",
        "Audi BKK", "BKK firmus", "mkk – meine krankenkasse", "pronova BKK", "Mobil Krankenkasse", "VIACTIV Krankenkasse", "Bosch BKK", "BKK24",
        "Salus BKK", "Debeka BKK", "R+V Betriebskrankenkasse", "energie-BKK", "BKK ProVita", "Heimat Krankenkasse", "IKK – Die Innovationskasse",
        "BAHN-BKK", "Novitas BKK", "vivida bkk", "SECURVITA Krankenkasse", "BERGISCHE Krankenkasse", "BKK Linde", "BKK Gildemeister Seidensticker",
        "WMF Betriebskrankenkasse", "SKD BKK", "BKK Pfalz", "BKK Freudenberg", "Continentale Betriebskrankenkasse", "BKK Scheufelen",
        "BKK Faber-Castell & Partner", "BKK Werra-Meissner", "BKK Technoform", "TUI BKK", "BKK ZF & Partner", "BKK exklusiv", "BKK EUREGIO",
        "BKK Diakonie", "BKK Herkules", "BKK Public", "BKK Wirtschaft & Finanzen", "Landwirtschaftliche Krankenkasse (SVLFG)",
    ]

    static var allRegional: [String] { Array(Set(regional.values.flatMap { $0 })).sorted() }
}

/// Blatt zur Wahl der Krankenkasse: oben suchen, darunter die Kassen der Region, dann alle anderen. Passt keine, zählt der getippte Name.
struct InsurerPickSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @Binding var name: String
    /// Postleitzahl aus dem Formular; leer = aus der Adresse des ersten Objekts.
    let zip: String
    @State private var query = ""
    @FocusState private var typing: Bool

    private var land: String? {
        if let l = Insurers.land(zip: zip) { return l }
        // Aus der Adresse eines Objekts: die erste fünfstellige Zahl ist die Postleitzahl.
        for s in state.sites {
            if let line = s.addressLine, let r = line.range(of: "\\b\\d{5}\\b", options: .regularExpression), let l = Insurers.land(zip: String(line[r])) { return l }
        }
        return nil
    }
    private func hit(_ list: [String]) -> [String] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        return q.isEmpty ? list : list.filter { $0.lowercased().contains(q) }
    }
    private var near: [String] { hit(land.flatMap { Insurers.regional[$0] } ?? []) }
    private var rest: [String] {
        let mine = Set(land.flatMap { Insurers.regional[$0] } ?? [])
        // Beim Suchen auch die regionalen Kassen der anderen Länder, sonst findet „AOK" nur die eigene.
        let others = query.trimmingCharacters(in: .whitespaces).isEmpty ? [] : Insurers.allRegional.filter { !mine.contains($0) }
        return hit(Insurers.nationwide + others)
    }
    private var typed: String { query.trimmingCharacters(in: .whitespaces) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(T("Deine Krankenkasse")).sheetTitle()
                    Text(land.map { T("Zuerst die Kassen für %@.", $0) } ?? T("Trag die Postleitzahl ein, dann stehen die Kassen deiner Region oben.")).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                HStack(spacing: 10) {
                    Image(systemName: "magnifyingglass").font(.mark(15, .semibold)).foregroundStyle(Palette.soft)
                    TextField(T("Kasse suchen"), text: $query).focused($typing).autocorrectionDisabled().font(.pt(17, .medium)).submitLabel(.done)
                        .onSubmit { if !typed.isEmpty, near.isEmpty, rest.isEmpty { take(typed) } }
                }
                .padding(.horizontal, 16).frame(minHeight: 50).background(Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                if !near.isEmpty { group(T("In deiner Region"), near) }
                if !rest.isEmpty { group(near.isEmpty && typed.isEmpty ? T("Krankenkassen") : T("Bundesweit"), rest) }
                // Nichts gefunden oder ein anderer Name: der getippte Text zählt.
                if !typed.isEmpty, !(near + rest).contains(where: { $0.caseInsensitiveCompare(typed) == .orderedSame }) {
                    Button { take(typed) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "plus").font(.mark(15, .bold)).foregroundStyle(Palette.ink).frame(width: 38, height: 38).background(Palette.ink.opacity(0.06), in: Circle())
                            Text(T("„%@“ eintragen", typed)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, 14).frame(minHeight: 58).cardGround(22).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 30)
        }
        .scrollDismissesKeyboard(.interactively)
        .pageBackground()
        .animation(.schifta, value: query)
    }

    private func group(_ title: String, _ list: [String]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).sectionHead()
            VStack(spacing: 0) {
                ForEach(list, id: \.self) { n in
                    Button { take(n) } label: {
                        HStack(spacing: 12) {
                            Text(n).font(Typo.row).foregroundStyle(Palette.ink).multilineTextAlignment(.leading)
                            Spacer(minLength: 8)
                            if n == name { Image(systemName: "checkmark").font(.mark(15, .bold)).foregroundStyle(Palette.calm) }
                        }
                        .padding(.horizontal, 16).frame(minHeight: 54).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(n == name ? .isSelected : [])
                }
            }
            .padding(.vertical, 4).cardGround(24).environment(\.onCard, true)
        }
    }

    private func take(_ n: String) {
        Haptics.select()
        name = n
        dismiss()
    }
}
