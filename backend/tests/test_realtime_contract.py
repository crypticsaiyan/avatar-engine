import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

from avatar_manifest import REQUIRED_VISEMES, validate_avatar_manifest
from personas import get_by_id, load_all
from sessions import InMemorySessionRepository
from visemes import build_schedule, phonemes_to_visemes


class RealtimeContractTests(unittest.TestCase):
    def test_personas_load_with_system_prompt(self):
        personas = load_all()
        self.assertGreaterEqual(len(personas), 3)
        chen = get_by_id("dr_chen")
        self.assertEqual(chen["id"], "dr_chen")
        self.assertIn("systemPrompt", chen)

    def test_session_history_and_metrics_summary(self):
        repo = InMemorySessionRepository()
        session = repo.create(
            persona={"id": "dr_chen", "name": "Dr. Chen"},
            provider={"name": "demo"},
            voice={"voice": "af_heart"},
            options={"max_history_turns": 20},
        )
        turn = session.start_turn()
        turn.llm_first_token_ms = 80
        turn.tts_first_audio_ms = 240
        turn.first_mouth_movement_ms = 240
        session.add_message("user", "What is the endpoint?")
        session.add_message("assistant", "Which trial are you citing?")
        session.finish_turn(turn)

        summary = session.metrics_summary()
        self.assertEqual(summary["turnCount"], 1)
        self.assertEqual(summary["historyLength"], 2)
        self.assertEqual(summary["firstMouthMovement"]["p50Ms"], 240)

    def test_viseme_mapping_and_schedule(self):
        tokens = phonemes_to_visemes("p a tʃ oʊ")
        self.assertIn("PP", tokens)
        self.assertIn("CH", tokens)
        self.assertIn("O", tokens)

        # Minimal RIFF/WAVE header for 24kHz, 16-bit, mono, 2400 samples.
        data_size = 2400 * 2
        wav = (
            b"RIFF" + (36 + data_size).to_bytes(4, "little") + b"WAVE"
            b"fmt " + (16).to_bytes(4, "little") + (1).to_bytes(2, "little")
            + (1).to_bytes(2, "little") + (24000).to_bytes(4, "little")
            + (48000).to_bytes(4, "little") + (2).to_bytes(2, "little")
            + (16).to_bytes(2, "little") + b"data" + data_size.to_bytes(4, "little")
            + (b"\x00" * data_size)
        )
        schedule, duration_ms = build_schedule("p a tʃ oʊ", wav)
        self.assertAlmostEqual(duration_ms, 100, delta=0.1)
        self.assertGreater(len(schedule), 1)
        self.assertAlmostEqual(schedule[-1]["t_end"], 0.1, delta=0.001)

    def test_avatar_manifest_reports_required_morph_contract(self):
        manifest = validate_avatar_manifest(load_all())
        self.assertIn("assets", manifest)
        self.assertEqual(len(REQUIRED_VISEMES), 15)
        for asset in manifest["assets"]:
            if asset["status"] != "fallback":
                self.assertEqual(asset["requiredMorphTargets"], REQUIRED_VISEMES)


if __name__ == "__main__":
    unittest.main()
