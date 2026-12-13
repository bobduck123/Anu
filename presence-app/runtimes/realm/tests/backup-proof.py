"""Online backup, isolated restore, read and replay on a throwaway venue only."""
import json
from pathlib import Path
import runpy
import shutil
import sqlite3
from contextlib import closing
from tempfile import TemporaryDirectory

helpers = runpy.run_path(str(Path(__file__).with_name("server-restart-proof.py")))
boot, request = helpers["boot"], helpers["request"]
route = "/api/worlds/doltone-design"


def main():
    with TemporaryDirectory() as folder:
        source, restored = [Path(folder) / name for name in ("source", "restored")]
        for root in (source, restored):
            (root / "worlds").mkdir(parents=True)
            (root / "static").mkdir()
            shutil.copy2(helpers["HERE"] / "worlds/doltone.json", root / "worlds")
        proc, origin, port = boot(source, 0)
        try:
            _, cookie = request(origin, "/api/session", {"invite":"restart-proof-local-invitation"})
            command = {"expectedRevision":1, "requestId":"fixture-save", "operations":[
                {"type":"environment", "patch":{"preset":"dusk"}}]}
            saved, _ = request(origin, route + "/commands", command, cookie)
            with closing(sqlite3.connect(source / "realm.sqlite")) as src, closing(sqlite3.connect(restored / "realm.sqlite")) as dst:
                src.backup(dst)
                assert dst.execute("PRAGMA integrity_check").fetchone() == ("ok",)
            changed, _ = request(origin, route + "/commands", {"expectedRevision":2,
                "requestId":"fixture-undo", "operations":[{"type":"undo"}]}, cookie)
            assert changed["revision"] == 3
        finally:
            proc.kill()
            proc.communicate(timeout=5)
        # Restore on the same origin. The session cookie name includes the port.
        copy, origin, _ = boot(restored, port)
        try:
            snapshot, _ = request(origin, route, cookie=cookie)
            assert snapshot["world"] == saved["world"] and snapshot["revision"] == 2
            assert request(origin, route + "/commands", command, cookie)[0]["replay"]
            public, _ = request(origin, "/api/worlds/doltone", cookie=cookie)
            assert public["revision"] == 1 and public["world"]["environment"]["preset"] == "day"
            print(json.dumps(dict(integrity="ok", live=3, restored=2, public=1, exactReplay=True)))
        finally:
            copy.kill()
            copy.communicate(timeout=5)


if __name__ == "__main__":
    main()
