import AppKit
import Foundation
import UserNotifications

struct PollResult: Decodable, Sendable {
    struct Command: Decodable, Sendable {
        let id: String
        let kind: String
        let minutes: Int?
    }

    struct Reminder: Decodable, Sendable {
        let id: String
        let text: String
        let day: String
        let time: String?
    }

    let commands: [Command]
    let reminders: [Reminder]
}

struct ReminderDone: Encodable, Sendable {
    let id: String
}

@MainActor
final class Poller: NSObject, UNUserNotificationCenterDelegate {
    private static let interval: TimeInterval = 15
    private static let category = "reminder"
    private static let doneAction = "done"
    private static let keep = 500

    private let model: FocusModel
    private let directory: URL
    private var timer: Timer?
    private var polling = false
    private var notified: [String]

    private var notifiedURL: URL { directory.appending(path: "notified.json") }

    init(model: FocusModel, directory: URL = SessionStore().directory) {
        self.model = model
        self.directory = directory
        notified = (try? JSONDecoder().decode([String].self, from: Data(contentsOf: directory.appending(path: "notified.json")))) ?? []
        super.init()

        let center = UNUserNotificationCenter.current()
        center.delegate = self
        center.setNotificationCategories([
            UNNotificationCategory(
                identifier: Self.category,
                actions: [UNNotificationAction(identifier: Self.doneAction, title: "Done")],
                intentIdentifiers: []
            ),
        ])
        center.requestAuthorization(options: [.alert, .sound]) { granted, error in
            if let error { NSLog("Focus: notifications not allowed: \(error.localizedDescription)") }
            else if !granted { NSLog("Focus: notifications turned off") }
        }

        timer = Timer.scheduledTimer(withTimeInterval: Self.interval, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.poll() }
        }
        timer?.tolerance = 2
        poll()
    }

    private func poll() {
        guard !polling, let sync = SyncClient(directory: directory) else { return }
        polling = true
        Task {
            let result = await sync.get("api/mac/poll", as: PollResult.self)
            polling = false
            guard let result else { return }
            run(result.commands)
            notify(result.reminders)
        }
    }

    private func run(_ commands: [PollResult.Command]) {
        for command in commands {
            switch command.kind {
            case "start":
                if let minutes = command.minutes, FocusModel.durations.contains(minutes) {
                    model.start(minutes: minutes)
                }
            case "stop":
                model.stop()
            default:
                break
            }
        }
    }

    private func notify(_ reminders: [PollResult.Reminder]) {
        let fresh = reminders.filter { !notified.contains(key($0)) }
        guard !fresh.isEmpty else { return }
        for reminder in fresh {
            let content = UNMutableNotificationContent()
            content.title = reminder.text
            content.body = reminder.time.map { "Due at \($0)" } ?? "Due today"
            content.sound = .default
            content.categoryIdentifier = Self.category
            content.userInfo = ["id": reminder.id]
            let request = UNNotificationRequest(identifier: key(reminder), content: content, trigger: nil)
            UNUserNotificationCenter.current().add(request) { error in
                if let error { NSLog("Focus: could not show reminder: \(error.localizedDescription)") }
            }
            notified.append(key(reminder))
        }
        notified = Array(notified.suffix(Self.keep))
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            try JSONEncoder().encode(notified).write(to: notifiedURL, options: .atomic)
        } catch {
            NSLog("Focus: could not save notified reminders: \(error)")
        }
    }

    private func key(_ reminder: PollResult.Reminder) -> String {
        "\(reminder.id)|\(reminder.day)|\(reminder.time ?? "")"
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        let id = response.notification.request.content.userInfo["id"] as? String
        let action = response.actionIdentifier
        await MainActor.run { self.respond(action: action, id: id) }
    }

    private func respond(action: String, id: String?) {
        guard let sync = SyncClient(directory: directory) else { return }
        if action == Self.doneAction, let id {
            Task { _ = await sync.post("api/mac/reminders/done", ReminderDone(id: id)) }
        } else if action == UNNotificationDefaultActionIdentifier {
            NSWorkspace.shared.open(sync.config.url.appending(path: "reminders"))
        }
    }
}
