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

    /// Neues Objekt: ohne Reinigungsart geht es nicht weiter (Stefan, 15.12.2026).
    @State private var services: [OnSiteResponse.Service] = []
    @State private var options: OnSiteResponse.Options?
    private var ready: Bool { !name.trimmingCharacters(in: .whitespaces).isEmpty && (existing != nil || !services.isEmpty || options == nil) }

    private struct Ignore: Decodable {}

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(existing == nil ? T("Neues Objekt") : T("Objekt bearbeiten")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                        Text(T("Name, Ort und Hinweise für das Team.")).font(Typo.body).foregroundStyle(Palette.soft)
                    }

                    photoField
                    fields
                    if existing == nil, let options {
                        VStack(alignment: .leading, spacing: 10) {
                            label(T("Reinigungsart"))
                            ServicePick(options: options, value: $services)
                        }
                    }

                    if let error { Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                    Button { save() } label: {
                        Group { if busy { ProgressView().tint(.white) } else { Text(T("Speichern")) } }
                            .font(.pt(19, .heavy)).foregroundStyle(.white)
                            .frame(maxWidth: .infinity, minHeight: 58)
                            .background(ready ? Palette.live : Palette.faint.opacity(0.55), in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy || !ready)
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 32)
            }
            .pageBackground()
            .scrollDismissesKeyboard(.interactively)
            .task {
                struct R: Decodable { var options: OnSiteResponse.Options? }
                if existing == nil, let r: R = try? await state.api.get("api/onsite", query: ["options": "1"]) { options = r.options }
            }
            .onAppear {
                if let e = existing { name = e.name; address = e.address ?? ""; note = e.note ?? ""; icon = e.icon ?? SiteIconStore.shared.icons[e.name.lowercased()] ?? ""; color = SiteIconStore.parse(e.color) ?? SiteIconStore.shared.colors[e.name.lowercased()] ?? 0 }
            }
        }
    }

    private var shownIcon: Binding<String> {
        Binding(get: { icon.isEmpty ? SiteIconKind.guess(name).id : icon }, set: { icon = $0 })
    }
    private var shownColor: Binding<UInt32> {
        Binding(get: { color == 0 ? (SiteIconKind.by(icon) ?? SiteIconKind.guess(name)).color : color }, set: { color = $0 })
    }
    private var photoField: some View {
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
    }
    private var fields: some View {
        VStack(alignment: .leading, spacing: 10) {
            label(T("Name"))
            HStack(spacing: 12) {
                SiteBadgePreview(kind: SiteIconKind.by(icon) ?? SiteIconKind.guess(name), color: color)
                TextField(T("z. B. Praxis Dr. Sommer"), text: $name).fieldStyle().disabled(existing != nil).opacity(existing != nil ? 0.6 : 1)
            }
            label(T("Icon"))
            SiteIconPicker(selection: shownIcon)
            label(T("Farbe"))
            SiteColorPicker(selection: shownColor)
            label(T("Adresse"))
            TextField(T("Straße, PLZ Ort"), text: $address, axis: .vertical).lineLimit(1...3).fieldStyle()
            label(T("Hinweis fürs Team"))
            TextField(T("Schlüssel, Zugang, Besonderheiten"), text: $note, axis: .vertical).lineLimit(3...6).fieldStyle()
        }
    }

    private func label(_ t: String) -> some View {
        Text(t).font(.pt(14, .heavy)).textCase(.uppercase).foregroundStyle(Palette.faint)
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
                if existing == nil, !services.isEmpty {
                    let _: Ignore? = try? await state.api.request("PUT", "api/onsite", body: ["site": name.trimmingCharacters(in: .whitespaces), "services": ServicePick.payload(services)])
                }
                SiteIconStore.shared.set(name.trimmingCharacters(in: .whitespaces), chosen)
                SiteIconStore.shared.setColor(name.trimmingCharacters(in: .whitespaces), chosenColor)
                await state.refreshAll()
                onDone()
                dismiss()
            } catch { state.handle(error) }
        }
    }
}

// MARK: - Einladen (`POST /api/admin/members`, `POST /api/company`)

