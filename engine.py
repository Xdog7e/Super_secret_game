# -*- coding: utf-8 -*-
"""MDP Game Challenge engine (stdlib only, Python 3.8+).

Usage:
  python engine.py play  game.json               interactive play (probabilities hidden)
  python engine.py check game.json               validate a game against the assignment rules
  python engine.py solve game.json               value iteration -> optimal policy + expected utility
  python engine.py grade game.json policy.json   score a submitted policy (SOLVED at >= 90% of optimal)

game.json format:
  {
    "name": "Volcano Trek",
    "discount": 1.0,
    "start": "camp",
    "terminals": ["home", "volcano"],
    "actions": {
      "camp": {
        "hike": [{"to": "forest", "prob": 0.8, "reward": -1},
                 {"to": "camp",   "prob": 0.2, "reward": -2}],
        "tram": [{"to": "river",  "prob": 1.0, "reward": -4}]
      }
    }
  }

policy.json format:  {"camp": "hike", "forest": "cross", ...}  (one action per non-terminal state)
"""
import json
import random
import sys

SOLVE_THRESHOLD = 0.90   # a policy "solves" the game at >= 90% of the optimal expected utility
MIN_NONTERMINAL = 5      # assignment requirement: at least 5 non-terminal states
MIN_ACTIONS = 2          # at least 2 actions per non-terminal state
MIN_STOCHASTIC = 3       # at least 3 transitions with 0 < prob < 1
GREEDY_MARGIN = 0.01     # optimal must beat the one-step greedy policy by this much
MAX_ABS_REWARD = 100     # every reward must be within [-100, +100] (unified scale)
MAX_ITERS = 20000
TOL = 1e-9
MAX_EPISODE_STEPS = 200


def load_json(path):
    with open(path, encoding="utf-8-sig") as f:
        return json.load(f)


def terminals_of(game):
    return set(game.get("terminals", []))


def structure_errors(game):
    """Return a list of structural problems (empty list = well-formed MDP)."""
    errs = []
    actions = game.get("actions")
    if not isinstance(actions, dict) or not actions:
        return ["'actions' must be a non-empty object: {state: {action: [outcomes]}}"]
    terms = game.get("terminals", [])
    if not isinstance(terms, list) or not terms:
        errs.append("'terminals' must be a non-empty list of terminal states")
        terms = []
    nonterminal = set(actions.keys())
    terminal = set(terms)
    states = nonterminal | terminal
    both = nonterminal & terminal
    if both:
        errs.append("states cannot be terminal AND have actions: %s" % sorted(both))
    if game.get("start") not in nonterminal:
        errs.append("'start' must be one of the non-terminal states (a key of 'actions')")
    discount = game.get("discount", 1.0)
    if not isinstance(discount, (int, float)) or not (0 < discount <= 1):
        errs.append("'discount' must be a number in (0, 1]")
    for s, acts in actions.items():
        if not isinstance(acts, dict) or not acts:
            errs.append("state %r: must map to a non-empty object of actions" % s)
            continue
        for a, outs in acts.items():
            if not isinstance(outs, list) or not outs:
                errs.append("state %r, action %r: must be a non-empty list of outcomes" % (s, a))
                continue
            total = 0.0
            ok = True
            for o in outs:
                if not (isinstance(o, dict) and "to" in o and "prob" in o and "reward" in o):
                    errs.append("state %r, action %r: each outcome needs 'to', 'prob', 'reward'" % (s, a))
                    ok = False
                    break
                if o["to"] not in states:
                    errs.append("state %r, action %r: unknown next state %r" % (s, a, o["to"]))
                if not isinstance(o["prob"], (int, float)) or not (0 < o["prob"] <= 1):
                    errs.append("state %r, action %r: 'prob' must be in (0, 1]" % (s, a))
                    ok = False
                if not isinstance(o["reward"], (int, float)):
                    errs.append("state %r, action %r: 'reward' must be a number" % (s, a))
                    ok = False
                total += o["prob"] if isinstance(o["prob"], (int, float)) else 0
            if ok and abs(total - 1.0) > 1e-6:
                errs.append("state %r, action %r: probabilities sum to %.6f (must be 1)" % (s, a, total))
    return errs


