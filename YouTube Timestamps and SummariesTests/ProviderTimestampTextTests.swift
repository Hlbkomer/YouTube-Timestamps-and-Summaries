import Foundation
import Testing
@testable import Timestamps___Summaries_for_YT

struct ProviderTimestampTextTests {
    @Test func modelTimesStayUnchangedIncludingTimesBetweenTranscriptCues() throws {
        let output = "00:00 Intro\n02:31 Topic\n04:59 Ending"
        #expect(try ProviderTimestampText.parsed(output, durationSeconds: 300) == output)
        #expect(try ProviderTimestampText.parsed("00:01 First topic", durationSeconds: 300) == "00:01 First topic")
    }

    @Test func parsingAcceptsHarmlessFormattingAndIgnoresSurroundingProse() throws {
        let output = """
        Here are the chapters:
        ```text
        - **[0:00]** Introduction
        2. **02:31** — Main topic
        • `01:01:06` Later topic
        01:02:00
        Final topic
        ```
        Chapters created for this video.
        """
        #expect(try ProviderTimestampText.parsed(output, durationSeconds: 4000) == "00:00 Introduction\n02:31 Main topic\n1:01:06 Later topic\n1:02:00 Final topic")
    }

    @Test func invalidChaptersAreReportedWithTheReturnedLineInsteadOfSilentlyDropped() throws {
        for line in ["02:99 Invalid seconds", "1:61:05 Invalid minutes", "1:02:99", "-00:01 Negative", "03:01 Past the end", "00:ab Invalid clock", "99999999999999999999999:00 Overflow", "9223372036854775807:00 Overflow"] {
            do {
                _ = try ProviderTimestampText.parsed("00:00 Valid chapter\n" + line, durationSeconds: 180)
                Issue.record("Invalid chapter must fail the whole result: \(line)")
            } catch let error as ProviderTimestampError {
                #expect(error.localizedDescription.contains(line))
                #expect(error.localizedDescription.contains("No chapters were saved."))
            }
        }
        #expect(try ProviderTimestampText.parsed("03:00 At the end", durationSeconds: 180) == "03:00 At the end")
        #expect(throws: ProviderTimestampError.self) {
            try ProviderTimestampText.parsed("03:00 Too late", durationSeconds: 179.9)
        }
    }

    @Test func missingTitlesAndUnparseableResponsesRemainVisible() {
        for text in ["02:30", "00:00 Intro\n02:30\n03:00 Ending", "The model returned no chapters."] {
            do {
                _ = try ProviderTimestampText.parsed(text, durationSeconds: 300)
                Issue.record("Incomplete response must be reported")
            } catch {
                #expect(error.localizedDescription.contains("Returned line:"))
                #expect(error.localizedDescription.contains(text == "The model returned no chapters." ? text : "02:30"))
            }
        }
    }

    @Test func parserPreservesModelOrderDuplicatesAndLongTitles() throws {
        let output = "02:31 Topic\n00:00 Intro\n02:31 Another title\n00:01 " + String(repeating: "a", count: 160)
        #expect(try ProviderTimestampText.parsed(output, durationSeconds: 300) == output)
        #expect(try ProviderTimestampText.parsed("100:00 Long video", durationSeconds: 7000) == "1:40:00 Long video")
        #expect(try ProviderTimestampText.parsed("00:00 2026. A year in review", durationSeconds: 300) == "00:00 2026. A year in review")
    }

    @Test func unavailableDurationStillAllowsValidChapters() throws {
        for duration in [0, -1, Double.infinity, Double.nan] {
            let output = "00:00 Intro\n10:01 Closing"
            #expect(try ProviderTimestampText.parsed(output, durationSeconds: duration) == output)
            #expect(throws: ProviderTimestampError.self) { try ProviderTimestampText.parsed("02:99 Invalid seconds", durationSeconds: duration) }
            #expect(throws: ProviderTimestampError.self) { try ProviderTimestampText.parsed("02:30", durationSeconds: duration) }
        }
    }
}
