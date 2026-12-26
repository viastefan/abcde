import PhotosUI
import SwiftUI

/// Dein Profil (Stefan, 15.12.2026): Ein Tipp auf dein Bild oder deinen Namen öffnet ein
/// Blatt mit allen eigenen Daten. Weiter hochgezogen wird es zur ganzen Seite, dann steht
/// links oben „Zurück". Alles ist direkt bearbeitbar und speichert beim Verlassen eines
/// Felds. Server: `GET/PATCH api/profile`; Vertragliches ändert nur, wer die Firma führt.
struct ProfilePanel: View {
    @EnvironmentObject private var state: AppState

    private enum Stop { case closed, half, full }

    @State private var stop: Stop = .closed
    @State private var drag: CGFloat = 0
    @State private var overPull: CGFloat = 0

    var body: some View {
        GeometryReader { outer in
            let top = outer.safeAreaInsets.top
            let height = outer.size.height + top + outer.safeAreaInsets.bottom
            let y = position(height)
            // 0 = halb offen, 1 = ganze Seite.
            let full = max(0, min(1, 1 - y / max(1, rest(.half, height))))
            let shown = max(0, min(1, (height - y) / max(1, height - rest(.half, height))))

            ZStack(alignment: .top) {
                if state.profileOpen {
                    Color.black.opacity(0.32 * shown)
                        .onTapGesture { close() }
                        .accessibilityHidden(true)
                    VStack(spacing: 0) {
                        head(full: full, top: top)
                            .contentShape(Rectangle())
                            .gesture(pull(height))
                        ProfileContent(locked: stop != .full, bottom: outer.safeAreaInsets.bottom, expand: { go(.full) }, overPull: $overPull) {
                            go(.half)
                        }
                        .simultaneousGesture(pull(height), isEnabled: stop != .full)
                    }
                    .frame(width: outer.size.width, height: height, alignment: .top)
                    .background(Palette.paper)
                    .clipShape(UnevenRoundedRectangle(topLeadingRadius: 40 * (1 - full), topTrailingRadius: 40 * (1 - full), style: .continuous))
                    .shadow(color: .black.opacity(0.14 * (1 - full)), radius: 30, y: -6)
                    .offset(y: y)
                }
            }
            .frame(width: outer.size.width, height: height, alignment: .top)
            .offset(y: -top)
        }
        .allowsHitTesting(state.profileOpen)
        .onChange(of: state.profileOpen) { _, open in
            guard open, stop == .closed else { return }
            // Erst unten anlegen, dann hochfahren.
            DispatchQueue.main.async { go(.half) }
        }
    }

    // MARK: Bewegung

    private func rest(_ s: Stop, _ height: CGFloat) -> CGFloat {
        switch s {
        case .full: return 0
        case .half: return height * 0.36
        case .closed: return height
        }
    }

    private func position(_ height: CGFloat) -> CGFloat {
        let raw = rest(stop, height) + drag
        return raw < 0 ? raw * 0.15 : raw
    }

    private func go(_ next: Stop) {
        if next != stop { Haptics.tap() }
        withAnimation(.spring(response: 0.42, dampingFraction: 0.86)) { stop = next; drag = 0 }
    }

