import PhotosUI
import SwiftUI

/// KONTROLLE / RUNDGANG EINTRAGEN: Der Admin trägt seinen Rundgang ein,
/// der Auftraggeber (Client) seine eigene Kontrolle — Bereich für Bereich
/// mit erledigt-Häkchen und Zustands-Skala, dazu Kommentar und Foto.
/// Geht an POST /api/inspections; die Historie je Objekt sehen Admin und
/// der zuständige Client.
struct InspectionFormView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss

    let preselectedSite: String?

    @State private var siteName = ""
    @State private var rows: [Row] = Row.defaults
    @State private var note = ""
    @State private var photoItem: PhotosPickerItem?
    @State private var photoDataURL: String?

    struct Row: Identifiable {
        let id = UUID()
        var label: String
        var done: Bool = true
        var condition: ConditionLevel? = nil

        /// Start-Checkliste Reinigung — im Formular frei änderbar/erweiterbar.
        static var defaults: [Row] {
            [
                Row(label: "Eingang"),
                Row(label: "Räume"),
                Row(label: "Sanitär"),
                Row(label: "Küche"),
                Row(label: "Boden"),
            ]
        }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    Text(state.lens == .client ? "Kontrolle eintragen" : "Rundgang eintragen")
                        .schiftaHeadline()
                        .foregroundStyle(SchiftaTheme.ink)

                    // Objekt
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Objekt")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(SchiftaTheme.soft)
                        if state.sites.count > 1 {
                            Picker("Objekt", selection: $siteName) {
                                ForEach(state.sites) { site in
                                    Text(site.name).tag(site.name)
                                }
                            }
                            .pickerStyle(.segmented)
                        } else {
                            TextField("Objekt angeben", text: $siteName)
                                .font(.system(size: 17))
                                .padding(.horizontal, 16)
                                .frame(height: 52)
                                .background(SchiftaTheme.fill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        }
                    }

                    // Bereiche
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Bereiche")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(SchiftaTheme.soft)
                        ForEach($rows) { $row in
                            areaRow($row)
                        }
                        Button {
                            rows.append(Row(label: ""))
                        } label: {
                            Label("Bereich hinzufügen", systemImage: "plus")
                                .font(.system(size: 15, weight: .semibold))
                        }
                        .foregroundStyle(SchiftaTheme.ink)
                    }

                    // Kommentar + Foto
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Kommentar")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(SchiftaTheme.soft)
                        TextField("Wie war es vor Ort?", text: $note, axis: .vertical)
                            .lineLimit(2...4)
                            .font(.system(size: 17))
                            .padding(16)
                            .background(SchiftaTheme.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                        if let photoDataURL, let uiImage = ImagePrep.image(fromDataURL: photoDataURL) {
                            Image(uiImage: uiImage)
                                .resizable()
                                .scaledToFill()
                                .frame(maxWidth: .infinity)
                                .frame(height: 170)
                                .clipped()
                                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                        }
                        PhotosPicker(selection: $photoItem, matching: .images) {
                            HStack(spacing: 8) {
                                Image(systemName: "photo")
                                Text(photoDataURL == nil ? "Foto hinzufügen" : "Foto ändern")
                                    .font(.system(size: 16, weight: .semibold))
                            }
                            .foregroundStyle(SchiftaTheme.ink)
                            .padding(.horizontal, 18)
                            .frame(height: 50)
                            .background(SchiftaTheme.fill, in: Capsule())
                        }
                        .onChange(of: photoItem) { _, newItem in
                            Task {
                                if let data = try? await newItem?.loadTransferable(type: Data.self) {
                                    photoDataURL = ImagePrep.dataURL(from: data)
                                }
                            }
                        }
                    }

                    SchiftaPrimaryButton(title: "Kontrolle speichern", isLoading: state.isBusy) {
                        Task { await save() }
                    }
                    .disabled(!canSave)
                    .opacity(canSave ? 1 : 0.4)
                }
                .padding(24)
            }
            .background(SchiftaTheme.paper)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
            }
            .onAppear {
                if siteName.isEmpty {
                    siteName = preselectedSite ?? state.sites.first?.name ?? ""
                }
            }
        }
    }

    private var canSave: Bool {
        !siteName.trimmingCharacters(in: .whitespaces).isEmpty
            && rows.contains { !$0.label.trimmingCharacters(in: .whitespaces).isEmpty }
    }

    private func areaRow(_ row: Binding<Row>) -> some View {
        HStack(spacing: 10) {
            Button {
                row.wrappedValue.done.toggle()
            } label: {
                Image(systemName: row.wrappedValue.done ? "checkmark.circle.fill" : "circle")
                    .foregroundStyle(row.wrappedValue.done ? SchiftaTheme.live : SchiftaTheme.faint)
                    .font(.system(size: 22))
            }
            TextField("Bereich", text: row.label)
                .font(.system(size: 16))
            Menu {
                Button("Kein Zustand") { row.wrappedValue.condition = nil }
                ForEach(ConditionLevel.allCases, id: \.self) { level in
                    Button(level.label) { row.wrappedValue.condition = level }
                }
            } label: {
                HStack(spacing: 5) {
                    if let condition = row.wrappedValue.condition {
                        StatusDot(color: condition.dotColor, size: 8)
                        Text(condition.shortLabel)
                    } else {
                        Text("Zustand")
                    }
                }
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(SchiftaTheme.soft)
                .padding(.horizontal, 12)
                .frame(height: 38)
                .background(SchiftaTheme.fill, in: Capsule())
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(SchiftaTheme.fill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    private func save() async {
        let areas = rows
            .filter { !$0.label.trimmingCharacters(in: .whitespaces).isEmpty }
            .map { InspectionArea(label: $0.label.trimmingCharacters(in: .whitespaces), done: $0.done, condition: $0.condition) }
        let trimmed = note.trimmingCharacters(in: .whitespacesAndNewlines)
        await state.createInspection(
            site: siteName.trimmingCharacters(in: .whitespaces),
            areas: areas,
            note: trimmed.isEmpty ? nil : trimmed,
            photoDataURL: photoDataURL
        )
        dismiss()
    }
}
