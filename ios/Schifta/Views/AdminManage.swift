import SwiftUI
import PhotosUI
import QuickLook

// MARK: - Objekt anlegen / bearbeiten (`POST /api/sites`, speichert nach Name)

struct SiteEditorSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    var existing: SiteRecord? = nil
    var onDone: () -> Void = {}

    @State private var name = ""
    @State private var address = ""
    @State private var note = ""
    @State private var icon = ""
    @State private var color: UInt32 = 0
    @State private var photoItem: PhotosPickerItem?
    @State private var photoData: Data?
    @State private var busy = false
    @State private var error: String?

    private struct Ignore: Decodable {}

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(existing == nil ? T("Neues Objekt") : T("Objekt bearbeiten")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                        Text(T("Name, Ort und Hinweise für das Team.")).font(Typo.body).foregroundStyle(Palette.soft)
                    }

                    PhotosPicker(selection: $photoItem, matching: .images) {
                        ZStack {
                            RoundedRectangle(cornerRadius: 28, style: .continuous).fill(Palette.surface)
                            if let d = photoData, let ui = UIImage(data: d) {
                                Image(uiImage: ui).resizable().scaledToFill().clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
                            } else {
                                VStack(spacing: 8) {
                                    Image("i3d-objekte").resizable().scaledToFit().frame(width: 54, height: 54)
                                    Text(T("Foto hinzufügen")).font(Typo.strong).foregroundStyle(Palette.ink)
                                }
                            }
                        }
                        .frame(height: 170).frame(maxWidth: .infinity)
                    }
                    .onChange(of: photoItem) { _, item in
                        Task { if let d = try? await item?.loadTransferable(type: Data.self) { withAnimation(.schifta) { photoData = d } } }
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        label(T("Name"))
                        HStack(spacing: 12) {
                            SiteBadgePreview(kind: SiteIconKind.by(icon) ?? SiteIconKind.guess(name), color: color)
                            TextField(T("z. B. Praxis Dr. Sommer"), text: $name).fieldStyle().disabled(existing != nil).opacity(existing != nil ? 0.6 : 1)
                        }
                        label(T("Icon"))
                        SiteIconPicker(selection: Binding(get: { icon.isEmpty ? SiteIconKind.guess(name).id : icon }, set: { icon = $0 }))
                        label(T("Farbe"))
                        SiteColorPicker(selection: Binding(get: { color == 0 ? (SiteIconKind.by(icon) ?? SiteIconKind.guess(name)).color : color }, set: { color = $0 }))
                        label(T("Adresse"))
                        TextField(T("Straße, PLZ Ort"), text: $address, axis: .vertical).lineLimit(1...3).fieldStyle()
                        label(T("Hinweis fürs Team"))
                        TextField(T("Schlüssel, Zugang, Besonderheiten"), text: $note, axis: .vertical).lineLimit(3...6).fieldStyle()
                    }

                    if let error { Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                    Button { save() } label: {
                        Group { if busy { ProgressView().tint(.white) } else { Text(T("Speichern")) } }
                            .font(.system(size: 19, weight: .heavy)).foregroundStyle(.white)
                            .frame(maxWidth: .infinity, minHeight: 58)
                            .background(name.trimmingCharacters(in: .whitespaces).isEmpty ? Palette.faint.opacity(0.55) : Palette.live, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy || name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 32)
            }
            .pageBackground()
            .scrollDismissesKeyboard(.interactively)
            .onAppear {
                if let e = existing { name = e.name; address = e.address ?? ""; note = e.note ?? ""; icon = e.icon ?? SiteIconStore.shared.icons[e.name.lowercased()] ?? ""; color = SiteIconStore.parse(e.color) ?? SiteIconStore.shared.colors[e.name.lowercased()] ?? 0 }
            }
        }
    }

    private func label(_ t: String) -> some View {
        Text(t).font(.system(size: 12, weight: .heavy)).textCase(.uppercase).foregroundStyle(Palette.faint)
    }

    private func save() {
        busy = true; error = nil
        Task {
            defer { busy = false }
            var body: [String: Any] = ["name": name.trimmingCharacters(in: .whitespaces)]
            if !address.trimmingCharacters(in: .whitespaces).isEmpty { body["address"] = address.trimmingCharacters(in: .whitespaces) }
            if !note.trimmingCharacters(in: .whitespaces).isEmpty { body["note"] = note.trimmingCharacters(in: .whitespaces) }
            if let d = photoData, let url = PhotoEncoder.dataURL(from: d, maxSide: 1400, quality: 0.75) { body["imageDataUrl"] = url }
            let chosen = icon.isEmpty ? SiteIconKind.guess(name).id : icon
            body["icon"] = chosen
            let chosenColor = color == 0 ? (SiteIconKind.by(chosen) ?? SiteIconKind.guess(name)).color : color
            body["color"] = SiteIconStore.hexString(chosenColor)
            do {
                let _: Ignore = try await state.api.request("POST", "api/sites", body: body)
                SiteIconStore.shared.set(name.trimmingCharacters(in: .whitespaces), chosen)
                SiteIconStore.shared.setColor(name.trimmingCharacters(in: .whitespaces), chosenColor)
                await state.refreshAll()
                onDone()
                dismiss()
            } catch { state.handle(error) }
        }
    }
}

