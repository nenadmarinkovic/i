import Foundation

/// Sends finished sessions to i (`POST /api/focus/sessions`).
///
/// Configured by `~/Library/Application Support/focus/sync.json`:
/// `{ "url": "https://i.nenadmarinkovic.com", "token": "..." }`
/// Without that file, sync is off and sessions stay local.
struct SessionSync: Sendable {
    struct Config: Decodable, Sendable {
        let url: URL
        let token: String
    }

    private struct Payload: Encodable {
        let id: String
        let start: Date
        let end: Date
        let plannedMinutes: Int
        let completed: Bool
    }

    let config: Config

    init?(directory: URL) {
        let file = directory.appending(path: "sync.json")
        guard let data = try? Data(contentsOf: file) else { return nil }
        do {
            config = try JSONDecoder().decode(Config.self, from: data)
        } catch {
            NSLog("Focus: could not read sync.json: \(error)")
            return nil
        }
    }

    private static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        return encoder
    }()

    /// True only when the server accepted the session (2xx).
    func send(_ session: Session) async -> Bool {
        var request = URLRequest(url: config.url.appending(path: "api/focus/sessions"))
        request.httpMethod = "POST"
        request.timeoutInterval = 15
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(config.token)", forHTTPHeaderField: "Authorization")

        do {
            request.httpBody = try Self.encoder.encode(Payload(
                id: session.id.uuidString.lowercased(),
                start: session.start,
                end: session.end,
                plannedMinutes: session.plannedMinutes,
                completed: session.completed
            ))
            let (_, response) = try await URLSession.shared.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            if !(200..<300).contains(status) {
                NSLog("Focus: sync of \(session.id) got HTTP \(status)")
            }
            return (200..<300).contains(status)
        } catch {
            NSLog("Focus: sync of \(session.id) failed: \(error.localizedDescription)")
            return false
        }
    }
}
