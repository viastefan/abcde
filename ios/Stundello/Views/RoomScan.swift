import QuickLook
import SwiftUI

#if canImport(RoomPlan) && !targetEnvironment(simulator)
import RoomPlan
#endif

/// Ein Objekt genau vermessen (Stefan, 15.12.2026): mit dem Sensor der Pro-Modelle entsteht ein
/// 3D-Modell mit Wänden, Türen und Möbeln. Apple RoomPlan, das Modell bleibt auf dem iPhone.
struct RoomScanFlow: View {
    /// Erkannte Bereiche als Namen.
    let done: ([String]) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var stop = false
    @State private var model: URL?
    @State private var names: [String] = []
    @State private var look: URL?
    /// Der Scan ist vorbei, auch wenn kein Modell entstanden ist: sonst stünde „Das Modell entsteht" für immer da.
    @State private var over = false

    static var supported: Bool {
        #if canImport(RoomPlan) && !targetEnvironment(simulator)
        return RoomCaptureSession.isSupported
        #else
        return false
        #endif
    }

    var body: some View { CameraGate(.room) { core } }

    /// Die Kamera selbst, erst nach der Nachfrage.
    private var core: some View {
        ZStack(alignment: .bottom) {
            #if canImport(RoomPlan) && !targetEnvironment(simulator)
            RoomScanController(stop: stop) { url, found in
                model = url
                names = found
                over = true
            }
            .ignoresSafeArea()
            #endif
            VStack(spacing: 10) {
                if over, model == nil, names.isEmpty {
                    Text(T("Zu wenig zu erkennen. Geh beim nächsten Mal einmal ganz herum.")).font(Typo.strong).foregroundStyle(.white).multilineTextAlignment(.center).shadow(radius: 6)
                } else if !over {
                    Text(stop ? T("Das Modell entsteht") : T("Geh langsam an den Wänden entlang")).font(Typo.strong).foregroundStyle(.white).shadow(radius: 6)
                    PrimaryButton(title: T("Fertig"), isLoading: stop) { stop = true }.disabled(stop)
                } else {
                    if model != nil { QuietButton(title: T("3D-Modell ansehen"), systemImage: "cube.transparent") { look = model } }
                    PrimaryButton(title: T("Räume übernehmen")) { done(names.isEmpty ? [T("Raum")] : names); dismiss() }
                }
                Button { dismiss() } label: { Text(T("Abbrechen")).font(Typo.strong).foregroundStyle(.white).frame(minHeight: 44).shadow(radius: 6) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 12)
        }
        .background(.black)
        .quickLookPreview($look)
    }
}

#if canImport(RoomPlan) && !targetEnvironment(simulator)
private struct RoomScanController: UIViewControllerRepresentable {
    let stop: Bool
    let ready: (URL?, [String]) -> Void
    func makeUIViewController(context: Context) -> RoomScanViewController {
        let c = RoomScanViewController()
        c.ready = ready
        return c
    }
    func updateUIViewController(_ c: RoomScanViewController, context: Context) { if stop { c.finish() } }
}

final class RoomScanViewController: UIViewController, RoomCaptureViewDelegate, RoomCaptureSessionDelegate {
    var ready: ((URL?, [String]) -> Void)?
    private var capture: RoomCaptureView?
    private var ended = false

    override func viewDidLoad() {
        super.viewDidLoad()
        let v = RoomCaptureView(frame: view.bounds)
        v.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        v.delegate = self
        v.captureSession.delegate = self
        view.addSubview(v)
        capture = v
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        UIApplication.shared.isIdleTimerDisabled = true
        capture?.captureSession.run(configuration: RoomCaptureSession.Configuration())
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        UIApplication.shared.isIdleTimerDisabled = false
        finish()
    }

    func finish() {
        guard !ended else { return }
        ended = true
        capture?.captureSession.stop()
    }

    func captureView(shouldPresent roomDataForProcessing: CapturedRoomData, error: Error?) -> Bool {
        // Abgebrochen oder zu wenig gesehen: es kommt kein Ergebnis mehr, also gleich Bescheid geben.
        if error != nil { ready?(nil, []); return false }
        return true
    }

    func captureView(didPresent processedResult: CapturedRoom, error: Error?) {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("Objekt-Scan.usdz")
        try? FileManager.default.removeItem(at: url)
        let ok = (try? processedResult.export(to: url)) != nil
        var names: [String] = []
        for s in processedResult.sections {
            let n: String
            switch s.label {
            case .bathroom: n = T("Bad")
            case .kitchen: n = T("Küche")
            case .diningRoom: n = T("Essbereich")
            case .bedroom: n = T("Schlafraum")
            case .livingRoom: n = T("Aufenthaltsraum")
            default: n = T("Raum")
            }
            let same = names.filter { $0.hasPrefix(n) }.count
            names.append(same == 0 ? n : "\(n) \(same + 1)")
        }
        ready?(ok ? url : nil, names)
    }
}
#endif
