"""Unit tests for the clause-aware sentence splitter in `realtime._find_split`.

The splitter is the largest single first-turn latency win: TTS for the first
clause fires while the LLM is still streaming the rest of the sentence, so we
lock the behavior here behind regression tests.
"""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

from realtime import _find_split  # noqa: E402  (path setup must precede import)


class FindSplitTests(unittest.TestCase):
    def test_clause_split_at_first_comma(self) -> None:
        """First clause should fire as soon as a comma + whitespace lands."""
        buf = "Hello, I understand your concern, let me address that. "
        result = _find_split(buf)
        self.assertIsNotNone(result)
        idx, kind = result  # type: ignore[misc]
        self.assertEqual(kind, "clause")
        # Slice up to and including the comma so the chunk reads "Hello,".
        self.assertEqual(buf[:idx], "Hello,")

    def test_sentence_split_wins_when_period_first(self) -> None:
        """Period earlier in the buffer should beat a later comma."""
        buf = "Hello there. We can also discuss, in detail, the endpoint. "
        result = _find_split(buf)
        self.assertIsNotNone(result)
        idx, kind = result  # type: ignore[misc]
        self.assertEqual(kind, "sentence")
        self.assertEqual(buf[:idx], "Hello there.")

    def test_number_comma_is_not_a_split(self) -> None:
        """Comma inside a number must not fragment the TTS stream."""
        buf = "We enrolled 1,234 patients across 12,000 sites. "
        result = _find_split(buf)
        self.assertIsNotNone(result)
        idx, kind = result  # type: ignore[misc]
        # The first acceptable boundary is the period, not the digit-commas.
        self.assertEqual(kind, "sentence")
        self.assertEqual(buf[:idx], "We enrolled 1,234 patients across 12,000 sites.")

    def test_decimal_inside_number_is_not_a_sentence_split(self) -> None:
        """Periods between digits (3.5%) must not be treated as sentence ends.

        The sentence regex requires whitespace after the punctuation, so this
        is already safe — this test guards against a future regex regression."""
        buf = "Effect size was 3.5% absolute, p<0.001 versus placebo. "
        result = _find_split(buf)
        self.assertIsNotNone(result)
        idx, kind = result  # type: ignore[misc]
        # First acceptable split is the comma after "absolute".
        self.assertEqual(kind, "clause")
        self.assertEqual(buf[:idx], "Effect size was 3.5% absolute,")

    def test_semicolon_and_colon_are_clause_boundaries(self) -> None:
        for buf, expected in [
            ("First point; second point. ", "First point;"),
            ("Three things to note: dose, route, frequency. ", "Three things to note:"),
        ]:
            with self.subTest(buf=buf):
                result = _find_split(buf)
                self.assertIsNotNone(result)
                idx, kind = result  # type: ignore[misc]
                self.assertEqual(kind, "clause")
                self.assertEqual(buf[:idx], expected)

    def test_no_punctuation_returns_none(self) -> None:
        self.assertIsNone(_find_split("Streaming tokens with no boundary yet"))

    def test_question_mark_is_a_sentence_split(self) -> None:
        buf = "Which trial are you citing? "
        result = _find_split(buf)
        self.assertIsNotNone(result)
        idx, kind = result  # type: ignore[misc]
        self.assertEqual(kind, "sentence")
        self.assertEqual(buf[:idx], "Which trial are you citing?")

    def test_punctuation_with_close_quote(self) -> None:
        """Sentence regex must allow `?"` / `."` / `!'` close-quote forms."""
        buf = 'She said "yes." Then she left. '
        result = _find_split(buf)
        self.assertIsNotNone(result)
        idx, kind = result  # type: ignore[misc]
        self.assertEqual(kind, "sentence")
        self.assertEqual(buf[:idx], 'She said "yes."')


if __name__ == "__main__":
    unittest.main()
