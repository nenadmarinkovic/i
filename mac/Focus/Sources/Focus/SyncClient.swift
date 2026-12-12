import Foundation

struct SyncClient: Sendable {
    struct Config: Decodable, Sendable {
        let url: URL
        let token: String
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

    private static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return decoder
    }()

    func get<Result: Decodable & Sendable>(
        _ path: String,
        as type: Result.Type,
        query: [URLQueryItem] = [],
        timeout: TimeInterval = 15
    ) async -> Result? {
        var request = URLRequest(url: config.url.appending(path: path).appending(queryItems: query))
        request.timeoutInterval = timeout
        request.setValue("Bearer \(config.token)", forHTTPHeaderField: "Authorization")
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard (200..<300).contains(status) else {
                NSLog("Focus: GET \(path) got HTTP \(status)")
                return nil
            }
            return try Self.decoder.decode(type, from: data)
        } catch is CancellationError {
            return nil
        } catch let error as URLError where error.code == .cancelled {
            return nil
        } catch {
            NSLog("Focus: GET \(path) failed: \(error.localizedDescription)")
            return nil
        }
    }

    func post<Body: Encodable & Sendable>(_ path: String, _ body: Body) async -> Bool {
        var request = URLRequest(url: config.url.appending(path: path))
        request.httpMethod = "POST"
        request.timeoutInterval = 15
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(config.token)", forHTTPHeaderField: "Authorization")

        do {
            request.httpBody = try Self.encoder.encode(body)
            let (_, response) = try await URLSession.shared.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            if !(200..<300).contains(status) {
                NSLog("Focus: POST \(path) got HTTP \(status)")
            }
            return (200..<300).contains(status)
        } catch {
            NSLog("Focus: POST \(path) failed: \(error.localizedDescription)")
            return false
        }
    }
}