    private func close() {
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        go(.closed)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.34) { if stop == .closed { state.profileOpen = false } }
    }

    private func pull(_ height: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 8, coordinateSpace: .global)
            .onChanged { v in drag = v.translation.height }
            .onEnded { v in
                let end = rest(stop, height) + v.predictedEndTranslation.height
                let options: [(Stop, CGFloat)] = [(.full, 0), (.half, rest(.half, height)), (.closed, height)]
                let best = options.min { abs($0.1 - end) < abs($1.1 - end) }?.0 ?? .half
                if best == .closed { close() } else { go(best) }
            }
    }

    // MARK: Kopf

    private func head(full: CGFloat, top: CGFloat) -> some View {
        VStack(spacing: 0) {
            Capsule().fill(Palette.faint.opacity(0.6)).frame(width: 40, height: 5)
                .opacity(1 - full)
                .padding(.top, 10)
            ZStack {
                HStack {
                    Button { close() } label: {
                        HeadDisc("chevron.left")
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Zurück"))
                    .opacity(Double(max(0, full * 3 - 2))).allowsHitTesting(full > 0.9)
                    Spacer()
                    Button { close() } label: {
                        HeadDisc("xmark")
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Schließen"))
                    .opacity(Double(max(0, 1 - full * 3))).allowsHitTesting(full < 0.3)
                }
                Text(T("Dein Profil")).font(.pt(18, .heavy)).tracking(-0.3).foregroundStyle(Palette.ink)
                    .opacity(Double(max(0, full * 2 - 1)))
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 5 + (top - 10) * full)
            .padding(.bottom, 8)
        }
        .accessibilityAction(.escape) { close() }
    }
}

// MARK: - Inhalt

struct ProfileData: Decodable, Equatable {
    var name: String?
    var email: String?
    var avatarUrl: String?
    var phone: String?
    var street: String?
    var zip: String?
    var city: String?
    var emergencyName: String?
    var emergencyPhone: String?
    var about: String?
    var startDate: String?
    var weeklyHours: Double?
    var vacationDays: Int?
    var qualifications: [String]?
    var hourlyRate: Double?
}

private struct ProfileContent: View {
    private enum Field: Hashable { case name, about, phone, street, zip, city, emergencyName, emergencyPhone, hours }
    private enum Place: String, Identifiable { case hours, absences, earnings, documents, devices, learn, card; var id: String { rawValue } }
    private struct Envelope: Decodable { var me: ProfileData? }

    @EnvironmentObject private var state: AppState
    let locked: Bool
    let bottom: CGFloat
    let expand: () -> Void
    @Binding var overPull: CGFloat
    let collapse: () -> Void

    @State private var saved = ProfileData()
    @State private var text: [Field: String] = [:]
    @State private var start: Date?
    @State private var loaded = false
    @State private var error: (Field?, String)?
    @State private var tick: Field?
    @State private var photo: PhotosPickerItem?
    @State private var cropping: EditableImage?
    @State private var photoBusy = false
    /// Zählt hoch, wenn Foto oder Name gespeichert sind: dann lädt die Profilkarte neu.
    @State private var cardTick = 0
    @State private var place: Place?
    @FocusState private var focus: Field?

    private var leads: Bool { state.me?.role == "lead" }

    var body: some View {
        ScrollViewReader { proxy in
            page.onChange(of: focus) { _, f in
                // Feld über die Tastatur holen.
                guard let f else { return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.38) { withAnimation(.schifta) { proxy.scrollTo(f, anchor: .center) } }
            }
        }
    }

    private var page: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                identity.id(Field.name)
                section(T("Kontakt")) {
                    phoneRow(.phone)
                    fixed(T("E-Mail"), state.me?.email ?? saved.email ?? "")
                }
                section(T("Anschrift")) {
                    row(.street, T("Straße"), T("Straße und Hausnummer"), .default, .fullStreetAddress)
                    HStack(alignment: .top, spacing: 14) {
                        row(.zip, T("PLZ"), "84359", .numberPad, .postalCode).frame(width: 104)
                        row(.city, T("Ort"), T("Ort"), .default, .addressCity)
                    }
                }
                section(T("Im Notfall")) {
                    row(.emergencyName, T("Wen rufen wir an?"), T("Name"), .default, .name)
                    phoneRow(.emergencyPhone)
                }
                work
                EmployersSection()
                if state.lens != .client { links }
                if let e = error, e.0 == nil { Text(e.1).font(Typo.strong).foregroundStyle(Palette.danger).padding(.horizontal, 4) }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 4)
            .padding(.bottom, 40 + bottom)
            .opacity(loaded ? 1 : 0.55)
        }
        .scrollDisabled(locked)
        .scrollDismissesKeyboard(.interactively)
        .onScrollGeometryChange(for: CGFloat.self, of: { $0.contentOffset.y + $0.contentInsets.top }) { _, v in overPull = min(0, v) }
        .onScrollPhaseChange { old, new in
            // Ganz oben weiter nach unten ziehen klappt die Seite wieder auf halb.
            if old == .interacting, new != .interacting, overPull < -70 { collapse() }
        }
        .onChange(of: focus) { old, new in
            if new != nil, locked { expand() }
            if let old, old != new { save(old) }
        }
        // Immer erst zuschneiden, dann hochladen (Stefan, 15.12.2026).
        .onChange(of: photo) { _, p in if let p { Task { await pickUp(p) } } }
        .sheet(item: $cropping) { e in
            AvatarEditorSheet(image: e.image) { out in Task { await upload(out) } }
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
        .task { await load() }
        .onDisappear { if let f = focus { save(f) } }
        .sheet(item: $place) { p in
            NavigationStack {
                Group {
                    switch p {
                    case .hours: TimesheetView()
                    case .absences: AbsencesView()
                    case .earnings: EarningsView()
                    case .documents: DocumentsNativeView()
                    case .devices: DevicesNativeView()
                    case .learn: LearnNativeView()
                    case .card: MarketView(opensCard: true)
                    }
                }
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button { place = nil } label: { HeadIcon("xmark") }
                            .accessibilityLabel(T("Schließen"))
                    }
                }
            }
            .schiftaSheet()
        }
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button(T("Fertig")) { focus = nil }.font(Typo.strong)
            }
        }
    }

    // MARK: Teile

    private var identity: some View {
        let mail = state.me?.email
        let who = state.me?.name ?? mail ?? ""
        return VStack(alignment: .leading, spacing: 16) {
            ProfileCard(name: who, reload: cardTick, industry: state.company?.company?.industry) { _ in
                PhotosPicker(selection: $photo, matching: .images) {
                    ProfileCardKey(symbol: "camera", title: photoBusy ? T("Lädt …") : T("Foto ändern"))
                }
                .disabled(photoBusy)
                .accessibilityLabel(T("Profilfoto ändern"))
                if state.lens != .client, !state.isFree, !state.needsWay {
                    Button { place = .card } label: { ProfileCardKey(symbol: "dot.radiowaves.left.and.right", title: T("Marktplatz")) }
                        .buttonStyle(PressStyle())
                }
            }
            // Name und der Satz über sich stehen in einer weißen Karte mit beschrifteten Feldern (Stefan, 26.12.2026, 06:45:
            // „Das hier passt nicht": Name, Schild und blasser Platzhalter hingen lose unter der Karte).
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 8) {
                    Text(T("Name")).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft)
                    Spacer(minLength: 0)
                    if state.lens != .client, let t = state.company?.company?.mine { TarifTag(tarif: t) }
                }
                HStack(spacing: 8) {
                    TextField(T("Dein Name"), text: bind(.name), axis: .vertical).lineLimit(1...2)
                        .font(.pt(18, .bold)).foregroundStyle(Palette.ink)
                        .textContentType(.name).submitLabel(.done).focused($focus, equals: .name)
                        .onSubmit { focus = nil }
                    mark(.name)
                }
                .padding(.horizontal, 14).padding(.vertical, 12).frame(minHeight: 50)
                .background(Palette.field, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                if let e = error, e.0 == .name { Text(e.1).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                Text(T("Über dich")).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft).padding(.top, 4)
                HStack(spacing: 8) {
                    TextField(T("Ein Satz über dich"), text: bind(.about), axis: .vertical).lineLimit(1...3)
                        .font(.pt(17, .medium)).foregroundStyle(Palette.ink)
                        .submitLabel(.done).focused($focus, equals: .about)
                        .onChange(of: text[.about] ?? "") { _, v in if v.count > 140 { text[.about] = String(v.prefix(140)) }; if v.contains("\n") { text[.about] = v.replacingOccurrences(of: "\n", with: ""); focus = nil } }
                    mark(.about)
                }
                .padding(.horizontal, 14).padding(.vertical, 12).frame(minHeight: 50)
                .background(Palette.field, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                Text(T("Die Karte oben ist die Vorschau: so sehen dich Team und Leitung, wenn sie auf dein Profil tippen.")).font(Typo.small).foregroundStyle(Palette.soft).padding(.top, 2)
            }
            .padding(18)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        }
        .padding(.bottom, 8)
    }

    private var role: String {
        switch state.lens {
        case .admin: return state.company?.isOwner == true ? T("Inhaber") : state.company?.company != nil ? T("Admin") : T("Leitung")
        case .client: return T("Auftraggeber")
        case .worker: return workerWord(state.company?.company?.industry)
        }
    }

    @ViewBuilder
    private var work: some View {
        let skills = (saved.qualifications ?? []).joined(separator: ", ")
        if leads {
            section(T("Arbeit")) {
                HStack {
                    Text(T("Dabei seit")).font(Typo.body).foregroundStyle(Palette.soft)
                    Spacer()
                    if let d = start {
                        DatePicker("", selection: Binding(get: { d }, set: { start = $0; saveStart($0) }), in: ...Date(), displayedComponents: .date)
                            .labelsHidden().tint(Palette.switchOn)
                    } else {
                        Button { start = Date(); saveStart(Date()); if locked { expand() } } label: {
                            Text(T("Datum wählen")).font(Typo.strong).foregroundStyle(Palette.ink)
                                .padding(.horizontal, 14).padding(.vertical, 8).background(Palette.fill, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .frame(minHeight: 44)
                row(.hours, T("Stunden pro Woche"), T("z. B. 38,5"), .decimalPad, nil)
                if !skills.isEmpty { fixed(T("Fähigkeiten"), skills) }
            }
        } else if saved.startDate != nil || saved.weeklyHours != nil || saved.vacationDays != nil || saved.hourlyRate != nil || !skills.isEmpty {
            section(T("Arbeit")) {
                if let d = Fmt.date(fromDayKey: saved.startDate) { fixed(T("Dabei seit"), Fmt.date(d)) }
                if let h = saved.weeklyHours { fixed(T("Stunden pro Woche"), number(h)) }
                if let v = saved.vacationDays { fixed(T("Urlaubstage im Jahr"), "\(v)") }
                if let r = saved.hourlyRate { fixed(T("Stundenlohn"), r.formatted(.currency(code: "EUR"))) }
                if !skills.isEmpty { fixed(T("Fähigkeiten"), skills) }
                Text(T("Das trägt deine Leitung ein.")).font(Typo.small).foregroundStyle(Palette.soft)
            }
        }
    }

    private var links: some View {
        VStack(spacing: 0) {
            link("i3d-uhr", T("Meine Stunden"), .hours)
            link("i3d-kalender", T("Abwesenheiten"), .absences)
            link("i3d-preise", T("Verdienst"), .earnings)
            link("i3d-dokumente", T("Dokumente"), .documents)
            link("i3d-wischmop", T("Geräte"), .devices)
            link("i3d-dokumente", T("Wissen"), .learn)
        }
        .padding(.vertical, 6)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)).environment(\.onCard, true)
    }

    private func link(_ image: String, _ title: String, _ target: Place) -> some View {
        Button { place = target } label: {
            HStack(spacing: 14) {
                Image(image).resizable().scaledToFit().frame(width: 32, height: 32)
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.mark(14, .bold)).foregroundStyle(Palette.faint)
            }
            .padding(.horizontal, 18).frame(minHeight: 58).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func section<C: View>(_ title: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title).font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
            content()
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)).environment(\.onCard, true)
    }

    private func row(_ field: Field, _ label: String, _ hint: String, _ keys: UIKeyboardType, _ content: UITextContentType?) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(Typo.small).foregroundStyle(Palette.soft)
            HStack(spacing: 8) {
                TextField(hint, text: bind(field))
                    .font(.pt(18, .semibold)).foregroundStyle(Palette.ink)
                    .keyboardType(keys).textContentType(content).autocorrectionDisabled()
                    .submitLabel(.done).focused($focus, equals: field).onSubmit { focus = nil }
                    .frame(minHeight: 32)
                mark(field)
            }
            if let e = error, e.0 == field { Text(e.1).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
        }
        .contentShape(Rectangle())
        .onTapGesture { focus = field }
        .id(field)
    }

    private func phoneRow(_ field: Field) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(T("Telefon")).font(Typo.small).foregroundStyle(Palette.soft)
            HStack(spacing: 8) {
                PhoneField(hint: T("Nummer"), text: bind(field), focus: $focus, field: field) { if focus != field { save(field) } }
                mark(field)
            }
            if let e = error, e.0 == field { Text(e.1).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
        }
        .id(field)
    }

    private func fixed(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(Typo.small).foregroundStyle(Palette.soft)
            Text(value).font(.pt(18, .semibold)).foregroundStyle(Palette.ink).textSelection(.enabled)
        }
    }

    /// Häkchen, kurz nachdem ein Feld gespeichert ist.
    @ViewBuilder
    private func mark(_ field: Field) -> some View {
        if tick == field {
            Image(systemName: "checkmark.circle.fill").font(.mark(20, .bold)).foregroundStyle(Palette.live)
                .transition(.scale.combined(with: .opacity)).accessibilityLabel(T("Gespeichert"))
        }
    }

    // MARK: Laden und Speichern

    private func bind(_ f: Field) -> Binding<String> {
        Binding(get: { text[f] ?? "" }, set: { text[f] = $0; if error?.0 == f { error = nil } })
    }

    private func number(_ v: Double) -> String { v.formatted(.number.precision(.fractionLength(0...2)).locale(Locale(identifier: "de_DE"))) }

    private func value(_ f: Field) -> String {
        switch f {
        case .name: return saved.name ?? ""
        case .about: return saved.about ?? ""
        case .phone: return saved.phone ?? ""
        case .street: return saved.street ?? ""
        case .zip: return saved.zip ?? ""
        case .city: return saved.city ?? ""
        case .emergencyName: return saved.emergencyName ?? ""
        case .emergencyPhone: return saved.emergencyPhone ?? ""
        case .hours: return saved.weeklyHours.map { number($0) } ?? ""
        }
    }

    private func key(_ f: Field) -> String {
        switch f {
        case .name: return "name"
        case .about: return "about"
        case .phone: return "phone"
        case .street: return "street"
        case .zip: return "zip"
        case .city: return "city"
        case .emergencyName: return "emergencyName"
        case .emergencyPhone: return "emergencyPhone"
        case .hours: return "weeklyHours"
        }
    }

    private func take(_ d: ProfileData, keep: Set<Field> = []) {
        saved = d
        cardTick += 1
        for f in [Field.name, .about, .phone, .street, .zip, .city, .emergencyName, .emergencyPhone, .hours] where f != focus && !keep.contains(f) { text[f] = value(f) }
        start = Fmt.date(fromDayKey: d.startDate)
    }

    private func load() async {
        if saved.name == nil { saved.name = state.me?.name; text[.name] = state.me?.name ?? "" }
        do {
            let r: Envelope = try await state.api.get("api/profile", cacheKey: "profile")
            if let d = r.me { take(d) }
        } catch { self.error = (nil, state.handle(error)) }
        withAnimation(.schifta) { loaded = true }
    }

    private func save(_ f: Field) {
        let now = (text[f] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard loaded, now != value(f) else { return }
        if f == .name, now.isEmpty { text[.name] = value(.name); return }
        var body: [String: Any] = [key(f): now]
        if f == .hours {
            if now.isEmpty { body = ["weeklyHours": NSNull()] }
            else if let n = Double(now.replacingOccurrences(of: ",", with: ".")), n >= 0, n <= 80 { body = ["weeklyHours": n] }
            else { withAnimation { error = (f, T("Bitte eine Zahl bis 80 eintragen.")) }; Haptics.notify(.warning); return }
        }
        send(body, f)
    }

    private func saveStart(_ d: Date) { send(["startDate": Fmt.dayKey(d)], nil) }

    private func send(_ body: [String: Any], _ f: Field?) {
        Task {
            do {
                let r: Envelope = try await state.api.request("PATCH", "api/profile", body: body)
                if let d = r.me {
                    // Andere Felder, die gerade getippt werden, bleiben stehen.
                    let open = Set([Field.name, .about, .phone, .street, .zip, .city, .emergencyName, .emergencyPhone, .hours].filter { $0 != f && (text[$0] ?? "") != value($0) })
                    take(d, keep: open)
                    if var me = state.me { me.name = d.name ?? me.name; me.avatarUrl = d.avatarUrl; state.me = me }
                }
                if error?.0 == f { error = nil }
                Haptics.notify(.success)
                withAnimation(.snappy) { tick = f }
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) { withAnimation { if tick == f { tick = nil } } }
                if f == .name { await state.refreshCompany() }
            } catch {
                withAnimation { self.error = (f, state.handle(error)) }
                Haptics.notify(.error)
            }
        }
    }

    private func pickUp(_ item: PhotosPickerItem) async {
        defer { photo = nil }
        guard let data = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: data) else {
            error = (nil, T("Das Foto konnte nicht gelesen werden."))
            return
        }
        cropping = EditableImage(image: img.thumb(1800))
    }
    private func upload(_ img: UIImage) async {
        photoBusy = true
        defer { photoBusy = false }
        guard let data = img.jpegData(compressionQuality: 0.95), let url = PhotoEncoder.dataURL(from: data, maxSide: 1600, quality: 0.9) else { return }
        do {
            let r: Envelope = try await state.api.request("PATCH", "api/profile", body: ["avatar": url])
            if var me = state.me, let d = r.me { me.avatarUrl = d.avatarUrl; state.me = me }
            await state.refreshCompany()
            Haptics.notify(.success)
        } catch { self.error = (nil, state.handle(error)) }
    }
}
