import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from unittest.mock import patch
from subprocess import CompletedProcess

import astra_writer as writer


def fake(args, **opts):
    assert not list(Path(opts["cwd"]).iterdir())
    assert "OPENAI_API_KEY" not in opts["env"]
    if args == ["codex", "login", "status"]:
        return CompletedProcess(args, 0, "", "Logged in using ChatGPT\n")
    assert args == writer.COMMAND
    events = [{"type": "thread.started"}, {"type": "turn.started"},
              {"type": "item.completed", "item": {"type": "agent_message",
               "text": "It’s late.\n\nThe bell rang."}}, {"type": "turn.completed"}]
    return CompletedProcess(args, 0, "\n".join(map(json.dumps, events)), "")


@patch("astra_writer.subprocess.run", side_effect=fake)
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

    def test_evidence_without_approval(self, calls):
        self.assertEqual(writer.run(self.root), 3)
        self.assertEqual(writer.run(self.root), 0)
        self.assertEqual(calls.call_count, 6)
        prompts = [call.kwargs["input"] for call in calls.call_args_list[1::2]]
        self.assertNotIn("sample", prompts[0].splitlines()[-1])
        self.assertIn("sample", prompts[1])
        self.assertNotIn("rules", prompts[1])
        self.assertIn("Vary length", prompts[2])
        self.assertIn("length", prompts[2])
        for path in (self.root / "results").glob("*.json"):
            evidence = json.loads((self.root / "evidence" / path.name).read_text())
            self.assertEqual(evidence["resultDigest"], hashlib.sha256(path.read_bytes()).hexdigest())
            self.assertEqual(json.loads(path.read_text())["output"], "It’s late.\n\nThe bell rang.")
            self.assertNotIn(path.stem, evidence["request"])
        self.assertFalse((self.root / "trusted.json").exists())
        self.assertFalse((self.root / "reviews").exists())

    def test_single_paragraph(self, calls):
        for path in (self.root / "jobs").glob("*.json"):
            job = json.loads(path.read_text())
            job["input"]["brief"]["paragraphCount"] = 1
            path.write_text(json.dumps(job))
        self.assertEqual(writer.run(self.root), 3)
        for call in calls.call_args_list[1::2]:
            request = call.kwargs["input"]
            self.assertIn("Write a single paragraph from", request)
            self.assertIn("One paragraph only, no heading.", request)
            self.assertNotIn("Two paragraphs", request)

    def test_invalid_count(self, calls):
        for count in [0, 3, True, "1", 1.0]:
            self.data["brief"]["paragraphCount"] = count
            self.job("profile.2")
            with self.assertRaises(ValueError):
                writer.run(self.root)
        calls.assert_not_called()

    def test_reject_unexpected_input(self, calls):
        self.data.update(target="hidden")
        self.job("profile.2")
        with self.assertRaises(ValueError):
            writer.run(self.root)
        self.assertFalse(list((self.root / "results").iterdir()))


    def test_final_copy_retry_only(self, calls):
        job = dict(instructions=writer.WRITER, input=self.data)
        self.assertNotIn("Copy check failed.", writer.prompt(job, "profile", 3))
        self.data["failures"].append("copy")
        first = writer.prompt(job, "profile", 1)
        self.assertEqual(first, writer.prompt(job, "profile", 2))
        self.assertTrue(writer.prompt(job, "profile", 3).startswith(first + "\nCopy check failed."))
        calls.assert_not_called()

    def test_wrong_login(self, calls):
        calls.side_effect = None
        calls.return_value = CompletedProcess([], 0, "Logged in using an API key", "")
        with self.assertRaises(RuntimeError):
            writer.run(self.root)
        self.assertEqual(calls.call_count, 1)

    def test_reject_nontext(self, calls):
        for replacement in ["command_execution", "mcp_tool_call", "reasoning"]:
            def unexpected(args, **opts):
                result = fake(args, **opts)
                result.stdout = result.stdout.replace("agent_message", replacement)
                return result
            calls.side_effect = unexpected
            with self.assertRaises(ValueError):
                writer.run(self.root)
            self.assertFalse(list((self.root / "results").iterdir()))


if __name__ == "__main__":
    unittest.main()
