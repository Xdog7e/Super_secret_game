# -*- coding: utf-8 -*-
"""Agent league runner for the MDP Game Challenge (teacher's tool).

Usage:
  python runner.py <games_dir> <agents_dir>

<games_dir>  : one game per group,  named  <group>.json
<agents_dir> : one agent per group, named  <group>.py  (must define class Agent)

Every agent plays every game EXCEPT its own group's (same file name stem).
Per game: EPISODES learning episodes (max MAX_STEPS steps each); the agent sees
only state names, available actions, rewards and next states - never the
probabilities. After learning, the agent's final policy (best_action for every
state) is evaluated EXACTLY (policy evaluation, not sampling).

Scores are NORMALIZED per game so every game counts equally whatever its
reward scale: score = max(0, policy value / optimal value), i.e. 0%..100% of
that game's optimal. Leaderboard: sum of normalized scores. Rank points: with
N groups, 1st place gets N points, 2nd gets N-1, ... last gets 1 (ties share).

NOTE: this executes student code - skim each agent file before running.
"""
import importlib.util
import os
import random
import sys
import zlib

import engine

EPISODES = 100     # learning episodes per (agent, game) pair
MAX_STEPS = 200    # step cap per episode
BASE_SEED = 42     # change for a different (but still reproducible) tournament
FAIL_SCORE = -100.0  # per-game score when the final policy never terminates


def load_agent_class(path):
    name = "agent_" + os.path.splitext(os.path.basename(path))[0]
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.Agent


def sample_outcome(rng, outcomes):
    r = rng.random()
    acc = 0.0
    for o in outcomes:
        acc += o["prob"]
        if r <= acc:
            return o
    return outcomes[-1]


def run_match(game, agent_cls, seed):
    """One agent learns one game; return (exact expected utility, policy)."""
    rng = random.Random(seed)
    random.seed(seed)  # agents using the global random module stay reproducible
    agent = agent_cls()
    terms = engine.terminals_of(game)

    for _ in range(EPISODES):
        s = game["start"]
        for _ in range(MAX_STEPS):
            if s in terms:
                break
            actions = sorted(game["actions"][s])
            try:
                a = agent.act(s, list(actions))
            except Exception:
                a = None
            if a not in game["actions"][s]:
                a = rng.choice(actions)
            o = sample_outcome(rng, game["actions"][s][a])
            done = o["to"] in terms
            next_actions = [] if done else sorted(game["actions"][o["to"]])
            try:
                agent.observe(s, a, o["reward"], o["to"], next_actions, done)
            except Exception:
                pass
            s = o["to"]

    policy = {}
    for s in game["actions"]:
        actions = sorted(game["actions"][s])
        try:
            a = agent.best_action(s, list(actions))
        except Exception:
            a = None
        policy[s] = a if a in game["actions"][s] else actions[0]

    V, converged = engine.policy_value(game, policy)
    return (V[game["start"]] if converged else FAIL_SCORE), policy


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    games_dir, agents_dir = sys.argv[1], sys.argv[2]

    games = {}
    for f in sorted(os.listdir(games_dir)):
        if f.lower().endswith(".json"):
            games[os.path.splitext(f)[0]] = engine.load_json(os.path.join(games_dir, f))
    agent_files = {}
    for f in sorted(os.listdir(agents_dir)):
        if f.lower().endswith(".py"):
            agent_files[os.path.splitext(f)[0]] = os.path.join(agents_dir, f)
    if not games or not agent_files:
        print("No games or no agents found.")
        sys.exit(1)

    optima = {}
    for g_name, game in games.items():
        V, _, conv = engine.value_iteration(game)
        optima[g_name] = V[game["start"]] if conv else float("nan")

    print("Agent league: %d agents x %d games, %d learning episodes each\n"
          % (len(agent_files), len(games), EPISODES))

    totals = {}
    for a_name, a_path in agent_files.items():
        try:
            agent_cls = load_agent_class(a_path)
        except Exception as e:
            print("[%s] FAILED TO LOAD (%s)" % (a_name, e))
            totals[a_name] = float("-inf")
            continue
        total = 0.0
        for g_name, game in games.items():
            if g_name == a_name:
                continue
            seed = BASE_SEED + zlib.crc32((a_name + "/" + g_name).encode("utf-8"))
            score, _ = run_match(game, agent_cls, seed)
            norm = max(0.0, score / optima[g_name]) if optima[g_name] > 0 else 0.0
            total += norm
            print("  %-15s on %-15s : %8.3f of optimal %.3f  =  %5.1f%%"
                  % (a_name, g_name, score, optima[g_name], norm * 100))
        totals[a_name] = total
        print("  %-15s TOTAL normalized : %8.3f\n" % (a_name, total))

    n = len(totals)
    board = sorted(totals.items(), key=lambda kv: -kv[1])
    print("=== LEADERBOARD ===")
    prev_total, prev_pts = None, None
    for i, (name, total) in enumerate(board):
        pts = n - i
        if total == prev_total:
            pts = prev_pts
        prev_total, prev_pts = total, pts
        print("%2d. %-20s total %10.3f  ->  %d rank point(s)" % (i + 1, name, total, pts))


if __name__ == "__main__":
    main()
