import QuickLook
import SwiftUI

// MARK: - Anhänge am Objekt (Stefan, 16.12.2026): PDFs, Fotos, jede Datei

/// Noch nicht hochgeladen. Wer es sehen darf, entscheidet die Leitung je Anhang.
struct SiteDraftFile: Identifiable, Equatable {
    let file: ChatDraftFile
    var team = false
    var id: UUID { file.id }
}

enum SiteFiles {
    private struct Up: Decodable { var ok: Bool?; var fileId: String? }

    /// Eine Datei in Stücken an `api/documents`; die Antwort des letzten Stücks trägt bei `forSign` die Datei-Kennung.
    @MainActor
    @discardableResult
    static func send(_ f: ChatDraftFile, extra: [String: Any], api: APIClient) async throws -> String? {
        let total = max(1, Int((Double(f.data.count) / Double(ChatFiles.chunk)).rounded(.up)))
        let id = UUID().uuidString.lowercased()
        var fileId: String?
        for i in 0..<total {
            let part = f.data.subdata(in: (i * ChatFiles.chunk)..<min(f.data.count, (i + 1) * ChatFiles.chunk))
            let body: [String: Any] = ["upload": id, "index": i, "total": total, "fileName": f.name, "type": f.type, "data": part.base64EncodedString()]
            let (data, _) = try await api.raw("POST", "api/documents", body: body.merging(extra) { a, _ in a }, timeout: 120)
            if i == total - 1 { fileId = (try? JSONDecoder().decode(Up.self, from: data))?.fileId }
        }
        return fileId
    }

    /// In Stücken hochladen (bis 25 MB), das letzte Stück legt das Dokument an.
    @MainActor
    static func upload(_ d: SiteDraftFile, site: String, api: APIClient) async throws {
        try await send(d.file, extra: ["siteName": site, "visibility": d.team ? "team" : "lead"], api: api)
    }

    /// Zum Ansehen laden. Über die App, nicht über Safari: dort fehlt die Anmeldung.
    @MainActor
    static func open(_ id: String, name: String, api: APIClient) async throws -> URL {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("doc-" + id, isDirectory: true)
        if let hit = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil).first { return hit }
        let (data, response) = try await api.raw("GET", "api/documents/file", query: ["id": id], timeout: 120)
        let given = name.contains(".") ? name : (response.suggestedFilename ?? name)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let to = dir.appendingPathComponent(given.replacingOccurrences(of: "/", with: "-"))
        try data.write(to: to)
        return to
    }

    static func symbol(_ name: String) -> String {
        let type = ChatFiles.mime((name as NSString).pathExtension)
        if type.hasPrefix("image/") { return "photo.fill" }
        if type.hasPrefix("video/") { return "play.rectangle.fill" }
        if type.contains("pdf") { return "doc.richtext.fill" }
        return "doc.fill"
    }
}

/// Zeile „Anhänge" im Objekt: ein Tipp öffnet das Menü, darunter liegt alles, was schon da ist.
struct SiteFilesField: View {
    @EnvironmentObject private var state: AppState
    /// Gespeichertes Objekt, sonst leer.
    let site: String
    @Binding var drafts: [SiteDraftFile]
    @State private var picked: [ChatDraftFile] = []
    @State private var saved: [DocRow] = []
    @State private var look: URL?
    @State private var loading: String?
    private struct Ignore: Decodable {}

    private var count: Int { saved.count + drafts.count }