def q_value(game, V, s, a):
    gamma = game.get("discount", 1.0)
    terms = terminals_of(game)
    total = 0.0
    for o in game["actions"][s][a]:
        nxt = 0.0 if o["to"] in terms else V[o["to"]]
        total += o["prob"] * (o["reward"] + gamma * nxt)
    return total


def value_iteration(game):
    """Return (V, policy, converged)."""
    V = {s: 0.0 for s in game["actions"]}
    converged = False
    for _ in range(MAX_ITERS):
        delta = 0.0
        for s in game["actions"]:
            best = max(q_value(game, V, s, a) for a in game["actions"][s])
            delta = max(delta, abs(best - V[s]))
            V[s] = best
        if delta < TOL:
            converged = True
            break
    policy = {}
    for s in game["actions"]:
        policy[s] = max(game["actions"][s], key=lambda a: q_value(game, V, s, a))
    return V, policy, converged


def policy_value(game, policy):
    """Return (V, converged) for a fixed deterministic policy."""
    V = {s: 0.0 for s in game["actions"]}
    converged = False
    for _ in range(MAX_ITERS):
        delta = 0.0
        for s in game["actions"]:
            v = q_value(game, V, s, policy[s])
            delta = max(delta, abs(v - V[s]))
            V[s] = v
        if delta < TOL:
            converged = True
            break
    return V, converged


def greedy_policy(game):
    """The short-sighted policy: best immediate expected reward in every state."""
    pol = {}
    for s, acts in game["actions"].items():
        pol[s] = max(acts, key=lambda a: sum(o["prob"] * o["reward"] for o in acts[a]))
    return pol


def cmd_check(game):
    errs = structure_errors(game)
    if errs:
        print("STRUCTURE ERRORS:")
        for e in errs:
            print("  - " + e)
        sys.exit(1)

    checks = []
    n_nonterm = len(game["actions"])
    n_term = len(terminals_of(game))
    checks.append((n_nonterm >= MIN_NONTERMINAL,
                   "at least %d non-terminal states (found %d)" % (MIN_NONTERMINAL, n_nonterm)))
    checks.append((n_term >= 1, "at least 1 terminal state (found %d)" % n_term))
    min_acts = min(len(acts) for acts in game["actions"].values())
    checks.append((min_acts >= MIN_ACTIONS,
                   "at least %d actions in every non-terminal state (minimum found %d)" % (MIN_ACTIONS, min_acts)))
    n_stoch = sum(1 for acts in game["actions"].values()
                  for outs in acts.values()
                  for o in outs if 0 < o["prob"] < 1)
    checks.append((n_stoch >= MIN_STOCHASTIC,
                   "at least %d truly random transitions with 0 < prob < 1 (found %d)" % (MIN_STOCHASTIC, n_stoch)))
    worst = max(abs(o["reward"]) for acts in game["actions"].values()
                for outs in acts.values() for o in outs)
    checks.append((worst <= MAX_ABS_REWARD,
                   "every reward within +/-%d (largest found %g)" % (MAX_ABS_REWARD, worst)))

    V, policy, converged = value_iteration(game)
    checks.append((converged, "the game must always end (value iteration converges)"))
    v_start = V[game["start"]]
    checks.append((converged and v_start > 0,
                   "optimal expected utility from start must be positive (found %.4f)" % v_start))
    gV, g_conv = policy_value(game, greedy_policy(game))
    greedy_ok = converged and g_conv and (v_start - gV[game["start"]] >= GREEDY_MARGIN)
    checks.append((greedy_ok,
                   "greedy (best immediate reward) must NOT be optimal "
                   "(optimal %.4f vs greedy %.4f)" % (v_start, gV[game["start"]] if g_conv else float("nan"))))

    all_ok = True
    for ok, label in checks:
        print("  [%s] %s" % ("PASS" if ok else "FAIL", label))
        all_ok = all_ok and ok
    print()
    if all_ok:
        print("ALL CHECKS PASSED")
    else:
        print("SOME CHECKS FAILED - fix the game and run check again")
        sys.exit(1)


