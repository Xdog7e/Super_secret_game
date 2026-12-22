# -*- coding: utf-8 -*-
"""Model-Based RL Agent with Value Iteration for the MDP Game Challenge.

Standard library only. No file I/O, network, or OS access.
"""
import math


class Agent:
    def __init__(self):
        # Empirical transition model
        self.sa_count = {}       # (state, action) -> int
        self.trans_count = {}    # (state, action) -> {next_state: int}
        self.reward_sum = {}     # (state, action) -> {next_state: float}

        # Discovered MDP structure
        self.state_actions = {}  # state -> sorted list of available actions
        self.terminals = set()   # states observed with done == True
        self.total_steps = 0

        # Cached value function for best_action
        self._dirty = True
        self._V = {}

    def _register_state(self, state, actions):
        if state not in self.state_actions and actions:
            self.state_actions[state] = sorted(actions)
            self._dirty = True

    def _mean_q(self, V, state, action, gamma):
        count = self.sa_count.get((state, action), 0)
        if count == 0:
            return None
        t_counts = self.trans_count[(state, action)]
        r_sums = self.reward_sum[(state, action)]
        total = 0.0
        for nxt, c in t_counts.items():
            prob = c / count
            mean_r = r_sums[nxt] / c
            nxt_v = 0.0 if nxt in self.terminals else V.get(nxt, 0.0)
            total += prob * (mean_r + gamma * nxt_v)
        return total

    def _solve_value_iteration(self, gamma=1.0, max_iters=5000, tol=1e-9):
        V = {s: 0.0 for s in self.state_actions}
        if not V:
            return V, True

        converged = False
        diverged = False
        for _ in range(max_iters):
            delta = 0.0
            for s, acts in self.state_actions.items():
                best = None
                for a in acts:
                    q = self._mean_q(V, s, a, gamma)
                    if q is not None and (best is None or q > best):
                        best = q
                if best is None:
                    best = 0.0
                if abs(best) > 1e6:
                    diverged = True
                    break
                delta = max(delta, abs(best - V[s]))
                V[s] = best
            if diverged:
                break
            if delta < tol:
                converged = True
                break
        return V, (converged and not diverged)

    def _ensure_values(self):
        if not self._dirty:
            return
        V, ok = self._solve_value_iteration(gamma=1.0, max_iters=5000, tol=1e-9)
        if not ok:
            # Fallback discount prevents divergence if an empirical cycle exists
            V, _ = self._solve_value_iteration(gamma=0.99, max_iters=5000, tol=1e-9)
        self._V = V
        self._dirty = False

    def _exploration_values(self, gamma=0.9, max_iters=60, tol=1e-4):
        """Value iteration on pure count-based curiosity bonus to reach deep states
        and sample rare transitions without getting trapped in self-loops."""
        V = {s: 0.0 for s in self.state_actions}
        for _ in range(max_iters):
            delta = 0.0
            for s, acts in self.state_actions.items():
                best = 0.0
                for a in acts:
                    count = self.sa_count.get((s, a), 0)
                    bonus = 1.0 / math.sqrt(count + 1.0)
                    if count == 0:
                        q = bonus
                    else:
                        t_counts = self.trans_count[(s, a)]
                        exp_next = 0.0
                        for nxt, c in t_counts.items():
                            if nxt not in self.terminals:
                                exp_next += (c / count) * V.get(nxt, 0.0)
                        q = bonus + gamma * exp_next
                    if q > best:
                        best = q
                delta = max(delta, abs(best - V[s]))
                V[s] = best
            if delta < tol:
                break
        return V

    def act(self, state, actions):
        self._register_state(state, actions)
        if not actions:
            return None

        # 1. Always prioritize unvisited actions in the current state
        for a in actions:
            if self.sa_count.get((state, a), 0) == 0:
                return a

        # 2. Count-based multi-step optimistic exploration (curiosity VI)
        V_exp = self._exploration_values(gamma=0.9)
        best_a = actions[0]
        best_score = float("-inf")
        for a in actions:
            count = self.sa_count.get((state, a), 0)
            bonus = 1.0 / math.sqrt(count + 1.0)
            t_counts = self.trans_count[(state, a)]
            exp_next = 0.0
            for nxt, c in t_counts.items():
                if nxt not in self.terminals:
                    exp_next += (c / count) * V_exp.get(nxt, 0.0)
            score = bonus + 0.9 * exp_next
            if score > best_score:
                best_score = score
                best_a = a
        return best_a

    def observe(self, state, action, reward, next_state, next_actions, done):
        self.total_steps += 1
        if state not in self.state_actions:
            self.state_actions[state] = [action]
        elif action not in self.state_actions[state]:
            self.state_actions[state].append(action)
            self.state_actions[state].sort()

        key = (state, action)
        self.sa_count[key] = self.sa_count.get(key, 0) + 1
        if key not in self.trans_count:
            self.trans_count[key] = {}
            self.reward_sum[key] = {}
        self.trans_count[key][next_state] = self.trans_count[key].get(next_state, 0) + 1
        self.reward_sum[key][next_state] = self.reward_sum[key].get(next_state, 0.0) + float(reward)

        if done:
            self.terminals.add(next_state)
        elif next_actions:
            self._register_state(next_state, next_actions)

        self._dirty = True

    def best_action(self, state, actions):
        if not actions:
            return None
        self._register_state(state, actions)
        self._ensure_values()

        best_a = None
        best_q = float("-inf")
        for a in actions:
            q = self._mean_q(self._V, state, a, gamma=1.0)
            if q is not None and q > best_q:
                best_q = q
                best_a = a

        # Conservative fallback if all actions in this state were never visited
        if best_a is None:
            return actions[0]
        return best_a