    var body: some View {
        VStack(spacing: 0) {
            AttachMenu(files: $picked) { busy in
                FormRowLabel(symbol: "i3d-dokumente", title: T("Anhänge"), value: busy ? "…" : count == 0 ? "" : "\(count)")
            }
            ForEach(saved) { d in
                let name = d.fileName ?? d.title ?? ""
                row(name, size: d.sizeBytes.map { Int($0) }, thumb: nil, team: d.visibility != "lead", busy: loading == d.id,
                    tap: { open(d, name) }, share: { share(d) }, remove: { remove(d) })
            }
            ForEach(drafts) { d in
                row(d.file.name, size: d.file.data.count, thumb: d.file.thumb, team: d.team, busy: false,
                    tap: { preview(d) },
                    share: { if let i = drafts.firstIndex(where: { $0.id == d.id }) { withAnimation(.schifta) { drafts[i].team.toggle() } } },
                    remove: { withAnimation(.schifta) { drafts.removeAll { $0.id == d.id } } })
            }
        }
        .padding(.bottom, count == 0 ? 0 : 8)
        .quickLookPreview($look)
        .onChange(of: picked) { _, now in
            guard !now.isEmpty else { return }
            withAnimation(.schifta) { drafts += now.map { SiteDraftFile(file: $0) } }
            picked = []
        }
        .task { await load() }
    }

    private func row(_ name: String, size: Int?, thumb: UIImage?, team: Bool, busy: Bool, tap: @escaping () -> Void, share: @escaping () -> Void, remove: @escaping () -> Void) -> some View {
        HStack(spacing: 12) {
            Button(action: tap) {
                HStack(spacing: 12) {
                    Group {
                        if let thumb { Image(uiImage: thumb).resizable().scaledToFill() }
                        else if busy { ProgressView() }
                        else { Image(systemName: SiteFiles.symbol(name)).font(.mark(17, .bold)).foregroundStyle(Palette.ink) }
                    }
                    .frame(width: 46, height: 46).background(Palette.fill).clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).truncationMode(.middle)
                        Text([team ? T("Fürs Team") : T("Nur Leitung"), size.map { ByteCountFormatter.string(fromByteCount: Int64($0), countStyle: .file) }].compactMap { $0 }.joined(separator: " · "))
                            .font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                    }
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            Menu {
                Button(action: share) { Label(team ? T("Nur für die Leitung") : T("Dem Team zeigen"), systemImage: team ? "lock" : "person.2") }
                Button(role: .destructive, action: remove) { Label(T("Löschen"), systemImage: "trash") }
            } label: {
                Image(systemName: "ellipsis").font(.mark(16, .bold)).foregroundStyle(Palette.ink).frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .accessibilityLabel(T("Mehr"))
        }
        .padding(.leading, 18).padding(.trailing, 10).padding(.vertical, 6)
        .transition(.opacity)
    }

    private func load() async {
        guard !site.isEmpty, let r: DocsResponse = try? await state.api.get("api/documents") else { return }
        saved = (r.documents?.items ?? []).filter { ($0.siteName ?? "").lowercased() == site.lowercased() }
    }

    private func open(_ d: DocRow, _ name: String) {
        guard loading == nil else { return }
        loading = d.id
        Task {
            do { look = try await SiteFiles.open(d.id, name: name, api: state.api) } catch { state.notice = state.handle(error) }
            loading = nil
        }
    }
    private func preview(_ d: SiteDraftFile) {
        let to = FileManager.default.temporaryDirectory.appendingPathComponent(d.file.name.replacingOccurrences(of: "/", with: "-"))
        try? d.file.data.write(to: to)
        look = to
    }
    private func share(_ d: DocRow) {
        let next = d.visibility == "lead" ? "team" : "lead"
        Task {
            do {
                let _: Ignore = try await state.api.request("PATCH", "api/documents", body: ["action": "visibility", "id": d.id, "visibility": next])
                if let i = saved.firstIndex(where: { $0.id == d.id }) { withAnimation(.schifta) { saved[i].visibility = next } }
            } catch { state.notice = state.handle(error) }
        }
    }
    private func remove(_ d: DocRow) {
        Task {
            do {
                let _: Ignore = try await state.api.request("PATCH", "api/documents", body: ["action": "delete", "id": d.id])
                withAnimation(.schifta) { saved.removeAll { $0.id == d.id } }
            } catch { state.notice = state.handle(error) }
        }
    }
}