/// Einladen (überarbeitet Stefan, 15.12.2026): oben schwebt das Team, in der Mitte entsteht
/// beim Tippen schon die neue Person. Darunter Rolle, Name und E-Mail, unten fest die Taste.
/// Den Link teilt das System-Blatt des iPhones.
struct InviteSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var role = "worker"
    @State private var name = ""
    @State private var email = ""
    @State private var busy = false
    @State private var linking = false
    @State private var error: String?
    @State private var result: InviteAnswer?
    @State private var shared: SharedFile?
    @FocusState private var focus: Field?

    private enum Field { case name, email }
    struct InviteAnswer: Decodable, Equatable {
        var mailSent: Bool?
        var invitePath: String?
        var path: String?
    }

    private var members: [Member] { (state.company?.members?.items ?? []).filter { $0.memberRole != "client" } }
    private var cleanName: String { name.trimmingCharacters(in: .whitespaces) }
    private var cleanEmail: String { email.trimmingCharacters(in: .whitespaces).lowercased() }
    private var valid: Bool {
        let parts = cleanEmail.split(separator: "@")
        return parts.count == 2 && parts[1].contains(".") && !parts[1].hasSuffix(".") && (role != "worker" || !cleanName.isEmpty)
    }
    private var sent: Bool { result != nil }
    private var roles: [(String, String)] {
        [("worker", T("Mitarbeiter"))] + (state.company?.isOwner == true ? [("admin", T("Admin"))] : []) + [("client", T("Auftraggeber"))]
    }
    private var roleText: String {
        switch role {
        case "admin": return T("Verwaltet Objekte, Team und Zeiten mit dir.")
        case "client": return T("Sieht nur die eigenen Objekte und Kontrollen.")
        default: return T("Sieht eigene Schichten, Aufgaben und den Chat.")
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                FloatingFaces(members: members, newName: cleanName.isEmpty ? cleanEmail : cleanName, done: sent)
                    .frame(height: focus == nil ? 224 : 150)
                VStack(alignment: .leading, spacing: 6) {
                    Text(title).font(Typo.largeTitle).foregroundStyle(Palette.ink).lineLimit(2).minimumScaleFactor(0.75)
                        .contentTransition(.opacity)
                    Text(subtitle).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                .padding(.top, 14)
                if !sent { form.padding(.top, 18) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 30).padding(.bottom, 12)
        }
        .scrollBounceBehavior(.basedOnSize)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) { actions }
        .pageBackground()
        .animation(.schifta, value: focus)
        .animation(.schifta, value: role)
        .sheet(item: $shared) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
    }

    private var title: String {
        if sent { return T("Einladung ist raus") }
        return T("Dein Team wartet")
    }
    private var subtitle: String {
        guard let result else { return T("Name und E-Mail reichen. Die Einladung kommt sofort per Mail.") }
        return result.mailSent == false
            ? T("Die Mail ging nicht raus. Teile den Link direkt.")
            : T("%@ bekommt gleich eine Mail und ist nach dem Anmelden dabei.", cleanName.isEmpty ? cleanEmail : cleanName)
    }

    private var form: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 4) {
                ForEach(roles, id: \.0) { r in
                    let on = role == r.0
                    Button { Haptics.select(); role = r.0 } label: {
                        Text(r.1).font(.pt(16, .bold)).lineLimit(1).minimumScaleFactor(0.8)
                            .foregroundStyle(on ? Palette.ink : Palette.soft)
                            .frame(maxWidth: .infinity, minHeight: 46)
                            .background { if on { Capsule().fill(Palette.lift).shadow(color: .black.opacity(0.08), radius: 8, y: 3) } }
                            .contentShape(Capsule())
                    }
                    .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .padding(4).background(Palette.fill, in: Capsule())
            Text(roleText).font(Typo.small).foregroundStyle(Palette.soft).padding(.top, 10).padding(.horizontal, 6)
                .id(role).transition(.opacity)

            VStack(spacing: 10) {
                if role == "worker" {
                    TextField(T("Name"), text: $name).textContentType(.name).submitLabel(.next)
                        .focused($focus, equals: .name).onSubmit { focus = .email }
                        .fieldStyle()
                        .transition(.opacity.combined(with: .scale(scale: 0.96)))
                }
                TextField(T("E-Mail"), text: $email).keyboardType(.emailAddress).textContentType(.emailAddress)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().submitLabel(.send)
                    .focused($focus, equals: .email).onSubmit { if valid { send() } }
                    .fieldStyle()
            }
            .padding(.top, 18)
            if let error { Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger).padding(.top, 10).padding(.horizontal, 6) }
        }
    }

    private var actions: some View {
        VStack(spacing: 4) {
            if let result {
                if result.mailSent == false, let p = result.invitePath ?? result.path {
                    main(T("Link teilen"), busy: false) { open(p) }
                } else {
                    main(T("Fertig"), busy: false) { dismiss() }
                }
                quiet(T("Noch jemanden einladen")) {
                    withAnimation(.schifta) { self.result = nil; name = ""; email = "" }
                }
            } else {
                main(T("Einladung senden"), busy: busy) { send() }
                    .disabled(!valid || busy).opacity(valid ? 1 : 0.35)
                // Admin-Zugang geht nur an eine genaue Adresse, nie über einen offenen Link.
                if role != "admin", focus == nil { quiet(linking ? T("Link wird erstellt") : T("Oder Link teilen")) { link() }.disabled(linking) }
            }
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.top, 10).padding(.bottom, 8)
        .background(Palette.paper)
    }

    private func main(_ t: String, busy: Bool, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Group { if busy { ProgressView().tint(Palette.startGlyph) } else { Text(t) } }
                .font(.pt(18, .heavy)).foregroundStyle(Palette.startGlyph)
                .frame(maxWidth: .infinity, minHeight: 58).background(Palette.ink, in: Capsule())
        }.buttonStyle(PressStyle())
    }
    private func quiet(_ t: String, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Text(t).font(.pt(17, .bold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 50).contentShape(Rectangle())
        }.buttonStyle(PressStyle())
    }

    private func open(_ path: String) { if let u = absoluteURL(path) { shared = SharedFile(url: u) } }

    private func link() {
        linking = true; error = nil
        Task {
            defer { linking = false }
            do {
                let a: InviteAnswer = try await state.api.request("POST", "api/company", body: ["action": "invite.link", "role": role])
                if let p = a.path { open(p) }
            } catch { self.error = error.localizedDescription }
        }
    }

    private func send() {
        guard valid, !busy else { return }
        busy = true; error = nil; focus = nil
        Task {
            defer { busy = false }
            do {
                let a: InviteAnswer
                if role == "worker" {
                    do {
                        a = try await state.api.request("POST", "api/admin/members", body: ["name": cleanName, "email": cleanEmail])
                    } catch let APIError.server(_, _, status) where status == 409 && !members.contains(where: { $0.email.lowercased() == cleanEmail }) {
                        // Die Person hat schon ein Konto: dann kommt die Firma als weiterer Arbeitgeber dazu.
                        a = try await state.api.request("POST", "api/company", body: ["action": "invite", "email": cleanEmail, "role": "worker"])
                    }
                } else {
                    a = try await state.api.request("POST", "api/company", body: ["action": "invite", "email": cleanEmail, "role": role])
                }
                Haptics.notify(.success)
                withAnimation(.schifta) { result = a }
                await state.refreshCompany()
            } catch {
                Haptics.notify(.error)
                self.error = error.localizedDescription
            }
        }
    }
}

