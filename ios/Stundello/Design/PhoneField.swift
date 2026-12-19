import SwiftUI

/// Telefonnummer mit Vorwahl davor (Stefan, 16.12.2026): Deutschland, Österreich oder Schweiz wählen,
/// dann nur noch die Nummer tippen. Gespeichert wird immer „+49 163 …". Andere Länder: mit + einfügen.
enum PhoneCode: String, CaseIterable, Identifiable {
    case DE, AT, CH
    var id: String { rawValue }
    var prefix: String { self == .DE ? "+49" : self == .AT ? "+43" : "+41" }
    var name: String { self == .DE ? T("Deutschland") : self == .AT ? T("Österreich") : T("Schweiz") }
    static var home: PhoneCode { PhoneCode(rawValue: Locale.current.region?.identifier ?? "") ?? .DE }

    /// Vorwahl und Rest. Ohne + gilt das Land des Geräts, eine fremde Vorwahl bleibt unangetastet (nil).
    static func split(_ raw: String, _ fallback: PhoneCode) -> (code: PhoneCode?, rest: String) {
        var s = raw.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("00") { s = "+" + s.dropFirst(2) }
        if s.hasPrefix("+") {
            guard let c = allCases.first(where: { s.hasPrefix($0.prefix) }) else { return (nil, s) }
            return (c, bare(String(s.dropFirst(3))))
        }
        return (fallback, bare(s))
    }

    static func join(_ code: PhoneCode, _ rest: String) -> String {
        let n = bare(rest)
        return n.isEmpty ? "" : code.prefix + " " + n
    }

    /// „(0)163" und „0163" ohne die Null, die fällt hinter der Vorwahl weg.
    private static func bare(_ s: String) -> String {
        var t = s.replacingOccurrences(of: "(0)", with: "").filter { $0.isNumber || " /-".contains($0) }
        while let f = t.first, f == "0" || !f.isNumber { t.removeFirst() }
        return t
    }
}

struct PhoneField<F: Hashable>: View {
    let hint: String
    @Binding var text: String
    let focus: FocusState<F?>.Binding
    let field: F
    /// Land gewechselt bei schon eingetragener Nummer: gleich speichern.
    var changed: () -> Void = {}
    @State private var picked: PhoneCode = .home

    private var parts: (code: PhoneCode?, rest: String) { PhoneCode.split(text, picked) }

    var body: some View {
        HStack(spacing: 10) {
            Menu {
                ForEach(PhoneCode.allCases) { c in
                    Button { pick(c) } label: {
                        if parts.code == c { Label("\(c.name) \(c.prefix)", systemImage: "checkmark") } else { Text("\(c.name) \(c.prefix)") }
                    }
                }
            } label: {
                HStack(spacing: 7) {
                    if let c = parts.code {
                        FlagView(country: c.rawValue).scaleEffect(22 / 54).frame(width: 22, height: 22)
                        Text(c.prefix).font(.pt(17, .bold)).monospacedDigit()
                    } else {
                        Image(systemName: "globe").font(.mark(17, .bold))
                    }
                    Image(systemName: "chevron.down").font(.mark(10, .heavy)).foregroundStyle(Palette.soft)
                }
                .foregroundStyle(Palette.ink).padding(.horizontal, 12).frame(minHeight: 44).background(Palette.fill, in: Capsule())
            }
            .accessibilityLabel(T("Vorwahl")).accessibilityValue(parts.code.map { "\($0.name) \($0.prefix)" } ?? "")
            TextField(hint, text: Binding(get: { parts.rest }, set: set))
                .font(.pt(18, .semibold)).foregroundStyle(Palette.ink)
                .keyboardType(.phonePad).textContentType(.telephoneNumber).autocorrectionDisabled()
                .focused(focus, equals: field)
                .frame(minHeight: 44)
        }
    }

    private func set(_ v: String) {
        let now = PhoneCode.split(v, parts.code ?? picked)
        if let c = now.code { picked = c; text = PhoneCode.join(c, now.rest) } else { text = now.rest }
    }

    private func pick(_ c: PhoneCode) {
        Haptics.select()
        let had = !parts.rest.isEmpty
        let rest = parts.code == nil ? "" : parts.rest
        picked = c
        text = PhoneCode.join(c, rest)
        if had { changed() }
    }
}
