import SwiftUI
import PhotosUI

// MARK: - Modelle (`GET /api/absences`)

struct AbsenceEntry: Decodable, Identifiable, Hashable {
    var id: String
    var kind: String
    var from: String
    var to: String
    var note: String?
    var status: String?
    var userName: String?
    var attachment: AbsenceAttachment?
}

struct AbsenceAttachment: Decodable, Hashable {
    var url: String?
    var name: String?
}

struct VacationBalance: Decodable, Hashable {
    var entitlement: Double?
    var approvedDays: Double?
    var pendingDays: Double?
    var remaining: Double?
}

struct AbsencesResponse: Decodable {
    var absences: [AbsenceEntry]?
    var vacation: VacationBalance?
}

/// Verkleinert ein Foto auf höchstens 1600 px und gibt eine JPEG-Data-URL zurück.
enum PhotoEncoder {
    static func dataURL(from data: Data, maxSide: CGFloat = 1600, quality: CGFloat = 0.82) -> String? {
        guard let image = UIImage(data: data) else { return nil }
        let longest = max(image.size.width, image.size.height)
        let scale = longest > maxSide ? maxSide / longest : 1
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let renderer = UIGraphicsImageRenderer(size: size)
        let scaled = renderer.image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        guard let jpeg = scaled.jpegData(compressionQuality: quality) else { return nil }
        return "data:image/jpeg;base64," + jpeg.base64EncodedString()
    }
}

// MARK: - Liste

