/* API Client for the existing gui.py backend.
 * Preserves exact /api/meta, /api/game, /api/step, and /api/run_agent contracts.
 */
window.APIClient = {
  async _fetchJson(url, options = {}, timeoutMs = 45000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      let data;
      try {
        data = await res.json();
      } catch {
        throw new Error(`Invalid JSON response (HTTP ${res.status})`);
      }
      if (!res.ok || data.error) {
        throw new Error(data.error || `Request failed (HTTP ${res.status})`);
      }
      return data;
    } catch (err) {
      if (err.name === "AbortError") {
        throw new Error("Request timed out. Check if gui.py is still running.");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  },

  getMeta() {
    return this._fetchJson("/api/meta", {}, 10000);
  },

  getGame(name, reveal = false) {
    const q = `name=${encodeURIComponent(name)}&reveal=${reveal ? "1" : "0"}`;
    return this._fetchJson(`/api/game?${q}`, {}, 10000);
  },

  step(game, state, action) {
    return this._fetchJson(
      "/api/step",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ game, state, action }),
      },
      12000
    );
  },

  runAgent(game, agent, episodes = 100, seed = 42) {
    return this._fetchJson(
      "/api/run_agent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ game, agent, episodes, seed }),
      },
      60000
    );
  },
};
