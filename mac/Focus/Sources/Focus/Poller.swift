import AppKit
import Foundation
import Observation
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

    struct Mail: Decodable, Sendable {
        struct Message: Decodable, Sendable {
            let uid: Int
            let from: String
            let subject: String
        }

        let messages: [Message]
    }

    let commands: [Command]
    let reminders: [Reminder]
    let mail: Mail?

    private enum CodingKeys: String, CodingKey {
        case commands, reminders, mail
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        commands = try container.decode([Command].self, forKey: .commands)
        reminders = (try? container.decode([Reminder].self, forKey: .reminders)) ?? []
        mail = (try? container.decodeIfPresent(Mail.self, forKey: .mail)) ?? nil
    }
}

struct ReminderDone: Encodable, Sendable {
    let id: String
}

enum NotificationAccess {
    case unknown, allowed, denied
}

@MainActor
@Observable
final class Poller: NSObject, UNUserNotificationCenterDelegate {
    private static let retry: Duration = .seconds(15)
    private static let pause: Duration = .seconds(1)
    private static let category = "reminder"
    private static let doneAction = "done"
    private static let mailCategory = "mail"
    private static let keep = 500

    private(set) var access = NotificationAccess.unknown
    private(set) var lastContact: Date?

    @ObservationIgnored private let model: FocusModel
    @ObservationIgnored private let directory: URL
    @ObservationIgnored private var loop: Task<Void, Never>?
    @ObservationIgnored private var notified: [String]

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
        center.requestAuthorization(options: [.alert, .sound]) { [weak self] granted, error in
            if let error { NSLog("Focus: notifications not allowed: \(error.localizedDescription)") }
            Task { @MainActor in self?.access = granted ? .allowed : .denied }
        }

        NSWorkspace.shared.notificationCenter.addObserver(
            forName: NSWorkspace.didWakeNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated { self?.restart() }
        }
        restart()
    }

    private func restart() {
        loop?.cancel()
        loop = Task { [weak self] in
            while !Task.isCancelled {
                guard let self else { return }
                let reached = await self.poll()
                try? await Task.sleep(for: reached ? Self.pause : Self.retry)
            }
        }
    }

    private func poll() async -> Bool {
        guard let sync = SyncClient(directory: directory) else { return false }
        let result = await sync.get(
            "api/mac/poll",
            as: PollResult.self,
            query: [URLQueryItem(name: "wait", value: "1")],
            timeout: 40
        )
        await refreshAccess()
        guard let result, !Task.isCancelled else { return false }
        lastContact = Date()
        run(result.commands)
        notify(result.reminders)
        if let mail = result.mail { notify(mail) }
        return true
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
        saveNotified()
    }

    private func notify(_ mail: PollResult.Mail) {
        let fresh = mail.messages.filter { !notified.contains(key($0)) }
        guard !fresh.isEmpty else { return }
        for message in fresh.reversed() {
            let content = UNMutableNotificationContent()
            content.title = message.from
            content.body = message.subject
            content.sound = .default
            content.categoryIdentifier = Self.mailCategory
            content.threadIdentifier = Self.mailCategory
            content.userInfo = ["kind": "mail"]
            let request = UNNotificationRequest(identifier: key(message), content: content, trigger: nil)
            UNUserNotificationCenter.current().add(request) { error in
                if let error { NSLog("Focus: could not show mail: \(error.localizedDescription)") }
            }
            notified.append(key(message))
        }
        saveNotified()
    }

    private func saveNotified() {
        notified = Array(notified.suffix(Self.keep))
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            try JSONEncoder().encode(notified).write(to: notifiedURL, options: .atomic)
        } catch {
            NSLog("Focus: could not save notified reminders: \(error)")
        }
    }

    private func refreshAccess() async {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional: access = .allowed
        case .denied: access = .denied
        default: access = .unknown
        }
    }

    func openSettings() {
        if let url = URL(string: "x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=com.nenadmarinkovic.focus") {
            NSWorkspace.shared.open(url)
        }
    }

    func sendTest() {
        let content = UNMutableNotificationContent()
        content.title = "Reminders are on"
        content.body = "This is how a due reminder from i will look."
        content.sound = .default
        content.categoryIdentifier = Self.category
        UNUserNotificationCenter.current().add(
            UNNotificationRequest(identifier: "test-\(UUID().uuidString)", content: content, trigger: nil)
        ) { error in
            if let error { NSLog("Focus: test notification failed: \(error.localizedDescription)") }
        }
    }

    private func key(_ reminder: PollResult.Reminder) -> String {
        "\(reminder.id)|\(reminder.day)|\(reminder.time ?? "")"
    }

    private func key(_ message: PollResult.Mail.Message) -> String {
        "mail|\(message.uid)"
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
        let info = response.notification.request.content.userInfo
        let id = info["id"] as? String
        let mail = info["kind"] as? String == "mail"
        let action = response.actionIdentifier
        await MainActor.run { self.respond(action: action, id: id, mail: mail) }
    }

    private func respond(action: String, id: String?, mail: Bool) {
        guard let sync = SyncClient(directory: directory) else { return }
        if mail {
            if action == UNNotificationDefaultActionIdentifier { NSWorkspace.shared.open(sync.config.url.appending(path: "mail")) }
            return
        }
        if action == Self.doneAction, let id {
            Task { _ = await sync.post("api/mac/reminders/done", ReminderDone(id: id)) }
        } else if action == UNNotificationDefaultActionIdentifier {
            NSWorkspace.shared.open(sync.config.url.appending(path: "tasks"))
        }
    }
}
