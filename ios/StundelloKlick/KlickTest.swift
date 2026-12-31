import UIKit
import XCTest

/// Tippt jede Taste der App an, die es finden kann (Stefan, 31.12.2026, 14:29: „dass wirklich alles funktioniert, bis aufs letzte Klicken").
/// Läuft auf GitHub gegen einen eigenen Prüf-Server (scripts/pruefserver.sh), nie gegen echte Daten. Ergebnis: Bilder und `klick.txt` in KLICK_DIR.
///
/// So geht es: Auf jedem Bildschirm liest es alle Tasten, tippt eine nach der anderen an und geht wieder zurück. Neue Bildschirme werden genauso
/// durchgegangen, bis zur vierten Ebene. Festgehalten wird, wenn die App abstürzt, einen Fehler zeigt, sich nichts tut oder kein Weg zurückführt.
final class KlickTest: XCTestCase {
    private let app = XCUIApplication()
    private let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    private let dir = ProcessInfo.processInfo.environment["KLICK_DIR"] ?? "/tmp/klick"
    private var role = ""
    private var room = CGRect(x: 0, y: 0, width: 393, height: 852)
    private var stop = Date()
    private var shots = 0
    private var taps = 0
    private var done: Set<String> = []
    private var screens: Set<String> = []
    private var walked: Set<String> = []
    private var tabs: [String] = []
    private var found: [String] = []

    /// Nie antippen: beendet die Prüfung oder verlässt das Gerät.
    private let never = ["Abmelden", "Konto löschen", "Demo beenden", "Demo verlassen", "Anrufen", "Diktieren", "Diktat", "Mitteilungen"]
    private let back = ["Zurück", "Schließen", "Abbrechen", "Fertig", "Später", "Nicht jetzt", "Nein", "Verwerfen", "Überspringen", "OK"]
    private let trouble = ["hat nicht geklappt", "Hat nicht geklappt", "Keine Verbindung", "keine Verbindung", "Bitte aktualisiere", "nicht erreichbar", "Internal", "undefined", "NaN", "null"]

    private struct Key { let label: String; let frame: CGRect; let kind: XCUIElement.ElementType }
    private struct Page { let keys: [Key]; let words: [String]; let sign: String }

