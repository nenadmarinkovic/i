import SwiftUI

@main
struct FocusApp: App {
    private let model = FocusModel()

    var body: some Scene {
        MenuBarExtra {
            FocusMenu(model: model)
        } label: {
            if model.active != nil {
                Text(Format.countdown(model.remaining))
                    .monospacedDigit()
            } else {
                Image(systemName: "circle.dotted")
            }
        }
    }
}

struct FocusMenu: View {
    let model: FocusModel

    var body: some View {
        if model.active != nil {
            Text("Focusing, \(Format.countdown(model.remaining)) left")
            Button("Stop") { model.stop() }
        } else {
            ForEach(FocusModel.durations, id: \.self) { minutes in
                Button("Focus \(Format.duration(minutes: minutes))") { model.start(minutes: minutes) }
            }
            Text("Close open x.com and Reddit tabs first")
        }

        Divider()

        Text("Today: \(Format.total(model.todayTotal))")

        Divider()

        Toggle("Open at Login", isOn: Binding(
            get: { model.opensAtLogin },
            set: { model.setOpensAtLogin($0) }
        ))
        Button("Quit Focus") { NSApplication.shared.terminate(nil) }
            .keyboardShortcut("q")
    }
}
