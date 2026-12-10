import Foundation

struct Session: Codable, Identifiable, Equatable {
    let id: UUID
    let start: Date
    var end: Date
    let plannedMinutes: Int
    var completed: Bool
    var finished: Bool
    var synced: Bool

    func duration(until now: Date) -> TimeInterval {
        max(0, min(end, now).timeIntervalSince(start))
    }
}

struct FocusPayload: Encodable, Sendable {
    let id: String
    let start: Date
    let end: Date
    let plannedMinutes: Int
    let completed: Bool
    let running: Bool

    init(_ session: Session) {
        id = session.id.uuidString.lowercased()
        start = session.start
        end = session.end
        plannedMinutes = session.plannedMinutes
        completed = session.completed
        running = !session.finished
    }
}

struct SessionStore {
    let directory: URL

    init(directory: URL = FileManager.default.homeDirectoryForCurrentUser
        .appending(path: "Library/Application Support/focus", directoryHint: .isDirectory)) {
        self.directory = directory
    }

    private var sessionsURL: URL { directory.appending(path: "sessions.json") }
    private var stateURL: URL { directory.appending(path: "state") }
    private var scrollURL: URL { directory.appending(path: "scroll.json") }

    private static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return encoder
    }()

    private static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return decoder
    }()

    func load() -> [Session] {
        guard let data = try? Data(contentsOf: sessionsURL) else { return [] }
        return (try? Self.decoder.decode([Session].self, from: data)) ?? []
    }

    func save(_ sessions: [Session]) {
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            try Self.encoder.encode(sessions).write(to: sessionsURL, options: .atomic)
        } catch {
            NSLog("Focus: could not save sessions: \(error)")
        }
    }

    func loadScroll() -> [ScrollSession] {
        guard let data = try? Data(contentsOf: scrollURL) else { return [] }
        return (try? Self.decoder.decode([ScrollSession].self, from: data)) ?? []
    }

    func saveScroll(_ sessions: [ScrollSession]) {
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            try Self.encoder.encode(sessions).write(to: scrollURL, options: .atomic)
        } catch {
            NSLog("Focus: could not save scroll sessions: \(error)")
        }
    }

    func writeBlock(until end: Date?) {
        let value = end.map { Int($0.timeIntervalSince1970) } ?? 0
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            try "\(value)\n".write(to: stateURL, atomically: false, encoding: .utf8)
        } catch {
            NSLog("Focus: could not write state: \(error)")
        }
    }
}