// MARK: - Mitarbeiter einladen (`POST /api/admin/members`)

struct InviteSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var email = ""
    @State private var busy = false
    @State private var error: String?
    @State private var sent = false

    private struct Ignore: Decodable {}
    private var members: [Member] { (state.company?.members?.items ?? []).filter { $0.memberRole != "client" } }
    private var valid: Bool { !name.trimmingCharacters(in: .whitespaces).isEmpty && email.contains("@") && email.contains(".") }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    FloatingFaces(members: members)
                        .frame(height: 220)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(sent ? T("Einladung ist raus") : T("Dein Team wartet")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                        Text(sent ? T("Die Person bekommt eine Mail und meldet sich per E-Mail-Code an.") : T("Name und E-Mail reichen. Sie bekommt sofort eine Einladung per Mail."))
                            .font(Typo.body).foregroundStyle(Palette.soft)
                    }
                    if !sent {
                        VStack(spacing: 10) {
                            TextField(T("Name"), text: $name).textContentType(.name).fieldStyle()
                            TextField(T("E-Mail"), text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().fieldStyle()
                        }
                        if let error { Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                        Button { send() } label: {
                            Group { if busy { ProgressView().tint(.white) } else { Text(T("Einladung senden")) } }
                                .font(.system(size: 19, weight: .heavy)).foregroundStyle(.white)
                                .frame(maxWidth: .infinity, minHeight: 58)
                                .background(valid ? Palette.live : Palette.faint.opacity(0.55), in: Capsule())
                        }
                        .buttonStyle(PressStyle()).disabled(!valid || busy)
                    } else {
                        Button { withAnimation(.schifta) { sent = false; name = ""; email = "" } } label: {
                            Text(T("Noch jemanden einladen")).font(.system(size: 17, weight: .heavy)).foregroundStyle(Palette.ink)
                                .frame(maxWidth: .infinity, minHeight: 56).background(Palette.fill, in: Capsule())
                        }.buttonStyle(PressStyle())
                        Button { dismiss() } label: {
                            Text(T("Fertig")).font(.system(size: 17, weight: .heavy)).foregroundStyle(.white)
                                .frame(maxWidth: .infinity, minHeight: 56).background(Palette.live, in: Capsule())
                        }.buttonStyle(PressStyle())
                    }
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 12).padding(.bottom, 32)
            }
            .pageBackground()
            .scrollDismissesKeyboard(.interactively)
        }
    }

    private func send() {
        busy = true; error = nil
        Task {
            defer { busy = false }
            do {
                let _: Ignore = try await state.api.request("POST", "api/admin/members", body: ["name": name.trimmingCharacters(in: .whitespaces), "email": email.trimmingCharacters(in: .whitespaces).lowercased()])
                withAnimation(.schifta) { sent = true }
                await state.refreshCompany()
            } catch { self.error = T("Das hat nicht geklappt. Prüfe die E-Mail-Adresse.") }
        }
    }
}

