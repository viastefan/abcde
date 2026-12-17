import PhotosUI
import QuickLook
import SwiftUI
import UniformTypeIdentifiers

/// Freischaltung für den Marktplatz (Stefan, 16.12.2026): einmal Person, Gewerbe, Steuer und die
/// rechtlichen Punkte. Ohne geht nur Anschauen. Wie MarketPass.tsx, Regeln in lib/market-pass.ts.
struct MarketPassSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var model: MarketModel
    let onSaved: () -> Void

    @State private var name = ""
    @State private var birth = Calendar.current.date(byAdding: .year, value: -30, to: Date()) ?? Date()
    @State private var birthSet = false
    @State private var street = ""
    @State private var zip = ""
    @State private var city = ""
    @State private var country = "DE"
    @State private var form = "einzel"
    @State private var firm = ""
    @State private var insurer = ""
    @State private var taxNumber = ""
    @State private var taxId = ""
    @State private var vatId = ""
    @State private var agreed: Set<String> = []
    @State private var docName = ""
    @State private var docUrl: String?
    @State private var photo: PhotosPickerItem?
    @State private var choosingPhoto = false
    @State private var choosingFile = false
    @State private var problem: String?
    @State private var filled = false

    private var pass: MarketPass? { model.data?.pass }
    private var demo: Bool { (model.data?.myEmail ?? "").hasSuffix("@beispiel.de") }

    private static let points: [String] = ["gewerbe", "frei", "abgaben", "haftung", "team", "schifta"]
    private func point(_ k: String) -> String {
        switch k {
        case "gewerbe": return T("Ich arbeite selbstständig auf eigene Rechnung und mein Gewerbe ist angemeldet.")
        case "frei": return T("Ich entscheide selbst, welche Aufträge ich annehme und wie ich sie ausführe. Ich arbeite nicht auf Dauer nur für einen einzigen Betrieb.")
        case "abgaben": return T("Um Steuern, Krankenversicherung und Vorsorge kümmere ich mich selbst.")
        case "haftung": return T("Ich bin betrieblich haftpflichtversichert und stehe für meine Arbeit ein.")
        case "team": return T("Wer mit mir kommt, ist selbst selbstständig oder bei mir angemeldet und bekommt mindestens den Mindestlohn.")
        default: return T("Stundello vermittelt nur. Der Vertrag entsteht zwischen dem Betrieb und mir. Meine Angaben stimmen, und Stundello darf sie speichern und melden, wo das Gesetz es verlangt.")
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text(pass?.ok == true ? T("Deine Angaben") : T("Einmal freischalten")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                Text(demo ? T("Beispieldaten. Trag hier nichts Echtes ein.") : T("Ansehen kannst du alles. Zum Annehmen brauchen wir einmal diese Angaben.")).font(Typo.body).foregroundStyle(Palette.soft)
                person
                business
                tax
                head(T("Das bestätigst du"))
                ForEach(Self.points, id: \.self) { k in
                    Button { Haptics.select(); withAnimation(.soft) { if agreed.contains(k) { agreed.remove(k) } else { agreed.insert(k) } } } label: {
                        PassTick(text: point(k), on: agreed.contains(k))
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(agreed.contains(k) ? .isSelected : [])
                }
                if let e = problem ?? model.error { Text(e).font(Typo.strong).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true) }
                BigButton(title: T("Freischalten"), busy: model.busy, go: save).disabled(agreed.count < Self.points.count).padding(.top, 8)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 28).padding(.bottom, 40)
        }
        .scrollDismissesKeyboard(.interactively)
        .pageBackground()
        .onAppear(perform: fill)
        .photosPicker(isPresented: $choosingPhoto, selection: $photo, matching: .images)
        .onChange(of: photo) { _, p in if let p { Task { await take(p) } } }
        .fileImporter(isPresented: $choosingFile, allowedContentTypes: [.pdf, .image]) { r in if case .success(let u) = r { take(u) } }
    }

    private func head(_ t: String) -> some View { Text(t).font(Typo.section).foregroundStyle(Palette.ink).padding(.top, 18) }

    @ViewBuilder private var person: some View {
        head(T("Wer du bist"))
        TextField(T("Vor- und Nachname"), text: $name).textContentType(.name).fieldStyle()
        DatePicker(T("Geburtsdatum"), selection: Binding(get: { birth }, set: { birth = $0; birthSet = true }), in: ...Date(), displayedComponents: .date)
            .font(Typo.body).foregroundStyle(birthSet ? Palette.ink : Palette.soft)
            .padding(.horizontal, 20).frame(minHeight: 60).background(Palette.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        TextField(T("Straße und Hausnummer"), text: $street).textContentType(.fullStreetAddress).fieldStyle()
        HStack(spacing: 8) {
            TextField(T("PLZ"), text: $zip).textContentType(.postalCode).keyboardType(.numberPad).fieldStyle().frame(width: 112)
            TextField(T("Ort"), text: $city).textContentType(.addressCity).fieldStyle()
        }
        HStack(spacing: 8) { pick("DE", T("Deutschland"), $country); pick("AT", T("Österreich"), $country); pick("CH", T("Schweiz"), $country) }
    }

    @ViewBuilder private var business: some View {
        head(T("Dein Gewerbe"))
        HStack(spacing: 8) { pick("einzel", T("Allein"), $form); pick("gbr", T("GbR"), $form); pick("gmbh", T("GmbH, UG"), $form) }
        TextField(form == "einzel" ? T("Name der Firma, falls du einen hast") : T("Name der Firma"), text: $firm).textContentType(.organizationName).fieldStyle()
        Menu {
            Button { choosingPhoto = true } label: { Label(T("Foto"), systemImage: "photo") }
            Button { choosingFile = true } label: { Label(T("Datei"), systemImage: "doc") }
        } label: {
            let have = docUrl != nil || pass?.doc != nil
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(T("Foto der Gewerbeanmeldung")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Text(docUrl != nil ? docName : pass?.doc ?? T("Foto oder PDF, höchstens 3 MB")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                }
                Spacer(minLength: 8)
                Image(systemName: have ? "checkmark" : "plus").font(.mark(17, .heavy)).foregroundStyle(have ? Color(hex: 0x2F9A5C) : Palette.ink)
            }
            .padding(.horizontal, 20).frame(minHeight: 66).background(Palette.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
        TextField(T("Betriebshaftpflicht bei"), text: $insurer).fieldStyle()
    }

    @ViewBuilder private var tax: some View {
        head(T("Steuer"))
        TextField(saved(country == "CH" ? T("UID, z. B. CHE-123.456.789") : T("Steuernummer"), pass?.taxEnd), text: $taxNumber).autocorrectionDisabled().fieldStyle()
        if country == "DE" && form != "gmbh" {
            TextField(saved(T("Steuer-ID, 11 Ziffern"), pass?.idEnd), text: $taxId).keyboardType(.numberPad).fieldStyle()
        }
        TextField(T("USt-ID, falls vorhanden"), text: $vatId).textInputAutocapitalization(.characters).autocorrectionDisabled().fieldStyle()
        if country == "DE" { Text(T("Beides steht auf dem Bescheid vom Finanzamt.")).font(Typo.small).foregroundStyle(Palette.soft).padding(.horizontal, 6) }
    }

    private func saved(_ label: String, _ end: String?) -> String { end.map { label + ", " + T("Gespeichert: %@", $0) } ?? label }

    private func pick(_ key: String, _ title: String, _ value: Binding<String>) -> some View {
        let on = value.wrappedValue == key
        return Button { Haptics.select(); withAnimation(.soft) { value.wrappedValue = key } } label: {
            Text(title).font(.pt(15, .bold)).lineLimit(1).minimumScaleFactor(0.7).foregroundStyle(on ? Palette.startGlyph : Palette.ink)
                .frame(maxWidth: .infinity, minHeight: 48).background(on ? Palette.action : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    private func fill() {
        guard !filled else { return }
        filled = true
        let p = pass
        name = p?.name ?? model.data?.myName ?? ""
        if let b = p?.birth, let d = Fmt.date(fromDayKey: b) { birth = d; birthSet = true }
        street = p?.street ?? ""
        zip = p?.zip ?? model.data?.me?.zip ?? ""
        city = p?.city ?? model.data?.me?.city ?? ""
        country = p?.country ?? "DE"
        form = p?.form ?? "einzel"
        firm = p?.firm ?? ""
        insurer = p?.insurer ?? ""
        vatId = p?.vatId ?? ""
        if p?.ok == true { agreed = Set(Self.points) }
        if demo, p?.at == nil {
            birthSet = true; street = "Altstadt 10"; insurer = "Beispiel Versicherung"; taxNumber = "123/456/78901"; taxId = "86095742719"
            if zip.isEmpty { zip = "84028" }
            if city.isEmpty { city = "Landshut" }
        }
    }

    private func take(_ item: PhotosPickerItem) async {
        guard let data = try? await item.loadTransferable(type: Data.self), let url = PhotoEncoder.dataURL(from: data, maxSide: 1800, quality: 0.8) else {
            problem = T("Das Foto konnte nicht gelesen werden."); return
        }
        problem = nil; docUrl = url; docName = T("Foto")
    }
    private func take(_ u: URL) {
        let scoped = u.startAccessingSecurityScopedResource()
        defer { if scoped { u.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: u) else { problem = T("Die Datei konnte nicht gelesen werden."); return }
        if u.pathExtension.lowercased() == "pdf" {
            guard data.count <= 3_000_000 else { problem = T("Foto oder PDF, höchstens 3 MB"); return }
            docUrl = "data:application/pdf;base64," + data.base64EncodedString()
        } else {
            guard let url = PhotoEncoder.dataURL(from: data, maxSide: 1800, quality: 0.8) else { problem = T("Die Datei konnte nicht gelesen werden."); return }
            docUrl = url
        }
        problem = nil; docName = u.lastPathComponent
    }

    private func save() {
        problem = nil
        var body: [String: Any] = ["action": "pass", "name": name, "street": street, "zip": zip, "city": city, "country": country, "form": form,
                                   "firm": firm, "insurer": insurer, "taxNumber": taxNumber, "taxId": taxId, "vatId": vatId, "agreed": Array(agreed)]
        body["birth"] = birthSet ? Fmt.dayKey(birth) : ""
        if let docUrl { body["docUrl"] = docUrl; body["docName"] = docName }
        Task { if await model.call(state, body) { Haptics.notify(.success); dismiss(); onSaved() } }
    }
}

/// Ein Satz zum Bestätigen mit Haken.
struct PassTick: View {
    let text: String
    let on: Bool
    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: "checkmark").font(.system(size: 12, weight: .heavy)).foregroundStyle(on ? Palette.startGlyph : .clear)
                .frame(width: 26, height: 26).background(on ? Palette.action : Palette.lift, in: Circle())
            Text(text).font(.pt(16, .semibold)).foregroundStyle(Palette.ink).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true).padding(.top, 2)
            Spacer(minLength: 0)
        }
        .padding(16).background(Palette.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }
}

/// Auftragsbestätigung als PDF: wer, was, wann, wofür und was beide bestätigt haben.
struct DealLink: View {
    @EnvironmentObject private var state: AppState
    let gigId: String
    let email: String?
    @State private var file: URL?
    @State private var busy = false
    var body: some View {
        Button {
            busy = true
            Task {
                var q = ["deal": gigId]
                if let email { q["email"] = email }
                do { file = try await state.api.download("GET", "api/market", query: q, fallbackName: "Auftrag.pdf") } catch { state.notice = state.handle(error) }
                busy = false
            }
        } label: {
            HStack(spacing: 8) {
                if busy { ProgressView() } else { Image(systemName: "doc.text.fill").font(.mark(16, .bold)) }
                Text(T("Auftragsbestätigung als PDF")).font(Typo.strong)
            }
            .foregroundStyle(Palette.link).frame(minHeight: 44)
        }
        .buttonStyle(PressStyle()).disabled(busy)
        .quickLookPreview($file)
    }
}
