import AVFoundation
import SwiftUI
import UIKit

/// Wofür die Kamera gerade gebraucht wird. Je Zweck sagt die App vorher, was mit dem Bild geschieht.
enum CameraUse: String {
    case photo, video, code, document, room

    /// Zeichen und Satz, höchstens drei.
    @MainActor var lines: [(String, String)] {
        switch self {
        case .photo:
            return [("camera", T("Für ein Foto zu dem, was du gerade meldest oder schickst.")),
                    ("lock", T("Gespeichert wird es erst, wenn du es abschickst.")),
                    ("person.2.slash", T("Bitte keine Personen ohne ihre Zustimmung fotografieren."))]
        case .video:
            return [("video", T("Für ein kurzes Video zu dem, was du gerade meldest oder schickst.")),
                    ("lock", T("Gespeichert wird es erst, wenn du es abschickst.")),
                    ("person.2.slash", T("Bitte keine Personen ohne ihre Zustimmung filmen."))]
        case .code:
            return [("qrcode.viewfinder", T("Die Kamera liest nur den Code am Raum.")),
                    ("lock", T("Es wird kein Bild gespeichert und nichts gesendet."))]
        case .document:
            return [("doc.viewfinder", T("Zum Einscannen eines Dokuments.")),
                    ("lock", T("Zugeschnitten wird auf dem iPhone, hochgeladen erst beim Abschicken."))]
        case .room:
            return [("cube.transparent", T("Für ein 3D-Modell des Raums.")),
                    ("lock", T("Das Modell bleibt auf dem iPhone. Übernommen werden nur die Namen der Räume.")),
                    ("person.2.slash", T("Bitte nur scannen, wenn alle im Raum einverstanden sind."))]
        }
    }
}

/// Vor der Kamera fragt die App selbst und sagt, was mit dem Bild geschieht (Stefan, 31.12.2026, 05:24: „Kamera muss davor fragen,
/// unbedingt Datenschutz streng beachten, überall bei so etwas"). Erst nach „Kamera öffnen" geht sie auf. Die Antwort gilt je Zweck
/// auf diesem Gerät; die Frage des iPhones nach der Erlaubnis kommt zusätzlich wie immer.
struct CameraGate<Camera: View>: View {
    let use: CameraUse
    @ViewBuilder let camera: () -> Camera
    @Environment(\.dismiss) private var dismiss
    @State private var open: Bool
    /// Die Kamera ist im iPhone gesperrt. Vorher stand dann nur ein schwarzes Bild da, ohne ein Wort (31.12.2026).
    @State private var blocked: Bool

    init(_ use: CameraUse, @ViewBuilder camera: @escaping () -> Camera) {
        self.use = use
        self.camera = camera
        _open = State(initialValue: UserDefaults.standard.bool(forKey: "kamera-" + use.rawValue))
        let now = AVCaptureDevice.authorizationStatus(for: .video)
        _blocked = State(initialValue: now == .denied || now == .restricted)
    }

    var body: some View {
        if !open { ask } else if blocked { off } else { camera() }
    }

    /// Erst die Frage des iPhones, dann die Kamera. Ohne Kamera (Simulator) wird nicht gefragt.
    private func allow() {
        guard AVCaptureDevice.authorizationStatus(for: .video) == .notDetermined, AVCaptureDevice.default(for: .video) != nil else { show(); return }
        Task {
            let yes = await AVCaptureDevice.requestAccess(for: .video)
            blocked = !yes
            show()
        }
    }
    private func show() { withAnimation(.schifta) { open = true } }

    private var off: some View {
        VStack(alignment: .leading, spacing: 0) {
            Spacer(minLength: 24)
            mark
            Text(T("Kamera ist aus")).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).padding(.top, 20)
            Text(T("Die Kamera ist nicht freigegeben. Erlaube sie in den Einstellungen des iPhones.")).font(Typo.body).foregroundStyle(Palette.soft)
                .fixedSize(horizontal: false, vertical: true).padding(.top, 8)
            Spacer(minLength: 24)
            VStack(spacing: 4) {
                PrimaryButton(title: T("Einstellungen öffnen"), solid: true) {
                    if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
                }
                cancel
            }
        }
        .padding(.horizontal, 24).padding(.bottom, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(Palette.paper.ignoresSafeArea())
    }

    private var mark: some View {
        Image(systemName: "camera").font(.mark(26, .semibold)).foregroundStyle(Palette.ink)
            .frame(width: 64, height: 64).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .accessibilityHidden(true)
    }

    private var cancel: some View {
        Button { dismiss() } label: {
            Text(T("Abbrechen")).font(.pt(17, .bold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 50).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private var ask: some View {
        VStack(alignment: .leading, spacing: 0) {
            Spacer(minLength: 24)
            mark
            Text(T("Kamera öffnen?")).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).padding(.top, 20)
            VStack(alignment: .leading, spacing: 14) {
                ForEach(Array(use.lines.enumerated()), id: \.offset) { _, line in
                    HStack(alignment: .top, spacing: 14) {
                        Image(systemName: line.0).font(.mark(17, .regular)).foregroundStyle(Palette.ink).frame(width: 26, height: 24)
                        Text(line.1).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
            .padding(.top, 18)
            Spacer(minLength: 24)
            VStack(spacing: 4) {
                PrimaryButton(title: T("Kamera öffnen"), solid: true) {
                    Haptics.tap()
                    UserDefaults.standard.set(true, forKey: "kamera-" + use.rawValue)
                    allow()
                }
                cancel
            }
        }
        .padding(.horizontal, 24).padding(.bottom, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(Palette.paper.ignoresSafeArea())
    }
}
