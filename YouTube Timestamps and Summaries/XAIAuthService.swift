//
//  XAIAuthService.swift
//  Timestamps & Summaries for YT
//

import AppKit
import CryptoKit
import Foundation
import Network
import os.log
import Security

/// The short-lived state needed to finish a Grok OAuth sign-in. It is kept in
/// memory only, so a pasted authorization code can never be reused after the
/// sign-in attempt is cancelled or the app is quit.
final class XAIOAuthLoginSession {
    let id: String
    let authorizationURL: URL
    let expiresAt: Date
    let loopbackAvailable: Bool

    fileprivate let state: String
    fileprivate let verifier: String
    fileprivate let challenge: String
    fileprivate let tokenEndpoint: URL
    fileprivate let redirectURL: String
    fileprivate let callbackServer: OAuthLoopbackCallbackServer?

    fileprivate init(
        id: String = UUID().uuidString,
        authorizationURL: URL,
        expiresAt: Date,
        state: String,
        verifier: String,
        challenge: String,
        tokenEndpoint: URL,
        redirectURL: String,
        callbackServer: OAuthLoopbackCallbackServer?
    ) {
        self.id = id
        self.authorizationURL = authorizationURL
        self.expiresAt = expiresAt
        self.loopbackAvailable = callbackServer != nil
        self.state = state
        self.verifier = verifier
        self.challenge = challenge
        self.tokenEndpoint = tokenEndpoint
        self.redirectURL = redirectURL
        self.callbackServer = callbackServer
    }

    var payload: [String: Any] {
        [
            "id": id,
            "expiresAt": Int(expiresAt.timeIntervalSince1970 * 1_000),
            "loopbackAvailable": loopbackAvailable,
        ]
    }

    func stop() {
        callbackServer?.stop()
    }
}

/// Owns the shared xAI OAuth session. The extension reads the same session but
/// cannot start the browser flow itself.
final class XAIAuthService {
    private static let languageModelsURL = URL(string: "https://api.x.ai/v1/language-models")!
    private static let redirectURL = "http://127.0.0.1:\(OAuthLoopbackCallbackServer.port)/callback"
    private static let scope = "openid profile email offline_access grok-cli:access api:access"
    private let tokenSession = XAITokenSession()

    func statusPayload(refresh: Bool = false) async -> [String: Any] {
        await tokenSession.statusPayload(refresh: refresh)
    }

    func modelOptions() async throws -> [[String: String]] {
        let accessToken = try await tokenSession.accessToken()
        let (data, response) = try await tokenSession.get(url: Self.languageModelsURL, bearerToken: accessToken)
        if response.statusCode == 401 {
            signOut()
            throw XAIAuthError.requestFailed("Grok sign-in expired. Sign in again from the companion app.")
        }
        guard response.statusCode == 200 else {
            throw XAIAuthError.requestFailed(XAITokenResponseParser.errorMessage(from: data) ?? "Grok model catalog could not be loaded.")
        }
        guard
            let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
            let models = json["models"] as? [[String: Any]]
        else {
            throw XAIAuthError.invalidResponse("Grok model catalog returned an invalid response.")
        }

        var seen = Set<String>()
        return models.compactMap { model -> [String: String]? in
            guard
                let id = model["id"] as? String,
                GenerationSettings.isUsableModelID(id, providerID: GenerationSettings.grokProviderID),
                hasModality("text", in: model["input_modalities"]),
                hasModality("text", in: model["output_modalities"]),
                !seen.contains(id)
            else {
                return nil
            }
            seen.insert(id)
            return [
                "id": id,
                "label": GenerationSettings.modelLabel(for: id, providerID: GenerationSettings.grokProviderID),
            ]
        }
    }

