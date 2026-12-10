import Foundation
import Observation
import ServiceManagement

@MainActor
@Observable
final class FocusModel {
    static let durations = [25, 50, 120]

    private(set) var sessions: [Session]
    private(set) var now = Date()
    private(set) var opensAtLogin = SMAppService.mainApp.status == .enabled

    @ObservationIgnored private let store: SessionStore
    @ObservationIgnored private var timer: Timer?
    @ObservationIgnored private var syncing = false
    @ObservationIgnored private var resyncRequested = false
    @ObservationIgnored private var lastSyncAttempt = Date.distantPast
    private static let syncRetryInterval: TimeInterval = 5 * 60

    init(store: SessionStore = SessionStore()) {
        self.store = store
        sessions = store.load()
        finishIfDue()
        store.writeBlock(until: active?.end)
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.tick() }
        }
        syncPending()
    }

    var active: Session? {
        sessions.last { !$0.finished }
    }

    var remaining: TimeInterval {
        guard let active else { return 0 }
        return max(0, active.end.timeIntervalSince(now))
    }

    var todayTotal: TimeInterval {
        sessions
            .filter { Calendar.current.isDate($0.start, inSameDayAs: now) }
            .reduce(0) { $0 + $1.duration(until: now) }
    }

    func start(minutes: Int) {
        stop()
        let start = Date()
        let session = Session(
            id: UUID(),
            start: start,
            end: start.addingTimeInterval(TimeInterval(minutes * 60)),
            plannedMinutes: minutes,
            completed: false,
            finished: false,
            synced: false
        )
        sessions.append(session)
        now = start
        store.save(sessions)
        store.writeBlock(until: session.end)
        syncPending()
    }

    func stop() {
        guard let index = sessions.lastIndex(where: { !$0.finished }) else { return }
        let stoppedAt = Date()
        sessions[index].end = min(sessions[index].end, stoppedAt)
        sessions[index].finished = true
        now = stoppedAt
        store.save(sessions)
        store.writeBlock(until: nil)
        syncPending()
    }

    func setOpensAtLogin(_ enabled: Bool) {
        do {
            if enabled {
                try SMAppService.mainApp.register()
            } else {
                try SMAppService.mainApp.unregister()
            }
        } catch {
            NSLog("Focus: open at login failed: \(error)")
        }
        opensAtLogin = SMAppService.mainApp.status == .enabled
    }

    private func tick() {
        now = Date()
        finishIfDue()
        if now.timeIntervalSince(lastSyncAttempt) >= Self.syncRetryInterval {
            syncPending()
        }
    }

    private func syncPending() {
        if syncing {
            resyncRequested = true
            return
        }
        guard let sync = SyncClient(directory: store.directory) else { return }
        let pending = sessions.filter { !$0.synced }
        guard !pending.isEmpty else { return }

        syncing = true
        lastSyncAttempt = Date()
        Task {
            for session in pending {
                guard await sync.post("api/focus/sessions", FocusPayload(session)) else { break }
                markSynced(session)
            }
            syncing = false
            if resyncRequested {
                resyncRequested = false
                syncPending()
            }
        }
    }

    private func markSynced(_ sent: Session) {
        guard sent.finished, let index = sessions.firstIndex(where: { $0.id == sent.id }) else { return }
        sessions[index].synced = true
        store.save(sessions)
    }

    private func finishIfDue() {
        guard let index = sessions.lastIndex(where: { !$0.finished }), sessions[index].end <= Date() else { return }
        sessions[index].completed = true
        sessions[index].finished = true
        store.save(sessions)
        store.writeBlock(until: nil)
        syncPending()
    }
}

enum Format {
    static func countdown(_ interval: TimeInterval) -> String {
        let seconds = Int(interval.rounded(.up))
        let h = seconds / 3600
        let m = seconds % 3600 / 60
        let s = seconds % 60
        return h > 0
            ? String(format: "%d:%02d:%02d", h, m, s)
            : String(format: "%d:%02d", m, s)
    }

    static func total(_ interval: TimeInterval) -> String {
        let minutes = Int(interval) / 60
        if minutes < 60 { return "\(minutes) min" }
        return minutes % 60 == 0 ? "\(minutes / 60) h" : "\(minutes / 60) h \(minutes % 60) min"
    }

    static func duration(minutes: Int) -> String {
        minutes < 60 ? "\(minutes) min" : minutes % 60 == 0 ? "\(minutes / 60) hours" : "\(minutes) min"
    }
}
