import Foundation

/// One chapter prompt for every cloud provider.
nonisolated enum ProviderChapterPrompt {
    static let instructions = "You create accurate YouTube chapter timestamps from transcripts."

    static func prompt(transcript: String, languageCode: String = "", languageLabel: String = "") -> String {
        let label = languageLabel.trimmingCharacters(in: .whitespacesAndNewlines)
        let code = languageCode.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let language = label.isEmpty ? code : label
        let languageInstruction = language.isEmpty
            ? ""
            : "The detected caption language is \(language). Write the timestamp titles in \(language)."
        return """
        Create chronological YouTube chapter timestamps from this transcript.
        \(languageInstruction)

        Rules:
        - Use only the bracketed transcript timestamps as the source of truth.
        - Never invent, estimate, shift, or extrapolate times.
        - Output only timestamp-title lines.
        - Use MM:SS Title, or H:MM:SS Title after one hour.
        - Create useful chapter-level topic changes across the whole video.
        - Use concise natural chapter titles, not transcript quotes.
        - Prefer the earliest transcript timestamp where a topic begins.

        Transcript:
        \(transcript.trimmingCharacters(in: .whitespacesAndNewlines))
        """
    }
}