/// Das Team als Kugel: Gesichter, Objekte und freie Plätze drehen sich ruhig umeinander und
/// folgen dem Finger. Vorn steht der Platz der neuen Person und füllt sich beim Tippen.
struct FloatingFaces: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let members: [Member]
    var newName = ""
    var done = false
    @State private var turned: Double = 0
    @GestureState private var drag: Double = 0

    private static let count = 26
    /// Gleichmäßig über die Kugel verteilt (goldener Winkel).
    private static let points: [(x: Double, y: Double, z: Double)] = (0..<count).map { i in
        let y: Double = 1 - 2 * (Double(i) + 0.5) / Double(count)
        let r: Double = (1 - y * y).squareRoot()
        let a: Double = Double(i) * 2.39996
        return (cos(a) * r, y, sin(a) * r)
    }
    private static let tints: [UInt32] = [0xE8B08E, 0xE9C9A0, 0xC9B7A6, 0xD98F6C, 0xB9A89A]

    private var initials: String {
        let l = newName.split(whereSeparator: { " @.".contains($0) }).prefix(newName.contains("@") ? 1 : 2).compactMap(\.first).map(String.init).joined()
        return l.uppercased()
    }

    var body: some View {
        GeometryReader { g in
            let radius = min(g.size.height * 0.40, g.size.width * 0.34)
            TimelineView(.animation(minimumInterval: 1 / 60, paused: reduceMotion)) { ctx in
                let a: Double = angle(at: ctx.date)
                ZStack {
                    ForEach(0..<Self.count, id: \.self) { i in
                        let spot = place(i, angle: a)
                        ball(i)
                            .scaleEffect(spot.scale)
                            .opacity(spot.alpha)
                            .position(x: g.size.width / 2 + spot.x * radius * 1.25, y: g.size.height / 2 + spot.y * radius)
                            .zIndex(spot.z)
                    }
                    center.position(x: g.size.width / 2, y: g.size.height / 2).zIndex(2)
                }
            }
        }
        .contentShape(Rectangle())
        .gesture(DragGesture(minimumDistance: 6).updating($drag) { v, s, _ in s = Double(v.translation.width) * 0.011 }
            .onEnded { v in
                turned += Double(v.translation.width) * 0.011
                withAnimation(.easeOut(duration: 0.9)) { turned += Double(v.predictedEndTranslation.width - v.translation.width) * 0.006 }
            })
        .accessibilityHidden(true)
    }

    private func angle(at date: Date) -> Double {
        let spin: Double = reduceMotion ? 0 : date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 3600) * 0.22
        return spin + turned + drag
    }
    private struct Spot { var x: CGFloat; var y: CGFloat; var z: Double; var scale: CGFloat; var alpha: Double }
    /// Platz auf der Kugel, leicht nach vorn geneigt, wie von oben gesehen.
    private func place(_ i: Int, angle a: Double) -> Spot {
        let p = Self.points[i]
        let px = Double(p.x), py = Double(p.y), pz = Double(p.z)
        let x: Double = px * cos(a) + pz * sin(a)
        let z0: Double = pz * cos(a) - px * sin(a)
        let y: Double = py * 0.95 - z0 * 0.3
        let z: Double = z0 * 0.95 + py * 0.3
        let near: Double = (z + 1) / 2
        return Spot(x: CGFloat(x), y: CGFloat(y), z: z, scale: CGFloat(0.62 + near * 0.38), alpha: 0.4 + near * 0.6)
    }

    /// Zuerst das Team, dazwischen die Objekte, der Rest sind freie Plätze.
    @ViewBuilder private func ball(_ i: Int) -> some View {
        let m = i * 7 % Self.count
        Group {
            if m < members.count {
                Avatar(name: members[m].displayName, size: 58, email: members[m].email).background(Palette.surface, in: Circle())
            } else if m - members.count < state.sites.count {
                let s = state.sites[m - members.count]
                Circle().fill(Palette.surface).frame(width: 58, height: 58).overlay { SiteBadge(name: s.name, size: 32) }
            } else {
                Circle().fill(Color(hex: Self.tints[i % Self.tints.count]).gradient).frame(width: 58, height: 58)
                    .overlay { Image(systemName: "person.fill").font(.mark(24, .semibold)).foregroundStyle(.white.opacity(0.9)) }
            }
        }
        .shadow(color: Color(hex: 0x5A2A10).opacity(0.14), radius: 7, y: 4)
    }

    private var center: some View {
        ZStack {
            Circle().fill(initials.isEmpty && !done ? Palette.surface : Palette.live)
            if done { Image(systemName: "checkmark").font(.mark(34, .heavy)).foregroundStyle(.white).transition(.scale.combined(with: .opacity)) }
            else if initials.isEmpty { Image(systemName: "plus").font(.mark(30, .bold)).foregroundStyle(Palette.live) }
            else { Text(initials).font(.pt(32, .heavy)).foregroundStyle(.white).contentTransition(.numericText()) }
        }
        .frame(width: 84, height: 84)
        .shadow(color: Color(hex: 0x963C12).opacity(0.26), radius: 16, y: 9)
        .scaleEffect(done ? 1.1 : 1)
        .animation(.spring(response: 0.42, dampingFraction: 0.68), value: initials)
        .animation(.spring(response: 0.42, dampingFraction: 0.6), value: done)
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
                monthBar
                sumCard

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
        .pageTitle(T("Löhne"))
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

    @ViewBuilder private var monthBar: some View {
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
    }

    private var sumLine: String { "\(lines.count) \(T("Personen")), \(minutes / 60) h \(minutes % 60) min" }

    private var sumCard: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(T("Lohnsumme")).font(.pt(14, .heavy)).textCase(.uppercase).foregroundStyle(.white.opacity(0.75))
            Text(Money.eur(total)).font(.pt(38, .heavy)).tracking(-1).foregroundStyle(.white)
            Text(sumLine).font(Typo.body).foregroundStyle(.white.opacity(0.85))
        }
        .padding(24).frame(maxWidth: .infinity, alignment: .leading)
        .background(LinearGradient(colors: [Color(hex: 0xD96D2F), Color(hex: 0xC2581F), Color(hex: 0xA3441A)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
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
        return Text(t).font(.pt(14, .heavy)).foregroundStyle(c).padding(.horizontal, 10).padding(.vertical, 5).background(c.opacity(0.14), in: Capsule())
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
                        Text(Money.eur(l.amount)).font(.pt(20, .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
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
            Text(t).font(.pt(15, .heavy)).foregroundStyle(filled ? Palette.startGlyph : Palette.ink)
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
            Label(t, systemImage: "square.and.arrow.down").font(.pt(14, .bold)).foregroundStyle(Palette.ink)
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
        Image(systemName: kind.symbol).font(.mark(22, .bold)).foregroundStyle(.white)
            .frame(width: 54, height: 54)
            .background(Color(hex: color == 0 ? kind.color : color), in: RoundedRectangle(cornerRadius: 17, style: .continuous))
            .animation(.schifta, value: kind.id)
    }
}