    override func setUp() { continueAfterFailure = true; try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true) }

    func testLeitung() { run("leitung", "Als Leitung", ["Heute", "Team", "Objekte", "Plan", "Mehr"]) }
    func testMitarbeit() { run("mitarbeit", "Als Putzfee", ["Heute", "Aufgaben", "Plan", "Chat", "Mehr"]) }

    private func run(_ name: String, _ door: String, _ all: [String]) {
        role = name; tabs = all
        let minutes = Double(ProcessInfo.processInfo.environment["KLICK_MINUTEN"] ?? "20") ?? 20
        launch()
        guard enter(door) else { note("ABBRUCH", "Die Demo ließ sich nicht öffnen", []); shot("abbruch"); save(); XCTFail("Demo öffnet nicht"); return }
        let share = minutes * 60 / Double(tabs.count)
        for t in tabs {
            stop = Date().addingTimeInterval(share)
            guard tab(t) else { note("FEHLT", "Reiter \(t) nicht gefunden", []); continue }
            walk([t], 0)
        }
        save()
        XCTAssertFalse(found.contains { $0.hasPrefix("ABSTURZ") }, "Die App ist abgestürzt, siehe klick.txt")
    }

    private func launch() {
        app.launchEnvironment = ["STUNDELLO_SERVER": ProcessInfo.processInfo.environment["STUNDELLO_SERVER"] ?? "http://localhost:3113"]
        app.launchArguments = ["-AppleLanguages", "(de)", "-AppleLocale", "de_DE"]
        app.launch()
    }

    private func enter(_ door: String) -> Bool {
        let demo = app.buttons["Demo ansehen"]
        guard demo.waitForExistence(timeout: 40) else { return tab("Heute") }
        demo.tap()
        let pick = app.buttons[door]
        guard pick.waitForExistence(timeout: 10) else { return false }
        pick.tap()
        for _ in 0..<60 {
            Thread.sleep(forTimeInterval: 1.5); alerts()
            guard let p = page() else { continue }
            if let k = p.keys.first(where: { ["Überspringen", "Später", "Nicht jetzt"].contains($0.label) }) { tap(k); continue }
            if p.keys.contains(where: { $0.label.hasPrefix("Plan") && $0.frame.minY > room.height * 0.85 }) { return true }
        }
        return false
    }

    // MARK: Lesen

    /// Ein Abbild des ganzen Bildschirms: viel schneller, als jede Taste einzeln zu fragen.
    private func page() -> Page? {
        guard app.state == .runningForeground, let root = try? app.snapshot() else { return nil }
        var keys: [Key] = [], words: [String] = []
        if root.frame.width > 100 { room = root.frame }
        let room = room
        func visit(_ e: XCUIElementSnapshot) {
            let f = e.frame, seen = f.width > 3 && f.height > 3 && room.contains(CGPoint(x: f.midX, y: f.midY))
            if seen {
                switch e.elementType {
                case .button, .switch, .link, .cell, .segmentedControl, .menuItem, .slider, .toggle:
                    if e.isEnabled, !e.label.isEmpty { keys.append(Key(label: e.label, frame: f, kind: e.elementType)) }
                case .staticText, .textField, .textView: if !e.label.isEmpty { words.append(e.label) }
                default: break
                }
            }
            e.children.forEach(visit)
        }
        visit(root)
        // Uhrzeiten und Zahlen ändern sich von selbst: für den Vergleich zählen nur die Buchstaben.
        let sign = (words.prefix(14) + keys.prefix(10).map(\.label)).map { $0.filter { $0.isLetter } }.filter { $0.count > 2 }.joined(separator: "|")
        return Page(keys: keys, words: words, sign: String(sign.prefix(420)))
    }

    private func same(_ a: String, _ b: String) -> Bool {
        if a == b { return true }
        let x = Set(a.split(separator: "|")), y = Set(b.split(separator: "|"))
        guard !x.isEmpty, !y.isEmpty else { return false }
        return Double(x.intersection(y).count) / Double(min(x.count, y.count)) > 0.8 && abs(x.count - y.count) < 6
    }

    // MARK: Gehen

    private func walk(_ path: [String], _ depth: Int) {
        guard let first = page() else { return }
        let start = first.sign
        if screens.insert(String(start.prefix(160))).inserted { shot(path.joined(separator: " › ")) }
        check(first, path)
        var scrolls = 0
        while Date() < stop {
            guard let here = page() else { return }
            // Immer frisch lesen: nach einem Weg hin und zurück liegen die Tasten woanders. Die Leiste unten tippt nur `tab`.
            let low = bar(here)
            guard let k = here.keys.first(where: { k in
                !never.contains { k.label.contains($0) } && !back.contains(k.label) && !(low && k.frame.midY > room.height * 0.88) && !done.contains(id(path, k))
            }) else {
                if scrolls >= (depth == 0 ? 7 : 4) { return }
                scrolls += 1
                let before = here.keys.map(\.label)
                scroll()
                guard alive(path), let next = page(), next.keys.map(\.label) != before else { return }
                continue
            }
            done.insert(id(path, k)); tap(k); taps += 1
            Thread.sleep(forTimeInterval: 0.9); alerts()
            let way = path + [k.label]
            if alive(way) {
                guard let now = page() else { continue }
                check(now, way)
                if same(now.sign, start) { continue }
                // Dieselbe Seite über einen anderen Weg: einmal ansehen genügt.
                if depth < 3, walked.insert(String(now.sign.prefix(160))).inserted { walk(way, depth + 1) } else if screens.insert(String(now.sign.prefix(160))).inserted { shot(way.joined(separator: " › ")) }
            }
            guard returnHome(start, path) else { return }
        }
    }

    private func id(_ path: [String], _ k: Key) -> String { path.joined(separator: "/") + "/" + k.label.filter { !$0.isNumber } }

    private func scroll() {
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72)).press(forDuration: 0.02, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.28)))
        Thread.sleep(forTimeInterval: 0.7)
    }

    /// Die Leiste unten ist zu sehen: Hauptseite oder Unterseite, von hier kommt man überall hin.
    private func bar(_ p: Page) -> Bool { p.keys.filter { k in k.frame.midY > room.height * 0.85 && tabs.contains { k.label.hasPrefix($0) } }.count >= 3 }

    /// Zurück dorthin, woher der Tipp kam. Ohne die Leiste unten muss eine Taste oder ein Wisch aus der Seite führen, sonst ist es eine Sackgasse.
    private func returnHome(_ sign: String, _ path: [String]) -> Bool {
        for turn in 0..<6 {
            guard alive(path), let p = page() else { return reopen(path) }
            if same(p.sign, sign) { return true }
            if bar(p) { return reopen(path) }
            if let k = p.keys.filter({ back.contains($0.label) }).min(by: { $0.frame.minY < $1.frame.minY }) { tap(k) }
            else if turn % 2 == 0 {
                app.coordinate(withNormalizedOffset: CGVector(dx: 0.004, dy: 0.5)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.5)))
            } else {
                app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.1)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.95)))
            }
            Thread.sleep(forTimeInterval: 0.8); alerts()
        }
        if let p = page(), bar(p) { return reopen(path) }
        note("KEIN WEG ZURÜCK", page()?.words.prefix(4).joined(separator: ", ") ?? "", path); shot("kein-zurueck")
        app.terminate(); launch(); Thread.sleep(forTimeInterval: 4)
        return reopen(path)
    }

    /// Den Weg noch einmal gehen.
    private func reopen(_ path: [String]) -> Bool {
        guard tab(path[0]) else { return false }
        for label in path.dropFirst() {
            var k = page()?.keys.first { $0.label == label }
            for _ in 0..<4 where k == nil { scroll(); k = page()?.keys.first { $0.label == label } }
            guard let k else { return false }
            tap(k); Thread.sleep(forTimeInterval: 1.1); alerts()
        }
        return true
    }

    private func tab(_ name: String) -> Bool {
        for _ in 0..<4 {
            if let k = page()?.keys.filter({ $0.label.hasPrefix(name) && $0.frame.midY > room.height * 0.85 }).max(by: { $0.frame.minY < $1.frame.minY }) {
                tap(k); Thread.sleep(forTimeInterval: 0.5); tap(k); Thread.sleep(forTimeInterval: 1.6); return true
            }
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.1)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.95)))
            Thread.sleep(forTimeInterval: 1.5)
        }
        return false
    }

    private func tap(_ k: Key) { app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: k.frame.midX, dy: k.frame.midY)).tap() }

    /// Fragen des Systems (Standort, Kamera, Mitteilungen) ablehnen oder erlauben, damit es weitergeht.
    private func alerts() {
        guard board.alerts.firstMatch.exists else { return }
        for t in ["Beim Verwenden der App erlauben", "Erlauben", "Einmal erlauben", "Nicht erlauben", "OK", "Abbrechen", "Später"] {
            let b = board.alerts.buttons[t]
            if b.exists { b.tap(); Thread.sleep(forTimeInterval: 0.6); return }
        }
    }

    private func alive(_ path: [String]) -> Bool {
        switch app.state {
        case .runningForeground: return true
        case .notRunning:
            note("ABSTURZ", "Die App ist weg", path); launch(); Thread.sleep(forTimeInterval: 5); return false
        default:
            note("VERLÄSST DIE APP", "", path); app.activate(); Thread.sleep(forTimeInterval: 1.5); return app.state == .runningForeground
        }
    }

    // MARK: Festhalten

    private func check(_ p: Page, _ path: [String]) {
        for w in p.words where trouble.contains(where: { w.contains($0) }) {
            let text = String(w.prefix(140))
            if done.insert("fehler/" + (path.last ?? "") + text).inserted { note("FEHLER", text, path); shot("fehler") }
        }
        if p.words.isEmpty && p.keys.isEmpty, done.insert("leer/" + path.joined()).inserted { note("LEER", "Der Bildschirm zeigt nichts", path); shot("leer") }
    }
    private func note(_ kind: String, _ text: String, _ path: [String]) { found.append("\(kind) | \(path.joined(separator: " › ")) | \(text) | Bild \(role)-\(String(format: "%03d", shots))"); save() }
    private func shot(_ name: String) {
        let clean = name.map { $0.isLetter || $0.isNumber || $0 == "›" || $0 == " " ? $0 : "-" }.map(String.init).joined().prefix(90)
        let image = app.screenshot().image
        let small = UIGraphicsImageRenderer(size: CGSize(width: 330, height: 330 * image.size.height / max(1, image.size.width)), format: { let f = UIGraphicsImageRendererFormat(); f.scale = 1.5; return f }())
            .image { _ in image.draw(in: CGRect(x: 0, y: 0, width: 330, height: 330 * image.size.height / max(1, image.size.width))) }
        try? small.jpegData(compressionQuality: 0.72)?.write(to: URL(fileURLWithPath: "\(dir)/\(role)-\(String(format: "%03d", shots)) \(clean).jpg"))
        shots += 1
    }
    private func save() {
        let text = "Rolle \(role): \(taps) Tasten angetippt, \(screens.count) Bildschirme, \(found.count) Auffälligkeiten\n\n" + found.joined(separator: "\n") + "\n\nAngetippt:\n" + done.filter { !$0.hasPrefix("fehler/") }.sorted().joined(separator: "\n")
        try? text.write(toFile: "\(dir)/klick-\(role).txt", atomically: true, encoding: .utf8)
    }
}
