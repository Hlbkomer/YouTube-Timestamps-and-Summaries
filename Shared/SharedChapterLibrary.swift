import Foundation

nonisolated struct SharedChapter: Codable, Equatable, Sendable {
    let startSeconds: Int
    let title: String
}

nonisolated struct SharedChapterDocument: Decodable, Sendable {
    let schemaVersion: Int
    let videoId: String
    let chapters: [SharedChapter]

    static func decode(_ data: Data, videoID: String) throws -> SharedChapterDocument {
        guard data.count <= 131_072 else { throw URLError(.dataLengthExceedsMaximum) }
        let document = try JSONDecoder().decode(Self.self, from: data)
        guard document.schemaVersion == 1, document.videoId == videoID,
              (2...300).contains(document.chapters.count) else { throw URLError(.cannotParseResponse) }
        var previous = -1
        for chapter in document.chapters {
            let title = chapter.title.trimmingCharacters(in: .whitespacesAndNewlines)
            guard chapter.startSeconds > previous, chapter.startSeconds <= 359_999,
                  !title.isEmpty, title.count <= 300,
                  !title.unicodeScalars.contains(where: CharacterSet.controlCharacters.contains) else {
                throw URLError(.cannotParseResponse)
            }
            previous = chapter.startSeconds
        }
        return document
    }
}

nonisolated enum SharedChapterLookupResult: Sendable {
    case found(SharedChapterDocument)
    case missing
    case unavailable

    var payload: [String: Any] {
        switch self {
        case .found(let document):
            return ["ok": true, "videoId": document.videoId, "found": true,
                    "chapters": document.chapters.map { ["startSeconds": $0.startSeconds, "title": $0.title] }]
        case .missing: return ["ok": true, "found": false]
        case .unavailable: return ["ok": false, "found": false]
        }
    }
}

private nonisolated final class SharedChapterRedirectDelegate: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

/// Public static data only. This client never reads provider credentials or sends transcripts.
actor SharedChapterLibrary {
    static let shared = SharedChapterLibrary()
    nonisolated static let baseURL = URL(string: "https://hlbkomer.github.io/YouTube-Shared-Chapters/chapters/")!
    private let session: URLSession
    private let ownsSession: Bool
    private let now: @Sendable () -> Date
    private var cached: [String: (result: SharedChapterLookupResult, expiresAt: Date)] = [:]
    private var pending: [String: Task<SharedChapterLookupResult, Never>] = [:]

    init(session: URLSession? = nil, now: @escaping @Sendable () -> Date = { Date() }) {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.urlCache = nil
        configuration.timeoutIntervalForResource = 3
        self.session = session ?? URLSession(configuration: configuration, delegate: SharedChapterRedirectDelegate(), delegateQueue: nil)
        self.ownsSession = session == nil
        self.now = now
    }

    deinit { if ownsSession { session.invalidateAndCancel() } }

    nonisolated static func request(videoID: String) throws -> URLRequest {
        guard videoID.range(of: #"^[A-Za-z0-9_-]{11}$"#, options: .regularExpression) != nil else { throw URLError(.badURL) }
        var request = URLRequest(url: baseURL.appendingPathComponent(videoID + ".json"), cachePolicy: .reloadIgnoringLocalCacheData)
        request.timeoutInterval = 3
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue(GenerationSettings.providerUserAgent, forHTTPHeaderField: "User-Agent")
        return request
    }

    func lookup(videoID: String) async -> SharedChapterLookupResult {
        guard (try? Self.request(videoID: videoID)) != nil else { return .unavailable }
        if let entry = cached[videoID], entry.expiresAt > now() { return entry.result }
        if let task = pending[videoID] { return await task.value }
        let session = session
        let task = Task { await Self.fetch(videoID: videoID, session: session) }
        pending[videoID] = task
        let result = await task.value
        pending[videoID] = nil
        let ttl: TimeInterval
        switch result { case .found: ttl = 3600; case .missing: ttl = 300; case .unavailable: ttl = 15 }
        if cached.count >= 128, let oldest = cached.min(by: { $0.value.expiresAt < $1.value.expiresAt })?.key { cached[oldest] = nil }
        cached[videoID] = (result, now().addingTimeInterval(ttl))
        return result
    }

    private nonisolated static func fetch(videoID: String, session: URLSession) async -> SharedChapterLookupResult {
        do {
            let (data, response) = try await session.data(for: request(videoID: videoID))
            guard let response = response as? HTTPURLResponse else { return .unavailable }
            if response.statusCode == 404 { return .missing }
            guard response.statusCode == 200 else { return .unavailable }
            return .found(try SharedChapterDocument.decode(data, videoID: videoID))
        } catch { return .unavailable }
    }
}
