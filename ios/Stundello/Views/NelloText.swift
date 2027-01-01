import SwiftUI

/// Nellos Antworten lesbar machen (Stefan, 28.12.2026, 13:21): Das Sprachmodell schreibt Fettdruck, Listen und kleine Tabellen als Markdown.
/// Hier wird daraus eine kurze Liste von Blöcken. Dieselben Regeln wie im Web (`lib/ai/md.ts`) und auf Android (`NelloText.kt`).
enum NelloText {
    enum Block: Equatable {
        case text(AttributedString)
        case head(AttributedString)
        case item(mark: String, inner: Bool, AttributedString)
        case table([[AttributedString]])

        var count: Int {
            switch self {
            case .text(let t), .head(let t): t.characters.count
            case .item(_, _, let t): t.characters.count
            case .table(let rows): rows.reduce(0) { $0 + $1.reduce(0) { $0 + $1.characters.count } }
            }
        }
    }

    private static func inline(_ s: String) -> AttributedString {
        let opts = AttributedString.MarkdownParsingOptions(interpretedSyntax: .inlineOnlyPreservingWhitespace)
        return (try? AttributedString(markdown: s, options: opts)) ?? AttributedString(s)
    }
    private static func cells(_ l: String) -> [AttributedString] {
        l.trimmingCharacters(in: CharacterSet(charactersIn: "| ")).components(separatedBy: "|").map { inline($0.trimmingCharacters(in: .whitespaces)) }
    }
    private static func find(_ pattern: String, _ s: String) -> [String]? {
        guard let r = try? NSRegularExpression(pattern: pattern), let m = r.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) else { return nil }
        return (0..<m.numberOfRanges).map { Range(m.range(at: $0), in: s).map { String(s[$0]) } ?? "" }
    }

    static func blocks(_ text: String) -> [Block] {
        var out: [Block] = []
        let lines = text.replacingOccurrences(of: "\r", with: "").components(separatedBy: "\n")
        var open = false
        var i = 0
        while i < lines.count {
            // Zitat-Zeichen „>" des Modells nie roh zeigen (01.01.2027).
            let l = lines[i].replacingOccurrences(of: #"^\s*(?:>\s?)+"#, with: "", options: .regularExpression), bare = l.trimmingCharacters(in: .whitespaces)
            i += 1
            if bare.isEmpty || bare.hasPrefix("```") || find("^([-*_])\\1{2,}$", bare) != nil { open = false; continue }
            if bare.hasPrefix("|"), bare.hasSuffix("|"), bare.count > 1, i < lines.count, lines[i].contains("-"), find("^\\s*\\|?[\\s:|-]+\\|?\\s*$", lines[i]) != nil {
                var rows = [cells(bare)]
                i += 1
                while i < lines.count {
                    let r = lines[i].trimmingCharacters(in: .whitespaces)
                    guard r.hasPrefix("|"), r.hasSuffix("|"), r.count > 1 else { break }
                    rows.append(cells(r))
                    i += 1
                }
                out.append(.table(rows)); open = false; continue
            }
            if let h = find("^#{1,6}\\s+(.+?)\\s*#*$", bare) { out.append(.head(inline(h[1]))); open = false; continue }
            if let m = find("^(\\s*)(?:([-*•])|(\\d{1,3})[.)](?!\\s+(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\\b))\\s+(.+)$", l) {
                out.append(.item(mark: m[3].isEmpty ? "" : m[3] + ".", inner: m[1].count >= 2, inline(m[4]))); open = false; continue
            }
            if open, case .text(let before)? = out.last { out[out.count - 1] = .text(before + AttributedString("\n") + inline(bare)) } else { out.append(.text(inline(bare))) }
            open = true
        }
        return out
    }

    /// Die Antwort als reiner Text: zum Kopieren und Vorlesen.
    static func plain(_ text: String) -> String {
        func flat(_ a: AttributedString) -> String { String(a.characters) }
        return blocks(text).map { (b: Block) -> String in
            switch b {
            case .text(let t), .head(let t): flat(t)
            case .item(let mark, let inner, let t): (inner ? "   " : "") + (mark.isEmpty ? "•" : mark) + " " + flat(t)
            case .table(let rows): rows.map { $0.map(flat).joined(separator: ", ") }.joined(separator: "\n")
            }
        }.joined(separator: "\n")
    }
}

/// Die Antwort auf der Seite: schreibt sich Wort für Wort, der Platz steht von Anfang an fest.
struct NelloAnswerText: View {
    let blocks: [NelloText.Block]
    let live: Bool
    @State private var shown = 0
    @State private var done = false
    @Environment(\.accessibilityReduceMotion) private var calm

    init(_ text: String, live: Bool) { blocks = NelloText.blocks(text); self.live = live }

    private var writing: Bool { live && !done && !calm }
    private func start(_ i: Int) -> Int { blocks[..<i].reduce(0) { $0 + $1.count } }

    private func cut(_ t: AttributedString, _ from: Int) -> AttributedString {
        guard writing else { return t }
        let n = max(0, min(t.characters.count, shown - from))
        guard n < t.characters.count else { return t }
        var out = t
        out[out.index(out.startIndex, offsetByCharacters: n)..<out.endIndex].swiftUI.foregroundColor = .clear
        return out
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(blocks.indices, id: \.self) { i in
                let from = start(i)
                switch blocks[i] {
                case .text(let t): Text(cut(t, from)).font(.pt(17, .medium)).lineSpacing(4.5)
                case .head(let t): Text(cut(t, from)).font(.pt(18, .bold)).tracking(-0.3).padding(.top, i == 0 ? 0 : 6).accessibilityAddTraits(.isHeader)
                case .item(let mark, let inner, let t):
                    HStack(alignment: .firstTextBaseline, spacing: mark.isEmpty ? 12 : 8) {
                        if mark.isEmpty { Circle().fill(Palette.calm).frame(width: 6, height: 6).offset(y: -3).accessibilityHidden(true) }
                        else { Text(mark).font(.pt(17, .semibold)).foregroundStyle(Palette.soft).monospacedDigit() }
                        Text(cut(t, from)).font(.pt(17, .medium)).lineSpacing(4.5).frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(.leading, inner ? 20 : 2)
                    .opacity(writing && shown <= from ? 0 : 1)
                    .accessibilityElement(children: .combine)
                case .table(let rows): table(rows).opacity(writing && shown <= from ? 0 : 1)
                }
            }
        }
        .foregroundStyle(Palette.ink).tint(Palette.good)
        .fixedSize(horizontal: false, vertical: true)
        .task {
            guard writing else { return }
            let total = blocks.reduce(0) { $0 + $1.count }
            let frames = max(6, Int(min(1.5, 0.2 + Double(total) * 0.011) * 30))
            for f in 1...frames {
                if Task.isCancelled { break }
                shown = total * f / frames
                if f % 4 == 0 { Haptics.tick(0.26) }
                try? await Task.sleep(nanoseconds: 33_000_000)
            }
            done = true
        }
    }

    private func table(_ rows: [[AttributedString]]) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            Grid(alignment: .leadingFirstTextBaseline, horizontalSpacing: 26, verticalSpacing: 12) {
                ForEach(rows.indices, id: \.self) { r in
                    GridRow {
                        ForEach(rows[r].indices, id: \.self) { c in
                            Text(rows[r][c]).font(.pt(r == 0 ? 14 : 15, r > 0 && c == 0 ? .semibold : .medium)).foregroundStyle(r == 0 ? Palette.soft : Palette.ink).monospacedDigit()
                        }
                    }
                }
            }
            .padding(16)
        }
        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(22)
    }
}
