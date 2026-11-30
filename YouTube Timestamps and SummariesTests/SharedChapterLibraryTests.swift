import Foundation
import Testing
@testable import Timestamps___Summaries_for_YT

@Suite(.serialized)
@MainActor
struct SharedChapterLibraryTests {
    private static let videoID = "9mFfyMWGKiw"
    private static let good = Data(#"{"schemaVersion":1,"videoId":"9mFfyMWGKiw","chapters":[{"startSeconds":1,"title":"First"},{"startSeconds":9360,"title":"Last"}]}"#.utf8)

    @Test func publicRequestHasOneFixedHostAndNoCredentials() throws {
        let request = try SharedChapterLibrary.request(videoID: Self.videoID)
        #expect(request.url?.absoluteString == "https://hlbkomer.github.io/YouTube-Shared-Chapters/chapters/9mFfyMWGKiw.json")
        #expect(request.value(forHTTPHeaderField: "Authorization") == nil)
        #expect(request.value(forHTTPHeaderField: "Cookie") == nil)
        #expect(request.httpBody == nil)
        #expect(request.url?.query == nil)
        #expect(request.timeoutInterval == 3)
        for invalid in ["../secret", "9mFfyMWGKiw?x=1", "", "abcdefghijk/../../"] {
            #expect(throws: (any Error).self) { try SharedChapterLibrary.request(videoID: invalid) }
        }
    }

    @Test func recordsRequireCorrectSchemaVideoAndOrderedPlainTextChapters() throws {
        let valid = try SharedChapterDocument.decode(Self.good, videoID: Self.videoID)
        #expect(valid.chapters.map(\.startSeconds) == [1, 9360])
        #expect(throws: (any Error).self) { try SharedChapterDocument.decode(Self.good, videoID: "abcdefghijk") }
        let base = try JSONSerialization.jsonObject(with: Self.good) as! [String: Any]
        for replacement: [String: Any] in [["startSeconds": -1, "title": "Bad"], ["startSeconds": 1, "title": "Duplicate"],
                                          ["startSeconds": 1.5, "title": "Fraction"], ["startSeconds": 360000, "title": "Too late"],
                                          ["startSeconds": 2, "title": "New\nline"], ["startSeconds": 2, "title": " "]] {
            var json = base; json["chapters"] = [["startSeconds": 1, "title": "First"], replacement]
            let data = try JSONSerialization.data(withJSONObject: json)
            #expect(throws: (any Error).self) { try SharedChapterDocument.decode(data, videoID: Self.videoID) }
        }
        var version = base; version["schemaVersion"] = 2
        let unsupported = try JSONSerialization.data(withJSONObject: version)
        #expect(throws: (any Error).self) { try SharedChapterDocument.decode(unsupported, videoID: Self.videoID) }
        #expect(throws: (any Error).self) { try SharedChapterDocument.decode(Data(repeating: 32, count: 131073), videoID: Self.videoID) }
    }

    @Test func networkReaderSharesConcurrentRequestsAndReturnsOnlyValidatedData() async throws {
        SharedChapterProtocol.configure(status: 200, data: Self.good)
        let session = makeSession(); defer { session.invalidateAndCancel() }
        let library = SharedChapterLibrary(session: session)
        async let one = library.lookup(videoID: Self.videoID)
        async let two = library.lookup(videoID: Self.videoID)
        let results = await [one, two]
        for result in results {
            guard case .found(let document) = result else { Issue.record("Expected shared chapters"); return }
            #expect(document.chapters.count == 2)
        }
        #expect(SharedChapterProtocol.count == 1)
        #expect(SharedChapterProtocol.lastRequest?.url == (try SharedChapterLibrary.request(videoID: Self.videoID)).url)
    }

    @Test func cacheExpirySeparatesMissingFilesFromTransientFailures() async {
        for (status, ttl) in [(200, 3600.0), (404, 300.0), (503, 15.0)] {
            SharedChapterProtocol.configure(status: status, data: Self.good)
            let clock = SharedChapterTestClock()
            let session = makeSession(); defer { session.invalidateAndCancel() }
            let library = SharedChapterLibrary(session: session, now: { clock.date })
            let result = await library.lookup(videoID: Self.videoID)
            if status == 404 { if case .missing = result {} else { Issue.record("Expected a missing file") } }
            if status == 503 { if case .unavailable = result {} else { Issue.record("Expected temporary unavailability") } }
            clock.advance(ttl - 1)
            _ = await library.lookup(videoID: Self.videoID)
            #expect(SharedChapterProtocol.count == 1)
            clock.advance(2)
            _ = await library.lookup(videoID: Self.videoID)
            #expect(SharedChapterProtocol.count == 2)
        }
    }

    @Test func malformedAndNonSuccessResponsesAreUnavailable() async {
        for (status, data) in [(200, Data("<html>Error</html>".utf8)), (302, Self.good), (429, Self.good)] {
            SharedChapterProtocol.configure(status: status, data: data)
            let session = makeSession(); defer { session.invalidateAndCancel() }
            let result = await SharedChapterLibrary(session: session).lookup(videoID: Self.videoID)
            if case .unavailable = result {} else { Issue.record("Invalid data must not become shared chapters") }
        }
        SharedChapterProtocol.configure(status: 200, data: Self.good)
        let session = makeSession(); defer { session.invalidateAndCancel() }
        _ = await SharedChapterLibrary(session: session).lookup(videoID: "../secret")
        #expect(SharedChapterProtocol.count == 0)
    }

    private func makeSession() -> URLSession {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [SharedChapterProtocol.self]
        return URLSession(configuration: configuration)
    }
}

private nonisolated final class SharedChapterTestClock: @unchecked Sendable {
    private let lock = NSLock()
    private var value = Date()
    var date: Date { lock.lock(); defer { lock.unlock() }; return value }
    func advance(_ seconds: TimeInterval) { lock.lock(); defer { lock.unlock() }; value.addTimeInterval(seconds) }
}

private nonisolated final class SharedChapterProtocol: URLProtocol, @unchecked Sendable {
    private static let lock = NSLock()
    nonisolated(unsafe) private static var status = 200
    nonisolated(unsafe) private static var data = Data()
    nonisolated(unsafe) private static var requests: [URLRequest] = []
    static var count: Int { lock.lock(); defer { lock.unlock() }; return requests.count }
    static var lastRequest: URLRequest? { lock.lock(); defer { lock.unlock() }; return requests.last }
    static func configure(status: Int, data: Data) {
        lock.lock(); defer { lock.unlock() }
        self.status = status; self.data = data; requests = []
    }
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        Self.lock.lock()
        Self.requests.append(request)
        let status = Self.status; let data = Self.data
        Self.lock.unlock()
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: data)
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}
