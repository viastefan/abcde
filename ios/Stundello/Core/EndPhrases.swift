import Foundation

/// Abschluss-Sätze zum Schichtende (wie im Web, immer ein anderer, ohne direkte Wiederholung).
enum EndPhrases {
    private static let de = [
        "Alles erledigt. Jetzt beginnt dein Feierabend.", "Gute Arbeit. Der Rest des Tages gehört dir.",
        "Geschafft, und gut gemacht, wie immer.", "Deine Schicht ist im Kasten. Zeit für dich.",
        "Alles an seinem Platz. Du kannst loslassen.", "Starke Arbeit heute. Ruh dich aus.",
        "Du hast heute wieder den Unterschied gemacht.", "Schicht geschafft, Kopf frei. Schönen Feierabend!",
        "Deine Sorgfalt sieht man, auch heute wieder.", "Der Tag ist rund, dank dir.",
        "Verlässlich wie immer. Schönen Feierabend!", "Du kannst stolz auf heute sein.",
        "Ruhe dich aus. Du hast es dir verdient.", "Heute lief es, weil du da warst.",
    ]
    private static let en = [
        "All done. Now it's your time off.", "Good work. The rest of the day is yours.",
        "Done, and well done, as always.", "Your shift is in the bag. Time for you.",
        "Everything in its place. You can let go.", "Strong work today. Get some rest.",
        "You made a difference again today.", "Shift done, head clear. Enjoy your evening!",
        "Your care shows, again today.", "The day is complete, thanks to you.",
        "Reliable as ever. Enjoy your evening!", "You can be proud of today.",
        "Get some rest. You've earned it.", "It went well today, because you were there.",
    ]
    private static var last = -1

    static func next() -> String {
        let list = L10n.shared.code == "en" ? en : de
        var i = Int.random(in: 0..<list.count)
        if i == last { i = (i + 1) % list.count }
        last = i
        // Die deutschen Sätze sind zugleich die Schlüssel für Polnisch, Russisch, Arabisch und Albanisch.
        return L10n.shared.string(list[i])
    }
}
