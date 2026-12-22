# -*- coding: utf-8 -*-
"""Graphical web UI server for the MDP Game Challenge (stdlib only).

Does NOT modify engine.py, runner.py, game.json, policy.json, or agent.py.
Other groups' agents continue to play game.json directly through runner.py.

Usage:
  python3 gui.py              # opens http://127.0.0.1:8765 in browser
  python3 gui.py --no-open    # starts server without opening browser
  python3 gui.py --port 9000  # custom port
"""
import argparse
import json
import os
import random
import sys
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

import engine
import runner

HTML_PATH = os.path.join(BASE_DIR, "gui.html")
ASSETS_DIR = os.path.join(BASE_DIR, "assets")

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".mp3": "audio/mpeg",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
}


def list_games():
    """Return valid MDP game JSON filenames in the project directory."""
    games = []
    for fname in sorted(os.listdir(BASE_DIR)):
        if not fname.lower().endswith(".json"):
            continue
        if "policy" in fname.lower():
            continue
        full = os.path.join(BASE_DIR, fname)
        try:
            data = engine.load_json(full)
        except Exception:
            continue
        if not engine.structure_errors(data):
            games.append({"file": fname, "name": data.get("name", fname)})
    return games


def list_agents():
    """Return python agent files that define class Agent (excluding engine/runner/gui)."""
    skip = {"engine.py", "runner.py", "gui.py"}
    agents = []
    for fname in sorted(os.listdir(BASE_DIR)):
        if not fname.lower().endswith(".py") or fname in skip:
            continue
        full = os.path.join(BASE_DIR, fname)
        try:
            with open(full, "r", encoding="utf-8", errors="ignore") as f:
                src = f.read()
        except Exception:
            continue
        if "class Agent" in src:
            agents.append(fname)
    return agents


def safe_game_path(fname):
    valid = {g["file"] for g in list_games()}
    if fname not in valid:
        return None
    return os.path.join(BASE_DIR, fname)


def safe_agent_path(fname):
    if fname not in set(list_agents()):
        return None
    return os.path.join(BASE_DIR, fname)


def public_game_view(game, reveal=False):
    terms = sorted(engine.terminals_of(game))
    actions = {}
    edges = []
    for s, acts in game["actions"].items():
        actions[s] = sorted(acts.keys())
        for a, outs in acts.items():
            for o in outs:
                edge = {"from": s, "action": a, "to": o["to"]}
                if reveal:
                    edge["prob"] = o["prob"]
                    edge["reward"] = o["reward"]
                edges.append(edge)
    payload = {
        "name": game.get("name", "MDP Game"),
        "start": game["start"],
        "terminals": terms,
        "states": sorted(game["actions"].keys()),
        "actions": actions,
        "edges": edges,
        "revealed": reveal,
    }
    if reveal:
        V, opt_pol, conv = engine.value_iteration(game)
        if conv:
            payload["optimal_value"] = V[game["start"]]
            payload["optimal_policy"] = opt_pol
            payload["state_values"] = V
    return payload


def run_agent_with_trace(game, agent_cls, seed, episodes=runner.EPISODES):
    rng = random.Random(seed)
    random.seed(seed)
    agent = agent_cls()
    terms = engine.terminals_of(game)

    ep_rewards = []
    for _ in range(episodes):
        s = game["start"]
        total = 0.0
        for _ in range(runner.MAX_STEPS):
            if s in terms:
                break
            actions = sorted(game["actions"][s])
            try:
                a = agent.act(s, list(actions))
            except Exception:
                a = None
            if a not in game["actions"][s]:
                a = rng.choice(actions)
            o = runner.sample_outcome(rng, game["actions"][s][a])
            done = o["to"] in terms
            next_actions = [] if done else sorted(game["actions"][o["to"]])
            try:
                agent.observe(s, a, o["reward"], o["to"], next_actions, done)
            except Exception:
                pass
            total += o["reward"]
            s = o["to"]
        ep_rewards.append(total)

    policy = {}
    for s in game["actions"]:
        actions = sorted(game["actions"][s])
        try:
            a = agent.best_action(s, list(actions))
        except Exception:
            a = None
        policy[s] = a if a in game["actions"][s] else actions[0]

    V_opt, _, opt_conv = engine.value_iteration(game)
    opt_val = V_opt[game["start"]] if opt_conv else None
    V_pol, pol_conv = engine.policy_value(game, policy)
    pol_val = V_pol[game["start"]] if pol_conv else runner.FAIL_SCORE
    pct = max(0.0, (pol_val / opt_val) * 100.0) if (opt_val and opt_val > 0) else 0.0

    # Roll out one live demo episode using the learned deterministic policy
    demo_trace = []
    s = game["start"]
    demo_total = 0.0
    for _ in range(40):
        if s in terms:
            break
        a = policy[s]
        o = runner.sample_outcome(rng, game["actions"][s][a])
        demo_total += o["reward"]
        demo_trace.append({
            "from": s,
            "action": a,
            "to": o["to"],
            "reward": o["reward"],
            "done": o["to"] in terms,
            "total": demo_total,
        })
        s = o["to"]

    return {
        "episodes": episodes,
        "seed": seed,
        "policy": policy,
        "policy_value": pol_val,
        "optimal_value": opt_val,
        "percent_of_optimal": pct,
        "converged": pol_conv,
        "demo_trace": demo_trace,
        "demo_total": demo_total,
        "demo_end": s,
        "last_10_avg": sum(ep_rewards[-10:]) / max(1, len(ep_rewards[-10:])),
    }


class GuiHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return  # keep console clean

    def _send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if path in ("/", "/index.html"):
            try:
                with open(HTML_PATH, "rb") as f:
                    html = f.read()
            except OSError:
                self._send_json({"error": "gui.html not found"}, status=404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return

        if path.startswith("/assets/"):
            rel = path[len("/assets/"):]
            safe_root = os.path.realpath(ASSETS_DIR)
            target = os.path.realpath(os.path.join(safe_root, rel))
            if not target.startswith(safe_root + os.sep) or not os.path.isfile(target):
                self._send_json({"error": "Asset not found"}, status=404)
                return
            ext = os.path.splitext(target)[1].lower()
            ctype = MIME_TYPES.get(ext, "application/octet-stream")
            try:
                with open(target, "rb") as f:
                    data = f.read()
            except OSError:
                self._send_json({"error": "Asset unreadable"}, status=404)
                return
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)
            return

        if path == "/api/meta":
            self._send_json({"games": list_games(), "agents": list_agents()})
            return

        if path == "/api/game":
            fname = qs.get("name", ["game.json"])[0]
            reveal = qs.get("reveal", ["0"])[0] == "1"
            gpath = safe_game_path(fname)
            if not gpath:
                self._send_json({"error": f"Unknown game: {fname}"}, status=404)
                return
            game = engine.load_json(gpath)
            self._send_json(public_game_view(game, reveal=reveal))
            return

        self._send_json({"error": "Not found"}, status=404)

    def do_POST(self):
        parsed = urlparse(self.path)
        try:
            body = self._read_json()
        except Exception:
            self._send_json({"error": "Invalid JSON body"}, status=400)
            return

        if parsed.path == "/api/step":
            fname = body.get("game", "game.json")
            state = body.get("state")
            action = body.get("action")
            gpath = safe_game_path(fname)
            if not gpath:
                self._send_json({"error": "Unknown game"}, status=404)
                return
            game = engine.load_json(gpath)
            if state not in game["actions"] or action not in game["actions"][state]:
                self._send_json({"error": "Invalid state or action"}, status=400)
                return
            rng = random.SystemRandom()
            o = runner.sample_outcome(rng, game["actions"][state][action])
            terms = engine.terminals_of(game)
            done = o["to"] in terms
            next_actions = [] if done else sorted(game["actions"][o["to"]])
            self._send_json({
                "from": state,
                "action": action,
                "to": o["to"],
                "reward": o["reward"],
                "done": done,
                "next_actions": next_actions,
            })
            return

        if parsed.path == "/api/run_agent":
            gname = body.get("game", "game.json")
            aname = body.get("agent", "agent.py")
            episodes = int(body.get("episodes", runner.EPISODES))
            episodes = max(1, min(500, episodes))
            seed = int(body.get("seed", runner.BASE_SEED))

            gpath = safe_game_path(gname)
            apath = safe_agent_path(aname)
            if not gpath:
                self._send_json({"error": f"Unknown game: {gname}"}, status=404)
                return
            if not apath:
                self._send_json({"error": f"Unknown agent: {aname}"}, status=404)
                return
            try:
                game = engine.load_json(gpath)
                agent_cls = runner.load_agent_class(apath)
                result = run_agent_with_trace(game, agent_cls, seed, episodes=episodes)
                result["agent"] = aname
                result["game"] = gname
                self._send_json(result)
            except Exception as exc:
                self._send_json({"error": str(exc)}, status=500)
            return

        self._send_json({"error": "Not found"}, status=404)


def main():
    parser = argparse.ArgumentParser(description="Play MDP Game Challenge in a graphical web UI")
    parser.add_argument("--port", type=int, default=8765, help="Port to bind (default: 8765)")
    parser.add_argument("--no-open", action="store_true", help="Do not auto-open browser")
    args = parser.parse_args()

    port = args.port
    server = None
    for candidate in (port, port + 1, port + 2, 0):
        try:
            server = HTTPServer(("127.0.0.1", candidate), GuiHandler)
            port = server.server_address[1]
            break
        except OSError:
            continue
    if server is None:
        print("Failed to bind a local port.", file=sys.stderr)
        sys.exit(1)

    url = f"http://127.0.0.1:{port}"
    print(f"Subway Anomaly / MDP Graphic UI running at {url}")
    print("Press Ctrl+C to stop. (game.json, policy.json, engine.py, runner.py are untouched)")
    if not args.no_open:
        try:
            webbrowser.open(url)
        except Exception:
            pass
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