def cmd_solve(game):
    errs = structure_errors(game)
    if errs:
        print("Fix structure errors first (run: python engine.py check game.json)")
        sys.exit(1)
    V, policy, converged = value_iteration(game)
    if not converged:
        print("Value iteration did NOT converge - the game may never end.")
        sys.exit(1)
    print("Optimal expected utility from start (%s): %.4f" % (game["start"], V[game["start"]]))
    print("Optimal policy (save this as your solution):")
    print(json.dumps(policy, indent=2, ensure_ascii=False))


def cmd_grade(game, policy):
    errs = structure_errors(game)
    if errs:
        print("The game itself has structure errors; cannot grade.")
        sys.exit(1)
    missing = [s for s in game["actions"] if s not in policy]
    if missing:
        print("NOT SOLVED: policy is missing states: %s" % sorted(missing))
        sys.exit(1)
    bad = [s for s in game["actions"] if policy[s] not in game["actions"][s]]
    if bad:
        print("NOT SOLVED: policy names unknown actions in states: %s" % sorted(bad))
        sys.exit(1)
    V_opt, _, conv1 = value_iteration(game)
    V_pol, conv2 = policy_value(game, policy)
    if not (conv1 and conv2):
        print("Evaluation did not converge; check the game.")
        sys.exit(1)
    opt = V_opt[game["start"]]
    got = V_pol[game["start"]]
    print("Optimal expected utility : %.4f" % opt)
    print("Policy expected utility  : %.4f" % got)
    print("Required (%.0f%% of optimal): %.4f" % (SOLVE_THRESHOLD * 100, SOLVE_THRESHOLD * opt))
    print()
    print("SOLVED" if got >= SOLVE_THRESHOLD * opt else "NOT SOLVED")


def cmd_play(game):
    errs = structure_errors(game)
    if errs:
        print("This game has structure errors; run check first.")
        sys.exit(1)
    terms = terminals_of(game)
    name = game.get("name", "MDP mystery game")
    print("=" * 50)
    print("  %s" % name)
    print("  (Probabilities are hidden. Explore and take notes!)")
    print("=" * 50)
    episode = 0
    while True:
        episode += 1
        s = game["start"]
        total = 0.0
        steps = 0
        print("\n--- Episode %d ---" % episode)
        while s not in terms and steps < MAX_EPISODE_STEPS:
            acts = sorted(game["actions"][s].keys())
            print("\nState: %s" % s)
            for i, a in enumerate(acts, 1):
                print("  %d) %s" % (i, a))
            choice = input("Choose action (number, q = quit): ").strip().lstrip("﻿").lower()
            if choice == "q":
                print("\nGoodbye! You played %d episode(s)." % episode)
                return
            try:
                a = acts[int(choice) - 1]
            except (ValueError, IndexError):
                print("  Invalid choice, try again.")
                continue
            outs = game["actions"][s][a]
            r = random.random()
            acc = 0.0
            picked = outs[-1]
            for o in outs:
                acc += o["prob"]
                if r <= acc:
                    picked = o
                    break
            print("  -> reward %+g, you are now in: %s" % (picked["reward"], picked["to"]))
            total += picked["reward"]
            s = picked["to"]
            steps += 1
        print("\nEpisode %d ended in state '%s'. Total reward: %g" % (episode, s, total))


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    cmd = sys.argv[1]
    game = load_json(sys.argv[2])
    if cmd == "play":
        cmd_play(game)
    elif cmd == "check":
        cmd_check(game)
    elif cmd == "solve":
        cmd_solve(game)
    elif cmd == "grade":
        if len(sys.argv) < 4:
            print("Usage: python engine.py grade game.json policy.json")
            sys.exit(1)
        cmd_grade(game, load_json(sys.argv[3]))
    else:
        print(__doc__)
        sys.exit(1)


if __name__ == "__main__":
    main()