/// Urlaub, Krankmeldung, Sonstiges: eigene Anträge, Resturlaub, neuer Antrag.
struct AbsencesView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [AbsenceEntry] = []
    @State private var vacation: VacationBalance?
    @State private var loaded = false
    @State private var showNew = false
    @State private var newKind = "urlaub"

    private func startNew(_ kind: String) { newKind = kind; showNew = true }

    private func kindTile(_ kind: String, symbol: String, tint: Color) -> some View {
        Button { startNew(kind) } label: {
            VStack(spacing: 8) {
                Image(systemName: symbol).font(.system(size: 22, weight: .semibold)).foregroundStyle(tint)
                    .frame(width: 48, height: 48).background(tint.opacity(0.14), in: Circle())
                Text(Self.kindLabel(kind)).font(Typo.strong).foregroundStyle(Palette.ink)
            }
            .frame(maxWidth: .infinity).padding(.vertical, 16)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let v = vacation, let rest = v.remaining {
                    let total = max(v.entitlement ?? (rest + (v.approvedDays ?? 0)), 1)
                    let used = v.approvedDays ?? 0
                    let pending = v.pendingDays ?? 0
                    Card(padding: 22) {
                        VStack(alignment: .leading, spacing: 14) {
                            HStack(alignment: .firstTextBaseline) {
                                Text(T("Resturlaub")).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft)
                                Spacer()
                                Text(T("%@ Tage im Jahr", Self.num(total))).font(Typo.small).foregroundStyle(Palette.faint)
                            }
                            Text(T("%@ Tage", Self.num(rest)))
                                .font(.system(size: 42, weight: .heavy)).tracking(-1).foregroundStyle(Palette.ink)
                            GeometryReader { geo in
                                ZStack(alignment: .leading) {
                                    Capsule().fill(Palette.fill)
                                    Capsule().fill(Palette.sun.opacity(0.8))
                                        .frame(width: geo.size.width * min(1, (used + pending) / total))
                                    Capsule().fill(Palette.live)
                                        .frame(width: geo.size.width * min(1, used / total))
                                }
                            }
                            .frame(height: 12)
                            HStack(spacing: 18) {
                                legend(Palette.live, T("Genommen"), Self.num(used))
                                legend(Palette.sun, T("Beantragt"), Self.num(pending))
                                legend(Palette.faint, T("Übrig"), Self.num(rest))
                            }
                        }
                    }
                }
                Text(T("Neue Abwesenheit")).font(Typo.section).foregroundStyle(Palette.ink).padding(.top, 4)
                HStack(spacing: 12) {
                    kindTile("urlaub", symbol: "airplane", tint: Palette.live)
                    kindTile("krank", symbol: "cross.case.fill", tint: Palette.danger)
                    kindTile("sonstiges", symbol: "ellipsis.circle.fill", tint: Palette.soft)
                }
                if !items.isEmpty { Text(T("Deine Anträge")).font(Typo.section).foregroundStyle(Palette.ink).padding(.top, 8) }
                if items.isEmpty && loaded {
                    EmptyState(symbol: "calendar.badge.clock", title: T("Noch nichts gemeldet"), text: T("Urlaub oder Krankmeldung legst du hier an."))
                } else {
                    ForEach(items) { item in
                        NavigationLink {
                            AbsenceDetail(item: item) { await load() }
                        } label: { row(item) }
                        .buttonStyle(PressStyle())
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 32)
        }
        .pageBackground()
        .navigationTitle(T("Abwesenheiten"))
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { await load() }
        .sheet(isPresented: $showNew) {
            NewAbsenceSheet(initialKind: newKind) { await load() }
                .presentationDetents(Metrics.tall)
                .presentationDragIndicator(.visible)
                .presentationCornerRadius(40)
        }
    }

    private func legend(_ color: Color, _ title: String, _ value: String) -> some View {
        HStack(spacing: 6) {
            Circle().fill(color).frame(width: 9, height: 9)
            VStack(alignment: .leading, spacing: 0) {
                Text(value).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(title).font(Typo.small).foregroundStyle(Palette.soft)
            }
        }
    }

    static func num(_ v: Double) -> String { v == v.rounded() ? String(Int(v)) : String(format: "%.1f", v) }

    static func kindLabel(_ k: String) -> String {
        switch k {
        case "urlaub": return T("Urlaub")
        case "krank": return T("Krank")
        default: return T("Sonstiges")
        }
    }

    static func range(_ a: AbsenceEntry) -> String {
        a.from == a.to ? a.from : "\(a.from) – \(a.to)"
    }

    private func row(_ a: AbsenceEntry) -> some View {
        Card(padding: 16) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(Self.kindLabel(a.kind))
                        .font(Typo.body.weight(.bold))
                        .foregroundStyle(Palette.ink)
                    Text(Self.range(a))
                        .font(Typo.small)
                        .foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 8)
                if a.attachment != nil {
                    Image(systemName: "paperclip").foregroundStyle(Palette.soft)
                }
                Text(a.status ?? "")
                    .font(Typo.small.weight(.semibold))
                    .foregroundStyle(a.status == "abgelehnt" ? Palette.danger : (a.status == "genehmigt" ? Palette.ink : Palette.soft))
                    .padding(.horizontal, 10).padding(.vertical, 5)
                    .background(Palette.fill, in: Capsule())
            }
        }
    }

    private func load() async {
        do {
            let res: AbsencesResponse = try await state.api.get("api/absences")
            items = (res.absences ?? []).sorted { $0.from > $1.from }
            vacation = res.vacation
        } catch {
            _ = state.handle(error)
        }
        loaded = true
    }
}

// MARK: - Detail mit Foto der Krankmeldung

