"""Positive and negative registry/digest cases, including a normal CLI refusal to boot."""
import copy
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from marshmallow import ValidationError

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE / "scripts"))
import manifest


class ManifestTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lot = "doltone"
        cls.world = manifest.load(HERE / "worlds/doltone.json")
        cls.packet = manifest.load(HERE / "contracts/doltone.draft.json")
        cls.registry = manifest.load(HERE / "contracts/registry.json")
        cls.svg = manifest.floor_plan(cls.world).encode("utf-8")

    def resolve(self, packet, world=None):
        return manifest.resolve(packet, world or self.world, self.registry, self.lot, self.svg)

    def test_installed_seed_and_real_fallback(self):
        resolved = self.resolve(self.packet)
        self.assertEqual(resolved["world"], self.world)
        self.assertIn("<polygon", resolved["fallback"])

    def test_cross_lot_owner_script_revision_and_module_fail_even_with_valid_new_digest(self):
        changes = [
            lambda v: v["scene"].update(module_id="example.other"),
            lambda v: v["scene"].update(module_version="9.0.0"),
            lambda v: v["scene"]["parameters"].update(script="unknown"),
            lambda v: v["scene"]["parameters"].update(lot_id="signal-room"),
            lambda v: v["scene"]["parameters"].update(realm_id="different-realm"),
            lambda v: v["scene"]["parameters"].update(seed_revision=2),
            lambda v: v["scene"]["parameters"].update(seed_schema=True),
            lambda v: v["experience"].update(owner_tenant_id=2),
            lambda v: v["experience"].update(room_id=52),
            lambda v: v["assets"][0].update(uri="https://other.example.test/plan.svg"),
        ]
        for change in changes:
            with self.subTest(change=change):
                packet = copy.deepcopy(self.packet)
                change(packet["candidate"])
                packet["candidate"]["publication"]["content_sha256"] = manifest.v1.canonical_manifest_digest(packet["candidate"])
                with self.assertRaises(ValidationError):
                    self.resolve(packet)

    def test_tampering_and_publication_fail(self):
        changed = copy.deepcopy(self.world)
        changed["entities"][0]["position"][0] += 0.1
        with self.assertRaises(ValidationError):
            self.resolve(self.packet, changed)
        changed = copy.deepcopy(self.packet)
        changed["status"] = "PUBLISHED"
        with self.assertRaises(ValidationError):
            self.resolve(changed)
        changed = copy.deepcopy(self.packet)
        changed["candidate"]["publication"]["content_sha256"] = "a" * 64
        with self.assertRaisesRegex(ValidationError, "digest"):
            self.resolve(changed)

    def test_normal_cli_refuses_modified_seed_before_creating_database(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            worlds = root / "worlds"
            worlds.mkdir()
            modified = copy.deepcopy(self.world)
            modified["environment"]["intensity"] += .1
            (worlds / "doltone.json").write_text(json.dumps(modified), encoding="utf-8")
            result = subprocess.run(["node", str(HERE / "server/cli.mjs"), "--port", "0", "--worlds", str(worlds),
                                     "--db", str(root / "local.sqlite"), "--static", str(worlds)],
                                    capture_output=True, text=True, timeout=8)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Realm manifest rejected", result.stderr)
            self.assertFalse((root / "local.sqlite").exists())


if __name__ == "__main__":
    unittest.main()
