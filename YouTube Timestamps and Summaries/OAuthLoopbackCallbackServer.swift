import Foundation
import Network
import os.log

nonisolated enum OAuthCallbackError: LocalizedError {
    case failed(String)
    var errorDescription: String? { switch self { case .failed(let message): return message } }
}

/// A short-lived HTTP listener for the OAuth redirect. It is bound only to
/// loopback and exists only while the person is actively signing in.
nonisolated final class OAuthLoopbackCallbackServer: @unchecked Sendable {
    static let port: UInt16 = 56_121
    private static let maximumRequestBytes = 16_384

    private let providerName: String
    private let callbackPath: String
    private let listener: NWListener
    private let requestedPort: UInt16?
    private let expectedState: String?
    private let queue = DispatchQueue(label: "app.timestamps-summaries.oauth-callback")
    private let lock = NSLock()
    private let logger = Logger(subsystem: "Matuko.YouTube-Timestamps-and-Summaries", category: "OAuthCallback")
    private var callbackContinuation: CheckedContinuation<URLComponents, Error>?
    private var callbackResult: Result<URLComponents, Error>?
    private var timeoutWorkItem: DispatchWorkItem?
    private var startSemaphore: DispatchSemaphore?
    private var startResult: Result<Void, Error>?
    private var activeConnections: [ObjectIdentifier: NWConnection] = [:]
    private var didCompleteCallback = false
    private var isStopped = false

    var listeningPort: UInt16? {
        listener.port?.rawValue
    }

    init(
        port requestedPort: UInt16? = OAuthLoopbackCallbackServer.port,
        expectedState: String? = nil,
        providerName: String = "Grok",
        callbackPath: String = "/callback"
    ) throws {
        self.providerName = providerName
        self.callbackPath = callbackPath
        self.requestedPort = requestedPort
        self.expectedState = expectedState
        let parameters = NWParameters.tcp
        parameters.requiredInterfaceType = .loopback
        if let requestedPort {
            guard let port = NWEndpoint.Port(rawValue: requestedPort) else {
                throw OAuthCallbackError.failed("Could not start the local \(providerName) sign-in callback.")
            }
            listener = try NWListener(using: parameters, on: port)
        } else {
            listener = try NWListener(using: parameters)
        }
        listener.newConnectionHandler = { [weak self] connection in
            self?.receiveCallback(from: connection)
        }
        listener.stateUpdateHandler = { [weak self] state in
            self?.handleListenerState(state)
        }
    }

    deinit {
        stop()
    }

    func start() throws {
        let semaphore = DispatchSemaphore(value: 0)
        lock.lock()
        startSemaphore = semaphore
        startResult = nil
        lock.unlock()

        listener.start(queue: queue)
        guard semaphore.wait(timeout: .now() + 5) == .success else {
            stop()
            throw OAuthCallbackError.failed("The local \(providerName) sign-in callback did not become ready in time. Please try again.")
        }

        lock.lock()
        let result = startResult
        startResult = nil
        startSemaphore = nil
        lock.unlock()

        if case .failure(let error) = result {
            throw error
        }
        guard let listeningPort else {
            stop()
            throw OAuthCallbackError.failed("The local \(providerName) sign-in callback did not receive a port. Please try again.")
        }
        if let requestedPort, listeningPort != requestedPort {
            stop()
            throw OAuthCallbackError.failed("The local \(providerName) sign-in callback did not start on port \(requestedPort). Please try again.")
        }
        logger.debug("OAuth callback listener is ready on loopback")
    }

    func stop() {
        lock.lock()
        let shouldStop = !isStopped
        isStopped = true
        let timeout = timeoutWorkItem
        timeoutWorkItem = nil
        let callback = callbackContinuation
        callbackContinuation = nil
        let start = startSemaphore
        startSemaphore = nil
        startResult = .failure(OAuthCallbackError.failed("The local \(providerName) sign-in callback stopped unexpectedly."))
        let connections = Array(activeConnections.values)
        activeConnections.removeAll()
        lock.unlock()

        timeout?.cancel()
        if shouldStop {
            listener.cancel()
        }
        for connection in connections {
            connection.stateUpdateHandler = nil
            connection.cancel()
        }
        start?.signal()
        callback?.resume(throwing: OAuthCallbackError.failed("The local \(providerName) sign-in callback stopped unexpectedly."))
    }

    func waitForCallback() async throws -> URLComponents {
        try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                let timeout = DispatchWorkItem { [weak self] in
                    self?.finishCallback(.failure(OAuthCallbackError.failed("\(self?.providerName ?? "Provider") sign-in timed out. Please try again.")))
                }

                lock.lock()
                guard !isStopped else {
                    lock.unlock()
                    timeout.cancel()
                    continuation.resume(throwing: CancellationError())
                    return
                }
                if let result = callbackResult {
                    callbackResult = nil
                    lock.unlock()
                    timeout.cancel()
                    continuation.resume(with: result)
                    return
                }
                guard callbackContinuation == nil, !didCompleteCallback else {
                    lock.unlock()
                    timeout.cancel()
                    continuation.resume(throwing: OAuthCallbackError.failed("The local \(self.providerName) sign-in callback is already waiting for Safari."))
                    return
                }
                callbackContinuation = continuation
                timeoutWorkItem = timeout
                lock.unlock()

                queue.asyncAfter(deadline: .now() + 180, execute: timeout)
            }
        } onCancel: {
            stop()
        }
    }

    private func handleListenerState(_ state: NWListener.State) {
        switch state {
        case .ready:
            finishStart(.success(()))
        case .failed(let error):
            let authError = OAuthCallbackError.failed("The local \(providerName) sign-in callback failed: \(error.localizedDescription)")
            finishStart(.failure(authError))
            finishCallback(.failure(authError))
            stop()
        case .cancelled:
            finishStart(.failure(OAuthCallbackError.failed("The local \(providerName) sign-in callback stopped unexpectedly.")))
        default:
            break
        }
    }

    private func finishStart(_ result: Result<Void, Error>) {
        lock.lock()
        guard let semaphore = startSemaphore else {
            lock.unlock()
            return
        }
        startResult = result
        startSemaphore = nil
        lock.unlock()

        semaphore.signal()
    }

    private func finishCallback(_ result: Result<URLComponents, Error>) {
        lock.lock()
        guard !didCompleteCallback else {
            lock.unlock()
            return
        }
        didCompleteCallback = true
        let continuation = callbackContinuation
        callbackContinuation = nil
        if continuation == nil {
            callbackResult = result
        }
        let timeout = timeoutWorkItem
        timeoutWorkItem = nil
        lock.unlock()

        timeout?.cancel()
        continuation?.resume(with: result)
    }

    private func receiveCallback(from connection: NWConnection) {
        lock.lock()
        let shouldAccept = !didCompleteCallback && !isStopped
        if shouldAccept {
            activeConnections[ObjectIdentifier(connection)] = connection
        }
        lock.unlock()
        guard shouldAccept else {
            connection.cancel()
            return
        }

        logger.debug("Accepted a OAuth loopback connection")
        connection.stateUpdateHandler = { [weak self, weak connection] state in
            guard let self, let connection else { return }
            switch state {
            case .failed(let error):
                self.logger.debug("Ignoring a failed OAuth probe connection: \(error.localizedDescription, privacy: .public)")
                self.removeConnection(connection)
                connection.cancel()
            case .cancelled:
                self.removeConnection(connection)
            default:
                break
            }
        }
        connection.start(queue: queue)
        receiveHTTPRequest(from: connection, accumulated: Data())
    }

    private func receiveHTTPRequest(from connection: NWConnection, accumulated: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 4_096) { [weak self] data, _, isComplete, error in
            guard let self else {
                connection.cancel()
                return
            }
            if let error {
                self.logger.debug("Ignoring a OAuth probe read failure: \(error.localizedDescription, privacy: .public)")
                self.removeConnection(connection)
                connection.cancel()
                return
            }

            var request = accumulated
            if let data {
                request.append(data)
            }
            if request.count > Self.maximumRequestBytes {
                self.logger.debug("Rejected an oversized OAuth loopback request")
                self.sendBrowserResponse(on: connection, success: false) { _ in
                    // An invalid connection must not consume the one valid
                    // OAuth callback that Safari may send immediately after it.
                }
                return
            }

            let headerTerminator = Data("\r\n\r\n".utf8)
            guard request.range(of: headerTerminator) != nil else {
                if isComplete {
                    self.logger.debug("Ignored a OAuth probe without a complete HTTP request")
                    self.removeConnection(connection)
                    connection.cancel()
                } else {
                    self.receiveHTTPRequest(from: connection, accumulated: request)
                }
                return
            }

            self.logger.debug("Received a complete OAuth loopback HTTP header")
            do {
                let components = try self.parseCallbackRequest(request)
                self.sendBrowserResponse(on: connection, success: true) { result in
                    switch result {
                    case .success:
                        self.finishCallback(.success(components))
                    case .failure(let error):
                        self.finishCallback(.failure(error))
                    }
                }
            } catch {
                self.logger.debug("Rejected a non-matching OAuth loopback request")
                self.sendBrowserResponse(on: connection, success: false) { _ in
                    // Keep listening. Safari can create speculative or retry
                    // connections before sending the actual callback.
                }
            }
        }
    }

    private func parseCallbackRequest(_ data: Data) throws -> URLComponents {
        let request = String(decoding: data, as: UTF8.self)
        let requestLine = request.split(separator: "\r\n", maxSplits: 1).first ?? ""
        let parts = requestLine.split(separator: " ", maxSplits: 2, omittingEmptySubsequences: true)
        let target = parts.count > 1 ? String(parts[1]) : ""
        guard let listeningPort else {
            throw OAuthCallbackError.failed("The local \(providerName) sign-in callback is no longer listening.")
        }
        let callbackURL = URL(string: "http://127.0.0.1:\(listeningPort)\(target)")
        let components = callbackURL.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false) }

        guard parts.first == "GET", let components, components.path == callbackPath else {
            throw OAuthCallbackError.failed("\(providerName) sign-in returned an unexpected local callback.")
        }
        let queryItems = components.queryItems ?? []
        let queryItemNames = queryItems.map(\.name)
        guard Set(queryItemNames).count == queryItemNames.count else {
            throw OAuthCallbackError.failed(
                "\(providerName) sign-in returned an ambiguous local callback."
            )
        }
        let callbackState = queryItems.first(where: { $0.name == "state" })?.value
        if let expectedState, callbackState != expectedState {
            throw OAuthCallbackError.failed("\(providerName) sign-in returned a callback for a different sign-in attempt.")
        }
        let hasAuthorizationResult = queryItems.contains { item in
            (item.name == "code" || item.name == "error") && !(item.value ?? "").isEmpty
        }
        guard hasAuthorizationResult else {
            throw OAuthCallbackError.failed("\(providerName) sign-in returned an incomplete local callback.")
        }
        return components
    }

    private func sendBrowserResponse(
        on connection: NWConnection,
        success: Bool,
        completion: @escaping @Sendable (Result<Void, Error>) -> Void
    ) {
        let body = success
            ? "<!doctype html><html><head><meta charset=\"utf-8\"><title>\(providerName) sign-in complete</title></head><body><p>\(providerName) sign-in response received. You can return to Timestamps &amp; Summaries for YT.</p></body></html>"
            : "<!doctype html><html><head><meta charset=\"utf-8\"><title>Invalid \(providerName) callback</title></head><body><p>This was not a valid \(providerName) sign-in callback. You can close this page.</p></body></html>"
        let status = success ? "200 OK" : "400 Bad Request"
        let response = "HTTP/1.1 \(status)\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: \(body.lengthOfBytes(using: .utf8))\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n\(body)"
        let data = Data(response.utf8)
        connection.send(
            content: data,
            contentContext: .finalMessage,
            isComplete: true,
            completion: .contentProcessed { [weak self] error in
                guard let self else {
                    connection.cancel()
                    return
                }
                self.removeConnection(connection)
                if let error {
                    self.logger.error("Could not flush the OAuth browser response: \(error.localizedDescription, privacy: .public)")
                    connection.cancel()
                    completion(.failure(OAuthCallbackError.failed("The local \(self.providerName) sign-in callback could not respond to Safari: \(error.localizedDescription)")))
                    return
                }

                self.logger.debug("Flushed the OAuth browser response")
                // Keep the accepted connection alive briefly after the TCP
                // write-close so Safari can consume the complete response,
                // even if OAuth token exchange and listener teardown are fast.
                self.queue.asyncAfter(deadline: .now() + 1) {
                    connection.stateUpdateHandler = nil
                    connection.cancel()
                }
                completion(.success(()))
            }
        )
    }

    private func removeConnection(_ connection: NWConnection) {
        lock.lock()
        activeConnections.removeValue(forKey: ObjectIdentifier(connection))
        lock.unlock()
    }

}