struct AbsenceDetail: View {
    @EnvironmentObject private var state: AppState
    let item: AbsenceEntry
    let onChange: () async -> Void
    @State private var picked: PhotosPickerItem?
    @State private var busy = false
    @State private var message: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Card(padding: 20) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(AbsencesView.kindLabel(item.kind)).font(Typo.title).foregroundStyle(Palette.ink)
                        Text(AbsencesView.range(item)).font(Typo.body).foregroundStyle(Palette.soft)
                        if let note = item.note, !note.isEmpty {
                            Text(note).font(Typo.body).foregroundStyle(Palette.ink).padding(.top, 4)
                        }
                        Text(item.status ?? "").font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft).padding(.top, 2)
                    }
                }
                if item.kind == "krank" {
                    if let urlString = item.attachment?.url, let url = URL(string: urlString, relativeTo: AppConfig.baseURL)?.absoluteURL {
                        AsyncImage(url: url) { phase in
                            if let image = phase.image {
                                image.resizable().scaledToFit().clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                            } else {
                                ProgressView().frame(maxWidth: .infinity, minHeight: 120)
                            }
                        }
                    }
                    PhotosPicker(selection: $picked, matching: .images) {
                        Text(item.attachment == nil ? T("Krankmeldung als Foto hinzufügen") : T("Foto ersetzen"))
                            .font(Typo.body.weight(.bold))
                            .foregroundStyle(Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 52)
                            .background(Palette.fill, in: RoundedRectangle(cornerRadius: Metrics.fieldRadius, style: .continuous))
                    }
                    .disabled(busy)
                    if let message {
                        Text(message).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft)
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
        }
        .pageBackground()
        .navigationTitle(AbsencesView.kindLabel(item.kind))
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: picked) { _, new in
            guard let new else { return }
            Task { await upload(new) }
        }
    }

    private func upload(_ pick: PhotosPickerItem) async {
        busy = true
        message = nil
        defer { busy = false }
        guard let data = try? await pick.loadTransferable(type: Data.self), let url = PhotoEncoder.dataURL(from: data) else {
            message = T("Das Foto konnte nicht gelesen werden.")
            return
        }
        do {
            _ = try await state.api.raw("POST", "api/absences/attach", body: ["id": item.id, "dataUrl": url, "name": "Krankmeldung.jpg"])
            message = T("Gespeichert.")
            await onChange()
        } catch {
            message = state.handle(error)
        }
    }
}

// MARK: - Neuer Antrag

struct NewAbsenceSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let onDone: () async -> Void
    @State private var kind: String

    init(initialKind: String = "urlaub", onDone: @escaping () async -> Void) {
        self.onDone = onDone
        _kind = State(initialValue: initialKind)
    }
    @State private var from = Date()
    @State private var to = Date()
    @State private var note = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text(T("Abwesenheit melden")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                    Picker(T("Art"), selection: $kind) {
                        Text(T("Urlaub")).tag("urlaub")
                        Text(T("Krank")).tag("krank")
                        Text(T("Sonstiges")).tag("sonstiges")
                    }
                    .pickerStyle(.segmented)
                    DatePicker(T("Von"), selection: $from, displayedComponents: .date)
                        .onChange(of: from) { _, v in if to < v { to = v } }
                    DatePicker(T("Bis"), selection: $to, in: from..., displayedComponents: .date)
                    let days = (Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: from), to: Calendar.current.startOfDay(for: to)).day ?? 0) + 1
                    Text(days == 1 ? T("1 Tag") : T("%d Tage", days)).font(Typo.strong).foregroundStyle(Palette.soft)
                    TextField(T("Notiz (optional)"), text: $note, axis: .vertical)
                        .lineLimit(2...5)
                        .fieldStyle()
                    if kind == "krank" {
                        Text(T("Das Foto der Krankmeldung fügst du danach in der Liste hinzu."))
                            .font(Typo.small).foregroundStyle(Palette.soft)
                    }
                    if let error { Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                    Button { send() } label: {
                        Group { if busy { ProgressView().tint(.white) } else { Text(T("Senden")) } }
                            .font(.system(size: 19, weight: .heavy)).foregroundStyle(.white)
                            .frame(maxWidth: .infinity, minHeight: 58)
                            .background(Palette.live, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy)
                }
                .font(Typo.body)
                .foregroundStyle(Palette.ink)
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 20)
                .padding(.bottom, 32)
            }
            .pageBackground()
        }
    }

    private func send() {
        guard !busy else { return }
        busy = true
        error = nil
        let n = note.trimmingCharacters(in: .whitespacesAndNewlines)
        let body: [String: Any] = ["kind": kind, "from": Fmt.dayKey(from), "to": Fmt.dayKey(to), "note": n]
        Task {
            do {
                _ = try await state.api.raw("POST", "api/absences", body: body)
                await onDone()
                dismiss()
            } catch {
                self.error = state.handle(error)
            }
            busy = false
        }
    }
}
