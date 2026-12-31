import SwiftUI

/// Figuren als Profilbild (Stefan, 31.12.2026, 02:39): das weiche S in vielen Rollen. Wer noch kein Bild gewählt hat, bekommt eine,
/// passend zur Rolle: Mitarbeit eine aus der Reinigung, Leitung eine im Anzug. Welche, entscheidet die E-Mail-Adresse, damit jede
/// Person auf jedem Gerät dieselbe Figur hat. Die Figuren stehen frei, ohne Kreis und ohne Grund darum.
/// Der eine echte Nello ist der weiße (`nello-*`); er steht als eigene Gruppe zur Wahl.
enum Figures {
    struct Group: Identifiable {
        let id: String
        let title: String
        let names: [String]
    }

    private static func row(_ sheet: String, _ r: Int, skip: Set<Int> = []) -> [String] {
        (0..<10).filter { !skip.contains($0) }.map { "fig-\(sheet)\(r)\($0)" }
    }

    static let clean: [String] = ["fig-schuerze", "fig-wagen"] + row("b", 2)
    static let office: [String] = ["fig-anzug"] + row("b", 3)
    static let free: [String] = ["fig-hut"] + row("b", 1) + row("b", 4) + row("b", 5, skip: [4])
    static let colour: [String] = row("f", 1) + row("f", 2) + row("f", 3) + row("f", 4) + row("f", 5, skip: [2])
    static let nello: [String] = ["nello-steht", "nello-winkt", "nello-daumen"]

    /// Die Gruppen in der Auswahl; die zur eigenen Rolle passende steht vorn.
    static func groups(lead: Bool) -> [Group] {
        let work = Group(id: "reinigung", title: T("Reinigung"), names: clean)
        let desk = Group(id: "buero", title: T("Büro"), names: office)
        return (lead ? [desk, work] : [work, desk]) + [
            Group(id: "freizeit", title: T("Freizeit"), names: free),
            Group(id: "bunt", title: T("Bunt"), names: colour),
            Group(id: "nello", title: T("Nello"), names: nello),
        ]
    }

    /// Die Figur, die jemand ohne eigenes Bild bekommt. Gleiche Adresse, gleiche Figur.
    static func standard(_ email: String, lead: Bool) -> String {
        let set = lead ? office : clean
        var h: UInt32 = 2_166_136_261
        for b in email.lowercased().utf8 { h = (h ^ UInt32(b)) &* 16_777_619 }
        return set[Int(h % UInt32(set.count))]
    }

    private static let key = "figur"
    /// Die selbst gewählte Figur auf diesem Gerät, für den Grund der eigenen Karte.
    static var chosen: String? {
        get { UserDefaults.standard.string(forKey: key) }
        set { if let newValue { UserDefaults.standard.set(newValue, forKey: key) } else { UserDefaults.standard.removeObject(forKey: key) } }
    }

    /// Die Figur als Bild zum Hochladen: frei auf durchsichtigem Grund, mit etwas Rand, damit kein runder Ausschnitt sie anschneidet.
    static func picture(_ name: String, side: CGFloat = 512) -> String? {
        guard let img = UIImage(named: name) else { return nil }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = false
        let inner = side * 0.9
        let out = UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: format).image { _ in
            img.draw(in: CGRect(x: (side - inner) / 2, y: (side - inner) / 2, width: inner, height: inner))
        }
        guard let data = out.pngData() else { return nil }
        return "data:image/png;base64," + data.base64EncodedString()
    }
}

/// Grund der eigenen Karte (Stefan, 31.12.2026, 02:39): dezentes weißes Liquid, darin die Figur weiß und plastisch eingelassen.
struct FigureGround: View {
    let figure: String
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack(alignment: .trailing) {
            LiquidWhite()
            Image(figure).resizable().interpolation(.high).scaledToFit()
                .saturation(0)
                .brightness(scheme == .dark ? -0.08 : 0.24)
                .contrast(0.78)
                .opacity(scheme == .dark ? 0.2 : 0.46)
                .frame(width: 236, height: 236)
                .rotationEffect(.degrees(-7))
                .offset(x: 52, y: 22)
                .accessibilityHidden(true)
        }
    }
}
