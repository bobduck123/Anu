"""Stop the CLI process with an open WAL and prove that a new process recovers the world."""
import json
import os
import queue
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]


def boot(root, port):
    proc = subprocess.Popen(
        ["node", str(HERE / "server/cli.mjs"), "--worlds", str(root / "worlds"), "--static", str(root / "static"),
         "--db", str(root / "realm.sqlite"), "--port", str(port)],
        env={**os.environ, "REALM_EDITOR_INVITE": "restart-proof-local-invitation"},
        stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
    )
    output = queue.SimpleQueue()
    threading.Thread(target=lambda: output.put(proc.stdout.readline()), daemon=True).start()
    try:
        match = re.fullmatch(r"Presence realm on (http://127\.0\.0\.1:(\d+))\s*", output.get(timeout=10))
        if not match:
            raise RuntimeError("Realm startup failed")
        return proc, match[1], int(match[2])
    except BaseException:
        proc.kill()
        proc.communicate(timeout=5)
        raise


def request(origin, path, body=None, cookie=None):
    headers = {"Content-Type":"application/json"}
    if cookie:
        headers["Cookie"] = cookie
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(origin+path, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=5) as response:
        return json.load(response), response.headers.get("Set-Cookie", "").split(";")[0]


def stream_snapshot(origin, cookie):
    path = "/api/worlds/doltone-design/events"
    req = urllib.request.Request(origin + path, headers={"Cookie": cookie})
    with urllib.request.urlopen(req, timeout=5) as stream:
        assert stream.headers.get_content_type() == "text/event-stream"
        for line in stream:
            if line.strip() == b"event: world":
                payload = next(stream)
                assert payload.startswith(b"data: ")
                return json.loads(payload[6:])
    raise AssertionError("No authoritative state after rejoin")


def missed_updates():
    """Disconnect before a change, lose the event, kill the CLI, rejoin from SQLite."""
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        (root/"worlds").mkdir()
        (root/"static").mkdir()
        shutil.copy2(HERE/"worlds/doltone.json",root/"worlds")
        proc, origin, port = boot(root, 0)
        try:
            writer, cookie = request(origin,"/api/session",{"invite":"restart-proof-local-invitation"})
            _, observer = request(origin,"/api/session",{"invite":"restart-proof-local-invitation"})
            route = "/api/worlds/doltone-design"
            assert stream_snapshot(origin, observer)["revision"] == 1
            for i in range(20):
                command = {"expectedRevision":i+1, "requestId":f"offline-{i}",
                           "operations":[{"type":"environment","patch":{"intensity":0.5+i/20}}]}
                committed, _ = request(origin,route+"/commands",command,cookie)
                proc.kill()
                proc.communicate(timeout=5)
                proc, origin, _ = boot(root, port)
                recovered = stream_snapshot(origin, observer)
                assert recovered["revision"] == i+2
                assert recovered["world"] == committed["world"]
                replay, _ = request(origin,route+"/commands",command,cookie)
                assert replay["replay"] and replay["appliedRevision"] == i+2
                assert request(origin,route,cookie=cookie)[0]["actor"] == writer["actor"]
                assert request(origin,"/api/worlds/doltone",cookie=observer)[0]["revision"] == 1
                print(json.dumps(dict(crash=i+1, snapshot=i+2, replay=True, publicRevision=1)), flush=True)
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.communicate(timeout=5)


def main():
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        (root/"worlds").mkdir()
        (root/"static").mkdir()
        shutil.copy2(HERE/"worlds/doltone.json",root/"worlds")
        first, origin, port = boot(root, 0)
        try:
            user, cookie = request(origin,"/api/session",{"invite":"restart-proof-local-invitation"})
            initial, _ = request(origin, "/api/worlds/doltone-design", cookie=cookie)
            expected = initial["revision"]
            latency = []
            for i in range(20):
                command = {"expectedRevision":expected,"requestId":f"survives-process-{i}",
                           "operations":[{"type":"environment","patch":{"intensity":0.5+i/20}}]}
                start = time.perf_counter()
                snapshot, _ = request(origin,"/api/worlds/doltone-design/commands",command,cookie)
                latency.append((time.perf_counter()-start)*1000)
                expected += 1
                assert snapshot["revision"] == expected
            private_separation, _ = request(origin,"/api/worlds/doltone",cookie=cookie)
            assert private_separation["revision"] == 1
            approved, _ = request(origin,"/api/worlds/doltone-design/promote",{
                "requestId":"approve-before-restart","action":"approve","expectedRevision":expected,
                "expectedPublicRevision":1},cookie)
            first_pid = first.pid
        finally:
            first.kill()
            first.communicate(timeout=5)
        second, origin, _ = boot(root, port)
        try:
            saved, _ = request(origin, "/api/worlds/doltone-design",cookie=cookie)
            public, _ = request(origin, "/api/worlds/doltone",cookie=cookie)
            replay, _ = request(origin, "/api/worlds/doltone-design/commands",command,cookie)
            assert saved["revision"] == expected and saved["actor"] == user["actor"]
            assert saved["world"]["environment"] == snapshot["world"]["environment"]
            assert replay["replay"] and replay["appliedRevision"] == expected
            assert public["revision"] == approved["publicRevision"] == 2
            assert public["world"]["environment"] == saved["world"]["environment"]
            print(json.dumps({"world":"doltone","entities":len(saved["world"]["entities"]),
                              "processRestarted":first_pid != second.pid,"sceneRevision":expected,
                              "editRetriesProducedExtraRevisions":0,"restoredIntensity":saved["world"]["environment"]["intensity"],
                              "fixtureIdentityRetained":True,"separatePublicEditionRevision":public["revision"],"unloadedLoopbackCommandRoundTripMs":{
                                  "n":20,"p50":round(sorted(latency)[9],2),"p95":round(sorted(latency)[18],2)}}))
        finally:
            second.kill()
            second.communicate(timeout=5)


if __name__ == "__main__":
    main()
    if "--repeat" in sys.argv:
        missed_updates()