    func beginSignIn() async throws -> XAIOAuthLoginSession {
        let discovery = try await tokenSession.fetchDiscovery(requireAuthorizationEndpoint: true)
        let verifier = try randomURLSafeString(byteCount: 48)
        let state = try randomURLSafeString(byteCount: 24)
        let nonce = try randomURLSafeString(byteCount: 24)
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64URLEncodedString()
        let callbackServer: OAuthLoopbackCallbackServer?
        do {
            let server = try OAuthLoopbackCallbackServer(expectedState: state)
            try server.start()
            callbackServer = server
        } catch {
            // The pasted-callback path below remains safe because this session
            // still retains its unique state and PKCE verifier in memory.
            callbackServer = nil
        }

        guard
            let authorizationEndpoint = discovery.authorizationEndpoint,
            var components = URLComponents(url: authorizationEndpoint, resolvingAgainstBaseURL: false)
        else {
            throw XAIAuthError.invalidResponse("xAI sign-in configuration is invalid.")
        }
        var queryItems = components.queryItems ?? []
        queryItems += [
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "client_id", value: XAITokenSession.clientID),
            URLQueryItem(name: "redirect_uri", value: Self.redirectURL),
            URLQueryItem(name: "scope", value: Self.scope),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "nonce", value: nonce),
            URLQueryItem(name: "plan", value: "generic"),
            URLQueryItem(name: "referrer", value: "timestamps-summaries-for-yt"),
        ]
        components.queryItems = queryItems
        guard let authorizationURL = components.url else {
            throw XAIAuthError.invalidResponse("xAI sign-in configuration is invalid.")
        }

        return XAIOAuthLoginSession(
            authorizationURL: authorizationURL,
            expiresAt: Date().addingTimeInterval(15 * 60),
            state: state,
            verifier: verifier,
            challenge: challenge,
            tokenEndpoint: discovery.tokenEndpoint,
            redirectURL: Self.redirectURL,
            callbackServer: callbackServer
        )
    }

    func completeLoopbackSignIn(_ session: XAIOAuthLoginSession) async throws {
        guard Date() < session.expiresAt else {
            throw XAIAuthError.requestFailed("The Grok sign-in attempt expired. Start it again.")
        }
        guard let callbackServer = session.callbackServer else {
            throw XAIAuthError.requestFailed("Safari could not start the local callback. Paste the callback URL or code below.")
        }

        let callback = try await callbackServer.waitForCallback()
        var items: [String: String] = [:]
        for item in callback.queryItems ?? [] {
            guard items[item.name] == nil else {
                throw XAIAuthError.requestFailed(
                    "Grok sign-in returned an ambiguous local callback."
                )
            }
            items[item.name] = item.value ?? ""
        }
        try await completeSignIn(session, callbackItems: items, requiresState: true)
    }

    func completeManualSignIn(_ session: XAIOAuthLoginSession, pastedCallback: String) async throws {
        guard Date() < session.expiresAt else {
            throw XAIAuthError.requestFailed("The Grok sign-in attempt expired. Start it again.")
        }

        let parsed = try parsePastedCallback(pastedCallback)
        try await completeSignIn(session, callbackItems: parsed.items, requiresState: parsed.requiresState)
    }

    func signIn() async throws {
        let session = try await beginSignIn()
        defer { session.stop() }
        guard NSWorkspace.shared.open(session.authorizationURL) else {
            throw XAIAuthError.requestFailed("Could not open the Grok sign-in page.")
        }
        try await completeLoopbackSignIn(session)
    }

    private func completeSignIn(
        _ session: XAIOAuthLoginSession,
        callbackItems: [String: String],
        requiresState: Bool
    ) async throws {
        if let error = callbackItems["error"], !error.isEmpty {
            throw XAIAuthError.requestFailed(callbackItems["error_description"] ?? "Grok sign-in was not completed.")
        }
        if requiresState {
            guard callbackItems["state"] == session.state else {
                throw XAIAuthError.requestFailed("Grok sign-in could not verify the browser response. Start the sign-in again.")
            }
        } else if let state = callbackItems["state"], state != session.state {
            throw XAIAuthError.requestFailed("Grok sign-in could not verify the browser response. Start the sign-in again.")
        }
        guard let code = callbackItems["code"], !code.isEmpty else {
            throw XAIAuthError.requestFailed("Grok sign-in did not return an authorization code.")
        }

        try await exchangeAuthorizationCode(
            code,
            verifier: session.verifier,
            challenge: session.challenge,
            redirectURL: session.redirectURL,
            tokenEndpoint: session.tokenEndpoint
        )
    }

    private func parsePastedCallback(_ pastedCallback: String) throws -> (items: [String: String], requiresState: Bool) {
        let compact = pastedCallback
            .replacingOccurrences(of: "&amp;", with: "&")
            .components(separatedBy: .whitespacesAndNewlines)
            .joined()
            .trimmingCharacters(in: CharacterSet(charactersIn: "\"'"))
        guard !compact.isEmpty else {
            throw XAIAuthError.requestFailed("Paste the callback URL or authorization code from the Grok page.")
        }

        if let questionMark = compact.firstIndex(of: "?") {
            var query = String(compact[compact.index(after: questionMark)...])
            if let quote = query.firstIndex(where: { $0 == "\"" || $0 == "'" || $0 == "<" || $0 == ">" }) {
                query = String(query[..<quote])
            }
            let items = queryItems(from: query)
            guard !items.isEmpty else {
                throw XAIAuthError.requestFailed("The pasted Grok callback did not contain an authorization code.")
            }
            return (items, true)
        }

        let code = compact.hasPrefix("code=") ? String(compact.dropFirst(5)) : compact
        guard !code.isEmpty else {
            throw XAIAuthError.requestFailed("The pasted Grok authorization code is empty.")
        }
        return (["code": code], false)
    }

    private func queryItems(from query: String) -> [String: String] {
        var items: [String: String] = [:]
        for pair in query.split(separator: "&", omittingEmptySubsequences: true) {
            let parts = pair.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false)
            guard let rawName = parts.first else { continue }
            let name = String(rawName)
                .replacingOccurrences(of: "+", with: " ")
                .removingPercentEncoding ?? String(rawName)
            let rawValue = parts.count > 1 ? String(parts[1]) : ""
            let value = rawValue
                .replacingOccurrences(of: "+", with: " ")
                .removingPercentEncoding ?? rawValue
            items[name] = value
        }
        return items
    }

    func signOut() {
        tokenSession.signOut()
    }

    private func exchangeAuthorizationCode(
        _ code: String,
        verifier: String,
        challenge: String,
        redirectURL: String,
        tokenEndpoint: URL
    ) async throws {
        let body = tokenSession.formBody([
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": redirectURL,
            "client_id": XAITokenSession.clientID,
            "code_verifier": verifier,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        ])
        let (data, response) = try await tokenSession.post(
            url: tokenEndpoint,
            body: body,
            contentType: "application/x-www-form-urlencoded"
        )
        guard response.statusCode == 200 else {
            throw XAIAuthError.requestFailed(XAITokenResponseParser.errorMessage(from: data) ?? "Grok sign-in could not be completed.")
        }
        try tokenSession.saveTokens(from: data)
    }

    private func hasModality(_ modality: String, in value: Any?) -> Bool {
        guard let modalities = value as? [String] else {
            return false
        }
        return modalities.contains(modality)
    }

    private func randomURLSafeString(byteCount: Int) throws -> String {
        var bytes = [UInt8](repeating: 0, count: byteCount)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else {
            throw XAIAuthError.requestFailed("Could not securely start Grok sign-in.")
        }
        return Data(bytes).base64URLEncodedString()
    }

}

private extension Data {
    func base64URLEncodedString() -> String {
        base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
