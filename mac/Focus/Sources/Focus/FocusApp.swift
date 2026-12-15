import SwiftUI

@main
struct FocusApp: App {
    private let model: FocusModel
    private let scroll = ScrollTracker()
    private let poller: Poller

    init() {
        let model = FocusModel()
        self.model = model
        poller = Poller(model: model)
    }

    var body: some Scene {
        MenuBarExtra {
            FocusMenu(model: model, scroll: scroll, poller: poller)
        } label: {
            if model.active != nil {
                Text(Format.countdown(model.remaining))
                    .monospacedDigit()
            } else {
                Image(nsImage: Logo.menuBarImage())
            }
        }
    }
}

struct FocusMenu: View {
    let model: FocusModel
    let scroll: ScrollTracker
    let poller: Poller

    var body: some View {
        if model.active != nil {
            Text("Focusing, \(Format.countdown(model.remaining)) left")
            Button("Stop") { model.stop() }
        } else {
            ForEach(FocusModel.durations, id: \.self) { minutes in
                Button("Focus \(Format.duration(minutes: minutes))") { model.start(minutes: minutes) }
            }
            Text("Close open X, Reddit, N1 and Bluesky tabs first")
        }

        Divider()

        Text("Focus today: \(Format.total(model.todayTotal))")
        Text("Scroll today: \(Format.total(scroll.todayTotal))")
        if !scroll.hasAccess {
            Button("Allow Scroll Tracking…") { scroll.requestAccess() }
        }

        Divider()

        switch poller.access {
        case .allowed:
            Text(poller.lastContact == nil ? "Reminder notifications on, site not reached" : "Reminder notifications on")
            Button("Send Test Notification") { poller.sendTest() }
        case .denied:
            Text("Reminder notifications off")
            Button("Turn On Notifications…") { poller.openSettings() }
        case .unknown:
            Button("Allow Reminder Notifications…") { poller.openSettings() }
        }

        Divider()

        Toggle("Open at Login", isOn: Binding(
            get: { model.opensAtLogin },
            set: { model.setOpensAtLogin($0) }
        ))
        Button("Quit Focus") { NSApplication.shared.terminate(nil) }
            .keyboardShortcut("q")
    }
}
