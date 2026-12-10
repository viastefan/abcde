import SwiftUI

// MARK: - Karten & Flächen

/// Inhalts-Karte im Schifta-System: Glas (iOS 26) bzw. Weiß + Haarlinie,
/// Radius 28, ruhiger Schatten. Kein Text-Schatten, keine Farbfläche.
struct SchiftaCard<Content: View>: View {
    @ViewBuilder var content: Content

    var body: some View {
        content
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .schiftaGlass()
    }
}

// MARK: - Knöpfe

/// Primär-Knopf: Schwarz, volle Breite, ganz rund (Web-Regel: Primär immer Schwarz).
struct SchiftaPrimaryButton: View {
    let title: String
    var systemImage: String? = nil
    var isLoading: Bool = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if isLoading {
                    ProgressView().tint(.white)
                } else if let systemImage {
                    Image(systemName: systemImage)
                }
                Text(title).font(.system(size: 17, weight: .semibold))
            }
            .frame(maxWidth: .infinity)
            .frame(height: 54)
        }
        .background(SchiftaTheme.ink, in: Capsule())
        .foregroundStyle(.white)
        .disabled(isLoading)
    }
}

/// Sekundär-Knopf: Glas-Kapsel (iOS 26 echt, darunter Material-Fallback über den Button-Stil).
struct SchiftaSecondaryButton: View {
    let title: String
    var systemImage: String? = nil
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if let systemImage { Image(systemName: systemImage) }
                Text(title).font(.system(size: 17, weight: .semibold))
            }
            .padding(.horizontal, 20)
            .frame(height: 54)
        }
        .schiftaGlassButton()
        .foregroundStyle(SchiftaTheme.ink)
    }
}

// MARK: - Status & Fortschritt

/// Kleiner Status-Punkt (Farbe trägt Bedeutung: Grün läuft/erledigt, Amber Pause, Blau aktiv).
struct StatusDot: View {
    let color: Color
    var size: CGFloat = 9
    var body: some View {
        Circle().fill(color).frame(width: size, height: size)
    }
}

/// Fortschritts-Ring wie in der Web-App (Aufgaben-Bereiche).
struct ProgressRing: View {
    let done: Int
    let total: Int
    var size: CGFloat = 44

    private var fraction: Double { total > 0 ? Double(done) / Double(total) : 0 }

    var body: some View {
        ZStack {
            Circle().stroke(SchiftaTheme.line, lineWidth: 4)
            Circle()
                .trim(from: 0, to: fraction)
                .stroke(SchiftaTheme.live, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text("\(done)/\(total)")
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(SchiftaTheme.ink)
        }
        .frame(width: size, height: size)
    }
}

/// Bereichs-Zeile mit Icon in seiner gedeckten Farbe (Farb-Lockerung 9. Dez. 2026).
struct AreaRow: View {
    let areaKey: String
    let label: String
    var done: Bool = false
    var condition: ConditionLevel? = nil

    var body: some View {
        let def = AreaCatalog.def(for: areaKey)
        HStack(spacing: 12) {
            Image(systemName: def.symbol)
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(def.color)
                .frame(width: 34, height: 34)
                .background(def.color.opacity(0.12), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            Text(label)
                .schiftaBody()
                .foregroundStyle(SchiftaTheme.ink)
                .strikethrough(done, color: SchiftaTheme.faint)
            Spacer()
            if let condition {
                StatusDot(color: condition.dotColor)
            }
            if done {
                Image(systemName: "checkmark.circle.fill")
                    .foregroundStyle(SchiftaTheme.live)
            }
        }
        .padding(.vertical, 6)
    }
}

// MARK: - Zustands-Skala (Reinigung)

extension ConditionLevel {
    /// Punkt-Farbe der Skala: Grün = leicht, Amber = normal, Rot = stark.
    var dotColor: Color {
        switch self {
        case .leicht: return SchiftaTheme.live
        case .normal: return SchiftaTheme.pause
        case .stark: return SchiftaTheme.danger
        }
    }
}

/// Verschmutzungs-Skala als Segment-Auswahl (leicht / normal / stark) —
/// dieselben Werte und Labels wie im Web (`CONDITION_LABELS`).
struct ConditionPicker: View {
    @Binding var selection: ConditionLevel?

    var body: some View {
        HStack(spacing: 8) {
            ForEach(ConditionLevel.allCases, id: \.self) { level in
                Button {
                    selection = level
                } label: {
                    HStack(spacing: 7) {
                        StatusDot(color: level.dotColor, size: 8)
                        Text(level.label)
                            .font(.system(size: 15, weight: .semibold))
                    }
                    .padding(.horizontal, 14)
                    .frame(height: 44)
                    .frame(maxWidth: .infinity)
                }
                .background(
                    selection == level ? SchiftaTheme.ink : SchiftaTheme.fill,
                    in: Capsule()
                )
                .foregroundStyle(selection == level ? .white : SchiftaTheme.ink)
            }
        }
    }
}

// MARK: - Zustände

/// Ruhiger Leer-Zustand: ein Gedanke pro Screen, keine Klein-Texte.
struct EmptyState: View {
    let symbol: String
    let title: String

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: symbol)
                .font(.system(size: 30, weight: .light))
                .foregroundStyle(SchiftaTheme.faint)
            Text(title)
                .schiftaSection()
                .foregroundStyle(SchiftaTheme.soft)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 36)
    }
}

/// Ehrlichkeits-Banner: Die App zeigt Vorschau-Daten, solange keine echte
/// Verbindung besteht (Demo-Modus) — sichtbar, nie versteckt.
struct PreviewBanner: View {
    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "eye")
            Text("Vorschau — Beispiel-Daten, keine echte Verbindung.")
                .font(.system(size: 13, weight: .medium))
        }
        .foregroundStyle(SchiftaTheme.warn)
        .padding(.horizontal, 14)
        .padding(.vertical, 9)
        .background(SchiftaTheme.warn.opacity(0.10), in: Capsule())
    }
}
