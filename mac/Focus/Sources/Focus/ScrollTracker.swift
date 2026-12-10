import CoreGraphics
import Foundation
import Observation
import OSLog

struct ScrollSession: Codable, Identifiable, Equatable {
    let id: UUID
    let site: String
    let start: Date
    var end: Date
    var open: Bool
    var synced: Bool

    func duration(from dayStart: Date) -> TimeInterval {
        max(0, end.timeIntervalSince(max(start, dayStart)))
    }
}

struct ScrollPayload: Encodable, Sendable {
    let id: String
    let site: String
    let start: Date
    let end: Date
    let running: Bool

    init(_ session: ScrollSession) {
        id = session.id.uuidString.lowercased()
        site = session.site
        start = session.start
        end = session.end
        running = session.open
    }
}

@MainActor
@Observable
final class ScrollTracker {
    private static let log = Logger(subsystem: "com.nenadmarinkovic.focus", category: "scroll")
    private static let checkInterval: TimeInterval = 5
    private static let idleLimit: TimeInterval = 120
    private static let mergeGap: TimeInterval = 60
    private static let syncRetryInterval: TimeInterval = 5 * 60
    private static let keepDays = 14

    private(set) var sessions: [ScrollSession]
    private(set) var hasAccess = BrowserProbe.hasAccess
    private(set) var site: String?

    @ObservationIgnored private let store: SessionStore
    @ObservationIgnored private var timer: Timer?
    @ObservationIgnored private var lastSave = Date.distantPast
    @ObservationIgnored private var lastReason = ""
    @ObservationIgnored private var syncing = false
    @ObservationIgnored private var resyncRequested = false
    @ObservationIgnored private var lastSyncAttempt = Date.distantPast

    init(store: SessionStore = SessionStore()) {
        self.store = store
        sessions = store.loadScroll()
        if let index = sessions.lastIndex(where: \.open) {
            sessions[index].open = false
            sessions[index].synced = false
            store.saveScroll(sessions)
        }
        timer = Timer.scheduledTimer(withTimeInterval: Self.checkInterval, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.check() }
        }
        syncPending()
    }

    var todayTotal: TimeInterval {
        let dayStart = Calendar.current.startOfDay(for: Date())
        return sessions.filter { $0.end > dayStart }.reduce(0) { $0 + $1.duration(from: dayStart) }
    }

    func requestAccess() {
        BrowserProbe.requestAccess()
    }

    private static var idleSeconds: TimeInterval {
        CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!)
    }

    private func check() {
        let now = Date()
        hasAccess = BrowserProbe.hasAccess
        let idle = Self.idleSeconds
        let probe: BrowserProbe.Probe = !hasAccess
            ? .init(site: nil, reason: "no accessibility access")
            : idle >= Self.idleLimit ? .init(site: nil, reason: "idle") : BrowserProbe.currentSite()
        let current = probe.site
        let reason = "\(probe.site ?? "none"): \(probe.reason.replacingOccurrences(of: #"\(\d+ nodes\)"#, with: "", options: .regularExpression))"
        if reason != lastReason {
            Self.log.notice("scroll: \(probe.site ?? "none", privacy: .public) <- \(probe.reason, privacy: .public), idle \(Int(idle), privacy: .public) s")
            lastReason = reason
        }
        site = current
        var changed = false

        if let index = sessions.lastIndex(where: \.open) {
            if sessions[index].site == current {
                sessions[index].end = now
            } else {
                sessions[index].open = false
                sessions[index].synced = false
                changed = true
            }
        }

        if let current, !sessions.contains(where: \.open) {
            if let index = sessions.indices.last,
               sessions[index].site == current,
               now.timeIntervalSince(sessions[index].end) <= Self.mergeGap {
                sessions[index].open = true
                sessions[index].synced = false
                sessions[index].end = now
            } else {
                sessions.append(ScrollSession(id: UUID(), site: current, start: now, end: now, open: true, synced: false))
            }
            changed = true
        }

        if changed {
            prune(now)
            save(now)
            syncPending()
        } else if sessions.last?.open == true, now.timeIntervalSince(lastSave) >= 30 {
            save(now)
        }

        if now.timeIntervalSince(lastSyncAttempt) >= Self.syncRetryInterval {
            syncPending()
        }
    }

    private func save(_ now: Date) {
        store.saveScroll(sessions)
        lastSave = now
    }

    private func prune(_ now: Date) {
        guard let cutoff = Calendar.current.date(byAdding: .day, value: -Self.keepDays, to: now) else { return }
        sessions.removeAll { $0.synced && $0.end < cutoff }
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
                guard await sync.post("api/scroll/sessions", ScrollPayload(session)) else { break }
                markSynced(session)
            }
            syncing = false
            if resyncRequested {
                resyncRequested = false
                syncPending()
            }
        }
    }

    private func markSynced(_ sent: ScrollSession) {
        guard !sent.open,
              let index = sessions.firstIndex(where: { $0.id == sent.id }),
              sessions[index] == sent else { return }
        sessions[index].synced = true
        store.saveScroll(sessions)
    }
}
