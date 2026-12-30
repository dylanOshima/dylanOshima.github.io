import hashlib
import json
import tempfile
import unittest
from pathlib import Path

import mlx_writer as writer


class Fake:
    versions = {"fake": True}

    def generate(self, requests):
        assert len(requests) == 3
        assert "sample" not in requests[0]
        assert "sample" in requests[1] and "Guidance:" not in requests[1]
        assert "Guidance:" in requests[2] and "Last attempt failed: length" in requests[2]
        return [([i], "It's late.\nThe bell rang.") for i in range(3)]


class TestWriter(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for d in ["jobs", "results"]:
            (self.root / d).mkdir()
        (self.root / "capture.json").write_text(json.dumps(dict(
            manifest=dict(model=writer.LABEL, settings=writer.SETTINGS, synthetic=False))))
        (self.root / "quality.json").write_text(json.dumps(dict(pending=[
            "x.reader.1", "x.selector.1", "review y.brief.1",
            "x.brief.1", "x.examples.1", "x.profile.2"])))
        brief = dict.fromkeys(writer.FIELDS, "example")
        brief.update(minWords=100, maxWords=120, paragraphCount=2, facts=["Clock strikes"])
        self.data = dict(brief=brief, failures=[])
        self.job("brief.1")
        self.data.update(examples=["sample", "another"])
        self.job("examples.1")
        self.data.update(rules=["Vary length"], failures=["length"])
        self.job("profile.2")

    def job(self, arm):
        (self.root / "jobs" / ("x." + arm + ".json")).write_text(json.dumps(
            dict(instructions=writer.WRITER, input=self.data)))

    def test_evidence_without_approval(self):
        self.assertEqual(writer.run(self.root, Fake), 3)
        self.assertEqual(writer.run(self.root, Fake), 0)
        for path in (self.root / "results").glob("*.json"):
            evidence = json.loads((self.root / "evidence" / path.name).read_text())
            self.assertEqual(evidence["resultDigest"], hashlib.sha256(path.read_bytes()).hexdigest())
            self.assertEqual(json.loads(path.read_text())["output"], "It’s late.\n\nThe bell rang.")
            self.assertNotIn(path.stem, evidence["request"])
        self.assertFalse((self.root / "trusted.json").exists())
        self.assertFalse((self.root / "reviews").exists())

    def test_reject_unexpected_input(self):
        self.data.update(target="hidden")
        self.job("profile.2")
        with self.assertRaises(ValueError):
            writer.run(self.root, Fake)
        self.assertFalse(list((self.root / "results").iterdir()))


if __name__ == "__main__":
    unittest.main()