/// Schwebende Gesichter: Profilbilder des Teams (und weiche Platzhalter) driften sanft.
struct FloatingFaces: View {
    let members: [Member]
    private let spots: [(CGFloat, CGFloat, CGFloat)] = [(-0.34, -0.1, 74), (0.0, -0.22, 96), (0.34, -0.05, 70), (-0.17, 0.26, 58), (0.2, 0.3, 64), (-0.44, 0.22, 44), (0.46, 0.24, 46)]
    private let tints: [Color] = [Color(hex: 0xF3D9C4), Color(hex: 0xE8C9A8), Color(hex: 0xF6E3B4), Color(hex: 0xD9C7B8), Color(hex: 0xF0C7B0), Color(hex: 0xE9D8C4), Color(hex: 0xEFD2BE)]

    var body: some View {
        GeometryReader { g in
            TimelineView(.animation) { ctx in
                let t = ctx.date.timeIntervalSinceReferenceDate
                ZStack {
                    RoundedRectangle(cornerRadius: 36, style: .continuous)
                        .fill(LinearGradient(colors: [Color(hex: 0xD96D2F).opacity(0.16), Color(hex: 0xF2C230).opacity(0.10)], startPoint: .topLeading, endPoint: .bottomTrailing))
                    ForEach(Array(spots.enumerated()), id: \.offset) { i, s in
                        let dx = sin(t * 0.7 + Double(i) * 1.3) * 7
                        let dy = cos(t * 0.6 + Double(i) * 0.9) * 8
                        face(i, s.2)
                            .position(x: g.size.width / 2 + s.0 * g.size.width + dx, y: g.size.height / 2 + s.1 * g.size.height + dy)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func face(_ i: Int, _ size: CGFloat) -> some View {
        Group {
            if i < members.count { Avatar(name: members[i].displayName, size: size, email: members[i].email) }
            else {
                Circle().fill(tints[i % tints.count]).frame(width: size, height: size)
                    .overlay(Image(systemName: "person.fill").font(.system(size: size * 0.42)).foregroundStyle(Color.white.opacity(0.85)))
            }
        }
        .overlay(Circle().stroke(Color.white, lineWidth: 3))
        .shadow(color: Color(hex: 0x963C12).opacity(0.18), radius: 10, y: 6)
    }
}

// MARK: - Löhne (Leitung): `GET/POST /api/wages`

struct PayrollResponse: Decodable {
    var month: String?
    var months: [String]?
    var lines: LossyList<WageLineItem>?
}

struct WageLineItem: Decodable, Identifiable, Equatable {
    var email: String
    var name: String?
    var month: String?
    var status: String?
    var amount: Double?
    var minutes: Int?
    var shifts: Int?
    var shiftsOpen: Int?
    var hourlyRate: Double?
    var changedSinceApproval: Bool?
    var id: String { email }
}

struct PayrollAdminView: View {
    @EnvironmentObject private var state: AppState
    @State private var res: PayrollResponse?
    @State private var month: String?
    @State private var loaded = false
    @State private var busy: String?
    @State private var confirmApprove: WageLineItem?
    @State private var payFor: WageLineItem?
    @State private var exportURL: URL?
    @State private var message: String?

    private struct Ok: Decodable {}
    private var lines: [WageLineItem] { res?.lines?.items ?? [] }
    private var total: Double { lines.reduce(0) { $0 + ($1.amount ?? 0) } }
    private var minutes: Int { lines.reduce(0) { $0 + ($1.minutes ?? 0) } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if let months = res?.months, !months.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(months, id: \.self) { m in
                                let on = (month ?? res?.month) == m
                                Button { month = m; Task { await load() } } label: {
                                    Text(label(m)).font(Typo.strong).foregroundStyle(on ? .white : Palette.ink)
                                        .padding(.horizontal, 16).padding(.vertical, 10)
                                        .background(on ? Palette.ink : Palette.surface, in: Capsule())
                                }.buttonStyle(PressStyle())
                            }
                        }
                    }.padding(.horizontal, -Metrics.pagePadding).padding(.horizontal, Metrics.pagePadding)
                }

                VStack(alignment: .leading, spacing: 6) {
                    Text(T("Lohnsumme")).font(.system(size: 13, weight: .heavy)).textCase(.uppercase).foregroundStyle(.white.opacity(0.75))
                    Text(Money.eur(total)).font(.system(size: 38, weight: .heavy)).tracking(-1).foregroundStyle(.white)
                    Text("\(lines.count) \(T("Personen")) · \(minutes / 60) h \(minutes % 60) min").font(Typo.body).foregroundStyle(.white.opacity(0.85))
                }
                .padding(24).frame(maxWidth: .infinity, alignment: .leading)
                .background(LinearGradient(colors: [Color(hex: 0xD96D2F), Color(hex: 0xC2581F), Color(hex: 0xA3441A)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))

                if let message { Text(message).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.live).padding(.horizontal, 4) }

                if !loaded { SkeletonCards(count: 3, height: 110) }
                else if lines.isEmpty { Card { Text(T("Für diesen Monat gibt es noch keine Zeiten.")).font(Typo.body).foregroundStyle(Palette.soft) } }
                ForEach(lines) { l in lineCard(l) }

                HStack(spacing: 10) {
                    exportButton("Lohn-Export CSV", "csv")
                    exportButton("Lohn-Export PDF", "pdf")
                }
                Text(T("Freigeben friert den Betrag ein. „Ausgezahlt“ ist nur der Vermerk, dass du gezahlt hast. Die App überweist nichts.")).font(Typo.small).foregroundStyle(Palette.faint).padding(.horizontal, 4)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 40)
        }
        .pageBackground()
        .navigationTitle(T("Löhne"))
        .navigationBarTitleDisplayMode(.large)
        .refreshable { await load() }
        .task { await load() }
        .confirmationDialog(T("Lohn freigeben?"), isPresented: Binding(get: { confirmApprove != nil }, set: { if !$0 { confirmApprove = nil } }), titleVisibility: .visible) {
            if let l = confirmApprove { Button("\(l.name ?? l.email): \(Money.eur(l.amount)) " + T("freigeben")) { act("approve", l) } }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Der Betrag wird eingefroren und die Person benachrichtigt.")) }
        .confirmationDialog(T("Als ausgezahlt vermerken"), isPresented: Binding(get: { payFor != nil }, set: { if !$0 { payFor = nil } }), titleVisibility: .visible) {
            if let l = payFor {
                Button(T("Überweisung")) { act("pay", l, method: "ueberweisung") }
                Button(T("Bar gegen Quittung")) { act("pay", l, method: "bar") }
                Button(T("Über das Lohnbüro")) { act("pay", l, method: "lohnbuero") }
            }
            Button(T("Abbrechen"), role: .cancel) {}
        }
        .quickLookPreview($exportURL)
    }

    private func label(_ m: String) -> String {
        let p = m.split(separator: "-")
        guard p.count == 2, let mo = Int(p[1]) else { return m }
        let names = ["Jan","Feb","Mär","Apr","Mai","Jun","Jul","Aug","Sep","Okt","Nov","Dez"]
        return "\(names[max(0, min(11, mo - 1))]) \(p[0].suffix(2))"
    }

    private func statusPill(_ s: String?) -> some View {
        let (t, c): (String, Color) = {
            switch s {
            case "ausgezahlt": return (T("Ausgezahlt"), Palette.live)
            case "freigegeben": return (T("Freigegeben"), Color(hex: 0x2F7DE1))
            case "ohne-vertrag": return (T("Ohne Stundensatz"), Palette.danger)
            default: return (T("Offen"), Palette.faint)
            }
        }()
        return Text(t).font(.system(size: 12, weight: .heavy)).foregroundStyle(c).padding(.horizontal, 10).padding(.vertical, 5).background(c.opacity(0.14), in: Capsule())
    }

    private func lineCard(_ l: WageLineItem) -> some View {
        Card {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 12) {
                    Avatar(name: l.name ?? l.email, size: 44, email: l.email)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(l.name ?? l.email).font(Typo.strong).foregroundStyle(Palette.ink)
                        Text("\((l.minutes ?? 0) / 60) h \((l.minutes ?? 0) % 60) min · \(l.shifts ?? 0) \(T("Schichten"))" + (l.hourlyRate.map { " · \(Money.eur($0))/h" } ?? "")).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                    Spacer(minLength: 0)
                    VStack(alignment: .trailing, spacing: 4) {
                        Text(Money.eur(l.amount)).font(.system(size: 20, weight: .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
                        statusPill(l.status)
                    }
                }
                if (l.shiftsOpen ?? 0) > 0 { Label(T("%d Schichten noch ungeprüft", l.shiftsOpen ?? 0), systemImage: "exclamationmark.circle.fill").font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                if l.changedSinceApproval == true { Label(T("Seit der Freigabe geändert"), systemImage: "arrow.triangle.2.circlepath").font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                HStack(spacing: 10) {
                    switch l.status {
                    case "offen":
                        action(T("Freigeben"), filled: true) { confirmApprove = l }
                    case "freigegeben":
                        action(T("Als ausgezahlt"), filled: true) { payFor = l }
                        action(T("Zurücknehmen"), filled: false) { act("revoke", l) }
                    default: EmptyView()
                    }
                }
            }
        }
    }

    private func action(_ t: String, filled: Bool, _ run: @escaping () -> Void) -> some View {
        Button(action: run) {
            Text(t).font(.system(size: 15, weight: .heavy)).foregroundStyle(filled ? Palette.startGlyph : Palette.ink)
                .frame(maxWidth: .infinity, minHeight: 44).background(filled ? Palette.ink : Palette.fill, in: Capsule())
        }.buttonStyle(PressStyle()).disabled(busy != nil)
    }

    private func exportButton(_ t: String, _ format: String) -> some View {
        Button {
            Task {
                do { exportURL = try await state.api.download("GET", "api/admin/payroll/export", query: ["month": month ?? res?.month ?? "", "format": format], fallbackName: "lohn-export.\(format)") }
                catch { state.handle(error) }
            }
        } label: {
            Label(t, systemImage: "square.and.arrow.down").font(.system(size: 14, weight: .bold)).foregroundStyle(Palette.ink)
                .frame(maxWidth: .infinity, minHeight: 46).background(Palette.surface, in: Capsule())
        }.buttonStyle(PressStyle())
    }

    private func act(_ action: String, _ l: WageLineItem, method: String? = nil) {
        busy = l.id
        Task {
            defer { busy = nil }
            var body: [String: Any] = ["action": action, "email": l.email, "month": month ?? res?.month ?? l.month ?? ""]
            if let method { body["method"] = method }
            do {
                let _: Ok = try await state.api.request("POST", "api/wages", body: body)
                message = action == "approve" ? T("Freigegeben. Die Person ist benachrichtigt.") : (action == "pay" ? T("Als ausgezahlt vermerkt.") : T("Freigabe zurückgenommen."))
                await load()
            } catch { state.handle(error) }
        }
    }

    private func load() async {
        var q: [String: String] = [:]
        if let month { q["month"] = month }
        if let r: PayrollResponse = try? await state.api.get("api/wages", query: q) { res = r; if month == nil { month = r.month } }
        loaded = true
    }
}


struct SiteBadgePreview: View {
    let kind: SiteIconKind
    var color: UInt32 = 0
    var body: some View {
        Image(systemName: kind.symbol).font(.system(size: 22, weight: .bold)).foregroundStyle(.white)
            .frame(width: 54, height: 54)
            .background(Color(hex: color == 0 ? kind.color : color), in: RoundedRectangle(cornerRadius: 17, style: .continuous))
            .animation(.schifta, value: kind.id)
    }
}
