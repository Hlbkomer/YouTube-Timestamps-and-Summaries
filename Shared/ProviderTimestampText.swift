import Foundation

nonisolated enum ProviderTimestampError: LocalizedError {
    case unavailableDuration
    case invalidChapter(line: String, reason: String)

    var errorDescription: String? {
        switch self {
        case .unavailableDuration:
            return "The video duration is unavailable. Try Chapters again after the video has loaded."
        case .invalidChapter(let line, let reason):
            return "The model returned an invalid chapter (\(reason)).\nReturned line:\n\(line)\nNo chapters were saved."
        }
    }
}

/// Parses model chapter output without changing its timestamp values or topic choices.
nonisolated enum ProviderTimestampText {
    static func requireDuration(_ durationSeconds: Double) throws {
        guard durationSeconds.isFinite, durationSeconds > 0 else {
            throw ProviderTimestampError.unavailableDuration
        }
    }

    static func parsed(_ text: String, durationSeconds: Double) throws -> String {
        try requireDuration(durationSeconds)
        let lines = try chapterLines(text)
        guard !lines.isEmpty else {
            throw ProviderTimestampError.invalidChapter(line: text, reason: "no timestamp/title lines")
        }
        return try lines.map { time, title, originalLine in
            guard let seconds = clockSeconds(time) else {
                throw ProviderTimestampError.invalidChapter(line: originalLine, reason: "invalid clock time")
            }
            guard Double(seconds) <= durationSeconds else {
                throw ProviderTimestampError.invalidChapter(line: originalLine,
                    reason: "past the video duration of \(String(format: "%.0f seconds", durationSeconds.rounded(.down)))")
            }
            guard !title.isEmpty else {
                throw ProviderTimestampError.invalidChapter(line: originalLine, reason: "missing title")
            }
            return "\(formatTimestamp(seconds)) \(title)"
        }.joined(separator: "\n")
    }

    private static func chapterLines(_ text: String) throws -> [(String, String, String)] {
        let pattern = try? NSRegularExpression(
            pattern: #"^\[?(\d+:\d{2}(?::\d{2})?)\]?(?:\s*[-–—:]\s*|\s+)(.+?)\s*$"#
        )
        var lines: [(String, String, String)] = []
        var pendingTime: (time: String, originalLine: String)?
        for line in text.split(whereSeparator: \.isNewline) {
            let originalLine = String(line)
            let value = originalLine
                .replacingOccurrences(of: "**", with: "")
                .replacingOccurrences(of: "__", with: "")
                .replacingOccurrences(of: "`", with: "")
                .replacingOccurrences(of: #"^(?:[-*+•]|\d+[.)])\s+"#, with: "", options: .regularExpression)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            guard !value.isEmpty else { continue }
            if value.range(of: #"^\[?\d+(?::\d+)+\]?$"#, options: .regularExpression) != nil {
                if let pendingTime {
                    throw ProviderTimestampError.invalidChapter(line: pendingTime.originalLine, reason: "missing title")
                }
                let time = value.trimmingCharacters(in: CharacterSet(charactersIn: "[]"))
                guard clockSeconds(time) != nil else {
                    throw ProviderTimestampError.invalidChapter(line: originalLine, reason: "invalid clock time")
                }
                pendingTime = (time, originalLine)
                continue
            }
            let range = NSRange(value.startIndex..<value.endIndex, in: value)
            if let match = pattern?.firstMatch(in: value, range: range),
               let timeRange = Range(match.range(at: 1), in: value),
               let titleRange = Range(match.range(at: 2), in: value) {
                if let pendingTime {
                    throw ProviderTimestampError.invalidChapter(line: pendingTime.originalLine, reason: "missing title")
                }
                lines.append((String(value[timeRange]), cleanedTitle(String(value[titleRange])), originalLine))
            } else if value.range(of: #"^\[?-?\d+:"#, options: .regularExpression) != nil {
                throw ProviderTimestampError.invalidChapter(line: originalLine, reason: "invalid clock format")
            } else if let pending = pendingTime {
                lines.append((pending.time, cleanedTitle(value), pending.originalLine + "\n" + originalLine))
                pendingTime = nil
            }
        }
        if let pendingTime {
            throw ProviderTimestampError.invalidChapter(line: pendingTime.originalLine, reason: "missing title")
        }
        return lines
    }

    private static func cleanedTitle(_ title: String) -> String {
        title.replacingOccurrences(of: #"^[\-*•–—]\s*"#, with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func formatTimestamp(_ seconds: Int) -> String {
        if seconds >= 3600 {
            return "\(seconds / 3600):\(String(format: "%02d", seconds / 60 % 60)):\(String(format: "%02d", seconds % 60))"
        }
        return "\(String(format: "%02d", seconds / 60)):\(String(format: "%02d", seconds % 60))"
    }

    private static func clockSeconds(_ time: String) -> Int? {
        let components = time.split(separator: ":", omittingEmptySubsequences: false)
        guard (2...3).contains(components.count),
              components.allSatisfy({ !$0.isEmpty && $0.utf8.allSatisfy { (48...57).contains($0) } }) else {
            return nil
        }
        let values = components.compactMap { Int($0) }
        guard values.count == components.count,
              values.dropFirst().allSatisfy({ $0 < 60 }) else { return nil }
        var total = 0
        for value in values {
            guard total <= (Int.max - value) / 60 else { return nil }
            total = total * 60 + value
        }
        return total
    }
}
