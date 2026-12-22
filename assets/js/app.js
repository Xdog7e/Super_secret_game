/* SUBWAY ANOMALY — Modular 2D Pixel Art Frontend
 * Modules: AnimationManager, MDPOverlay, AgentArena, UIManager, GameController
 * Strictly preserves all backend MDP logic: outcomes come exclusively from POST /api/step.
 */
(function () {
  const STATE_DESCRIPTIONS = {
    ticket_hall: "An abandoned subway ticket hall. Fluorescent lights hum above silent turnstiles.",
    corridor_8: "A long underground passage lined with weathered posters and echoing footsteps.",
    switch_room: "Heavy breaker banks crackle around you. Alpha and Beta levers control the rails.",
    platform_a: "A quiet local platform. A distant train rumbles through the dark tunnel.",
    platform_b: "An express platform glowing cyan. The air feels tense behind the screen doors.",
    maintenance: "Tools hang beside steaming pipes. A bolted hatch and emergency lever wait ahead.",
    signal_tower: "The central CRT grid blinks over the whole subway network. Final decision ahead.",
    exit_surface: "Sunlight floods the stairwell. You escaped the underground anomaly!",
    void_trap: "Red warning lights strobe over shattered rails. The tunnel swallows everything.",
  };

  const SUBWAY_GRAPH_POS = {
    ticket_hall: [75, 130],
    corridor_8: [215, 65],
    switch_room: [215, 195],
    platform_a: [365, 130],
    platform_b: [515, 65],
    maintenance: [515, 195],
    signal_tower: [665, 130],
    exit_surface: [805, 65],
    void_trap: [805, 195],
  };

  const el = (id) => document.getElementById(id);

  function pretty(name) {
    return String(name || "").replace(/_/g, " ").toUpperCase();
  }

  function fmtNum(v) {
    return Number.isInteger(v) ? String(v) : Number(v).toFixed(2);
  }

  function fmtSigned(v) {
    const s = fmtNum(v);
    return v > 0 ? "+" + s : s;
  }

  // --- Animation & Effects Manager (Canvas 320x180) ---
  class AnimationManager {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.ctx.imageSmoothingEnabled = false;

      this.rafId = null;
      this.lastTs = 0;
      this.elapsed = 0;

      // Player visual state
      this.playerX = 160;
      this.playerY = 128;
      this.playerFacing = 1;
      this.playerAnim = "idle";
      this.playerFrame = 0;
      this.animTimer = 0;

      // Scene transition fade
      this.fadeAlpha = 0;
      this.shakeTime = 0;
      this.shakeMag = 0;

      // Floating reward popups & particles
      this.popups = [];
      this.particles = [];
    }

    start(getRenderState) {
      this.stop();
      this.lastTs = performance.now();
      const loop = (ts) => {
        const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
        this.lastTs = ts;
        this.elapsed += dt;
        this.update(dt);
        this.render(getRenderState());
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }

    stop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    spawnReward(reward) {
      const positive = reward > 0;
      const color = positive ? "#65d98b" : reward < 0 ? "#ff5b64" : "#ffd166";
      this.popups.push({
        text: fmtSigned(reward),
        x: this.playerX,
        y: this.playerY - 30,
        vy: -24,
        life: 1.25,
        maxLife: 1.25,
        color,
      });

      const count = Math.abs(reward) >= 40 ? 18 : 10;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 18 + Math.random() * 34;
        this.particles.push({
          x: this.playerX,
          y: this.playerY - 12,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 10,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
          color,
        });
      }

      if (reward <= -30) {
        this.shakeTime = 0.35;
        this.shakeMag = 3;
      } else if (reward < 0) {
        this.shakeTime = 0.14;
        this.shakeMag = 1.5;
      }
    }

    update(dt) {
      const fps = this.playerAnim === "walk" ? 10 : this.playerAnim === "interact" ? 8 : 4;
      const count = this.playerAnim === "walk" ? 6 : 4;
      this.animTimer += dt;
      if (this.animTimer >= 1 / fps) {
        this.animTimer = 0;
        this.playerFrame = (this.playerFrame + 1) % count;
      }

      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const p = this.popups[i];
        p.y += p.vy * dt;
        p.vy *= 0.94;
        p.life -= dt;
        if (p.life <= 0) this.popups.splice(i, 1);
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 45 * dt;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
    }

    render(rs) {
      const ctx = this.ctx;
      ctx.save();
      ctx.imageSmoothingEnabled = false;

      if (this.shakeTime > 0) {
        const sx = Math.round((Math.random() - 0.5) * 2 * this.shakeMag);
        const sy = Math.round((Math.random() - 0.5) * 2 * this.shakeMag);
        ctx.translate(sx, sy);
      }

      const isTerm = rs.game ? rs.game.terminals.includes(rs.current) : false;
      const isTrap = isTerm && SceneManager.isTrapName(rs.current);

      SceneManager.render(ctx, rs.current || "ticket_hall", this.elapsed, isTerm, isTrap);

      // Player character
      Player.drawFrame(
        ctx,
        this.playerX,
        this.playerY,
        this.playerAnim,
        this.playerFrame,
        this.playerFacing,
        2
      );

      // Particles
      for (const pt of this.particles) {
        const a = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.floor(pt.x), Math.floor(pt.y), 2, 2);
      }
      ctx.globalAlpha = 1;

      // Floating reward text
      for (const pop of this.popups) {
        const a = Math.max(0, Math.min(1, pop.life / (pop.maxLife * 0.5)));
        ctx.globalAlpha = a;
        ctx.font = "bold 10px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#070b12";
        ctx.fillText(pop.text, Math.floor(pop.x) + 1, Math.floor(pop.y) + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, Math.floor(pop.x), Math.floor(pop.y));
      }
      ctx.globalAlpha = 1;

      // Fade transition veil
      if (this.fadeAlpha > 0.01) {
        ctx.fillStyle = `rgba(7, 11, 18, ${this.fadeAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, SceneManager.W, SceneManager.H);
      }

      ctx.restore();
    }
  }

  // --- MDP Reveal Overlay ---
  const MDPOverlay = {
    render(gameData, currentState) {
      const wrap = el("mdp-content");
      if (!gameData || !gameData.revealed) {
        wrap.innerHTML = `<div class="hint-box">Enable <strong>Reveal MDP</strong> to inspect backend probabilities, rewards, optimal policy, and state values.</div>`;
        return;
      }

      const optText =
        gameData.optimal_value !== undefined
          ? `<div class="arena-stats">
              <div class="arena-stat"><span class="lbl">OPTIMAL EXPECTED UTILITY</span><span class="val">${Number(gameData.optimal_value).toFixed(4)}</span></div>
              <div class="arena-stat"><span class="lbl">START STATE</span><span class="val">${pretty(gameData.start)}</span></div>
              <div class="arena-stat"><span class="lbl">TERMINALS</span><span class="val">${gameData.terminals.map(pretty).join(" / ")}</span></div>
            </div>`
          : "";

      // Mini SVG transit graph
      const svgHtml = this._buildGraphSvg(gameData, currentState);

      // Group edges by state -> action
      const byState = {};
      for (const s of gameData.states) byState[s] = {};
      for (const e of gameData.edges) {
        if (!byState[e.from]) byState[e.from] = {};
        if (!byState[e.from][e.action]) byState[e.from][e.action] = [];
        byState[e.from][e.action].push(e);
      }

      let cardsHtml = `<div class="mdp-grid">`;
      for (const s of gameData.states) {
        const isCurr = s === currentState;
        const vStr =
          gameData.state_values && gameData.state_values[s] !== undefined
            ? `V=${Number(gameData.state_values[s]).toFixed(2)}`
            : "";
        const optAct = gameData.optimal_policy ? gameData.optimal_policy[s] : null;

        cardsHtml += `<div class="mdp-card ${isCurr ? "current" : ""}">`;
        cardsHtml += `<h3><span>${pretty(s)}</span><span style="color:#43d9e8;">${vStr}</span></h3>`;
        for (const a of gameData.actions[s] || []) {
          const isOpt = optAct === a;
          cardsHtml += `<div style="margin-top:6px;font-weight:700;color:${isOpt ? "#65d98b" : "#ffd166"};">${pretty(a)}${isOpt ? " ★ OPT" : ""}</div>`;
          for (const o of byState[s][a] || []) {
            const pPct = Math.round(o.prob * 100);
            const rCls = o.reward > 0 ? "r-pos" : o.reward < 0 ? "r-neg" : "";
            cardsHtml += `<div class="mdp-out"><span>→ ${pretty(o.to)}</span><span>${pPct}% (<span class="${rCls}">${fmtSigned(o.reward)}</span>)</span></div>`;
          }
        }
        cardsHtml += `</div>`;
      }
      cardsHtml += `</div>`;

      wrap.innerHTML = `${optText}<div class="mdp-graph-wrap">${svgHtml}</div>${cardsHtml}`;
    },

    _buildGraphSvg(game, currentState) {
      const all = [...game.states, ...game.terminals];
      const pos = {};
      const useSubway = all.every((s) => s in SUBWAY_GRAPH_POS);
      if (useSubway) {
        all.forEach((s) => (pos[s] = SUBWAY_GRAPH_POS[s]));
      } else {
        const n = Math.max(1, game.states.length);
        game.states.forEach((s, i) => {
          const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
          pos[s] = [340 + Math.cos(ang) * 220, 130 + Math.sin(ang) * 85];
        });
        const tn = Math.max(1, game.terminals.length);
        game.terminals.forEach((t, i) => {
          pos[t] = [780, tn === 1 ? 130 : 70 + (120 * i) / (tn - 1)];
        });
      }

      const optPol = game.optimal_policy || {};
      let lines = "";
      const drawn = new Set();
      for (const e of game.edges) {
        const p1 = pos[e.from];
        const p2 = pos[e.to];
        if (!p1 || !p2 || e.from === e.to) continue;
        const isOpt = optPol[e.from] === e.action;
        const k = `${e.from}->${e.to}-${isOpt ? 1 : 0}`;
        if (drawn.has(k)) continue;
        drawn.add(k);
        const col = isOpt ? "#43d9e8" : "#343d4c";
        const w = isOpt ? 3 : 1.5;
        lines += `<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="${col}" stroke-width="${w}" />`;
      }

      let nodes = "";
      for (const s of all) {
        const [x, y] = pos[s];
        const isTerm = game.terminals.includes(s);
        const isTrap = isTerm && SceneManager.isTrapName(s);
        const isCurr = s === currentState;
        const fill = isCurr ? "#ffd166" : isTrap ? "#7a232b" : isTerm ? "#235c3a" : "#18283d";
        const stroke = isTrap ? "#ff5b64" : isTerm ? "#65d98b" : "#43d9e8";
        nodes += `<circle cx="${x}" cy="${y}" r="14" fill="${fill}" stroke="${stroke}" stroke-width="2.5" />`;
        nodes += `<text x="${x}" y="${y + 26}" fill="#eaf2f8" font-size="10" font-family="monospace" text-anchor="middle">${s}</text>`;
      }
      return `<svg viewBox="0 0 880 260">${lines}${nodes}</svg>`;
    },
  };

  // --- Game Controller ---
  class GameController {
    constructor() {
      this.canvas = el("game-canvas");
      this.anim = new AnimationManager(this.canvas);

      this.games = [];
      this.agents = [];
      this.gameFile = "game.json";
      this.game = null;
      this.reveal = false;

      this.current = "ticket_hall";
      this.episode = 1;
      this.steps = 0;
      this.reward = 0;
      this.bestRun = null;
      this.done = false;
      this.busy = false;
      this.log = [];
      this.lastDialogue = "Explore the station. Probabilities are hidden until you enable Reveal MDP.";
      this.lastTransition = null;

      this.highlightPolicy = null;
      this.demoActive = false;
      this.demoAbort = false;
      this.lastAgentResult = null;
    }

    async init() {
      this._bindEvents();
      this.anim.start(() => ({ game: this.game, current: this.current }));

      try {
        const meta = await APIClient.getMeta();
        this.games = meta.games || [];
        this.agents = meta.agents || [];
        this._populateSelectors();

        const preferred = this.games.some((g) => g.file === "game.json")
          ? "game.json"
          : this.games[0] && this.games[0].file;
        if (preferred) {
          el("game-select").value = preferred;
          await this.loadGame(preferred, false);
        }
      } catch (err) {
        this.showError("Failed to connect to gui.py backend: " + err.message);
      }
    }

    _populateSelectors() {
      const gs = el("game-select");
      gs.innerHTML = "";
      this.games.forEach((g) => {
        const opt = document.createElement("option");
        opt.value = g.file;
        opt.textContent = `${g.name} (${g.file})`;
        gs.appendChild(opt);
      });

      const as = el("arena-agent");
      as.innerHTML = "";
      this.agents.forEach((a) => {
        const opt = document.createElement("option");
        opt.value = a;
        opt.textContent = a;
        as.appendChild(opt);
      });
    }

    _bindEvents() {
      el("game-select").addEventListener("change", (e) => {
        AudioManager.playClick();
        this.loadGame(e.target.value, this.reveal);
      });

      el("new-ep-btn").addEventListener("click", () => {
        AudioManager.playClick();
        this.startEpisode(true);
      });

      el("overlay-play-again").addEventListener("click", () => {
        AudioManager.playClick();
        this.startEpisode(true);
      });

      el("reveal-btn").addEventListener("click", async () => {
        AudioManager.playClick();
        const nextReveal = !this.reveal;
        await this.toggleReveal(nextReveal);
        if (nextReveal) el("mdp-modal").classList.add("visible");
      });

      el("close-mdp-btn").addEventListener("click", () => {
        AudioManager.playClick();
        el("mdp-modal").classList.remove("visible");
      });

      el("arena-btn").addEventListener("click", () => {
        AudioManager.playClick();
        el("arena-modal").classList.add("visible");
      });

      el("close-arena-btn").addEventListener("click", () => {
        AudioManager.playClick();
        el("arena-modal").classList.remove("visible");
      });

      el("arena-run-btn").addEventListener("click", () => {
        AudioManager.playClick();
        this.runAgent();
      });

      el("arena-watch-btn").addEventListener("click", () => {
        AudioManager.playClick();
        el("arena-modal").classList.remove("visible");
        if (this.lastAgentResult) this.playDemoTrace(this.lastAgentResult);
      });

      el("sound-btn").addEventListener("click", () => {
        const next = !AudioManager.isEnabled();
        AudioManager.setEnabled(next);
        el("sound-btn").textContent = next ? "SFX: ON" : "SFX: OFF";
        el("sound-btn").classList.toggle("active", next);
        if (next) AudioManager.playClick();
      });

      el("volume-slider").addEventListener("input", (e) => {
        AudioManager.setVolume(e.target.value);
      });

      el("error-close").addEventListener("click", () => this.hideError());

      document.addEventListener("keydown", (e) => {
        if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
        if (el("mdp-modal").classList.contains("visible") || el("arena-modal").classList.contains("visible")) {
          if (e.key === "Escape") {
            el("mdp-modal").classList.remove("visible");
            el("arena-modal").classList.remove("visible");
          }
          return;
        }
        if (this.done || this.busy || this.demoActive || !this.game) return;
        const idx = parseInt(e.key, 10) - 1;
        const acts = this.game.actions[this.current] || [];
        if (!Number.isNaN(idx) && idx >= 0 && idx < acts.length) {
          this.takeAction(acts[idx]);
        }
      });
    }

    showError(msg) {
      el("error-text").textContent = msg;
      el("error-banner").classList.add("visible");
    }

    hideError() {
      el("error-banner").classList.remove("visible");
    }

    async loadGame(fname, reveal) {
      this.stopDemo();
      this.hideError();
      try {
        const data = await APIClient.getGame(fname, reveal);
        this.gameFile = fname;
        this.game = data;
        this.reveal = reveal;
        this.highlightPolicy = null;
        this.lastAgentResult = null;
        el("arena-watch-btn").disabled = true;
        this.episode = 1;
        this.bestRun = null;
        el("reveal-btn").classList.toggle("active", reveal);
        el("reveal-btn").textContent = reveal ? "MDP: SHOWN" : "REVEAL MDP";
        this.startEpisode(false);
        MDPOverlay.render(this.game, this.current);
      } catch (err) {
        this.showError("Could not load game: " + err.message);
      }
    }

    async toggleReveal(reveal) {
      if (!this.gameFile) return;
      this.hideError();
      try {
        const data = await APIClient.getGame(this.gameFile, reveal);
        this.game = data;
        this.reveal = reveal;
        el("reveal-btn").classList.toggle("active", reveal);
        el("reveal-btn").textContent = reveal ? "MDP: SHOWN" : "REVEAL MDP";
        MDPOverlay.render(this.game, this.current);
        this.renderUI();
      } catch (err) {
        this.showError("Could not toggle MDP view: " + err.message);
      }
    }

    stopDemo() {
      this.demoAbort = true;
      this.demoActive = false;
      el("agent-banner").classList.remove("visible");
    }

    startEpisode(increment = false) {
      this.stopDemo();
      if (!this.game) return;
      if (increment) this.episode += 1;
      this.current = this.game.start;
      this.steps = 0;
      this.reward = 0;
      this.done = false;
      this.busy = false;
      this.log = [];
      this.lastTransition = null;
      this.lastDialogue = STATE_DESCRIPTIONS[this.current] || `Entered ${pretty(this.current)}. Choose your next action.`;

      this.anim.playerX = 110;
      this.anim.playerY = 128;
      this.anim.playerFacing = 1;
      this.anim.playerAnim = "idle";
      this.anim.fadeAlpha = 0;
      this.anim.popups = [];
      this.anim.particles = [];

      el("terminal-overlay").classList.remove("visible");
      this.renderUI();
      MDPOverlay.render(this.game, this.current);
    }

    _sleep(ms) {
      return new Promise((res) => setTimeout(res, ms));
    }

    async _animateFade(toVal, durMs = 150) {
      const start = this.anim.fadeAlpha;
      const t0 = performance.now();
      while (true) {
        const p = Math.min(1, (performance.now() - t0) / durMs);
        this.anim.fadeAlpha = start + (toVal - start) * p;
        if (p >= 1) break;
        await this._sleep(16);
      }
    }

    async _walkPlayer(targetX, durMs = 260) {
      const startX = this.anim.playerX;
      this.anim.playerFacing = targetX >= startX ? 1 : -1;
      this.anim.playerAnim = "walk";
      const t0 = performance.now();
      let stepSoundAt = 0;
      while (true) {
        const elapsed = performance.now() - t0;
        const p = Math.min(1, elapsed / durMs);
        this.anim.playerX = startX + (targetX - startX) * p;
        if (elapsed >= stepSoundAt) {
          AudioManager.playStep();
          stepSoundAt += 130;
        }
        if (p >= 1) break;
        await this._sleep(16);
      }
    }

    async _applyConfirmedStep(out, isDemo = false) {
      // Transition animation after backend confirms result
      if (out.to !== out.from) {
        await this._walkPlayer(268, isDemo ? 240 : 280);
        AudioManager.playDoor();
        await this._animateFade(1, 140);
        this.current = out.to;
        this.anim.playerX = 76;
        this.anim.playerFacing = 1;
        this.anim.playerAnim = "idle";
        await this._animateFade(0, 140);
        if (!out.done) {
          await this._walkPlayer(135, isDemo ? 180 : 220);
        } else {
          await this._walkPlayer(160, 220);
        }
      } else {
        // Self-loop bounce
        await this._sleep(120);
      }

      this.steps += 1;
      this.reward += out.reward;
      this.done = out.done;
      this.log.push(out);
      this.lastTransition = out;

      // Feedback
      this.anim.spawnReward(out.reward);
      if (out.reward > 0) AudioManager.playReward(true);
      else if (out.reward < 0) AudioManager.playReward(false);

      const desc = STATE_DESCRIPTIONS[out.to] || `Moved to ${pretty(out.to)}.`;
      this.lastDialogue = `${pretty(out.action)} → ${pretty(out.to)} (${fmtSigned(out.reward)}). ${desc}`;

      if (out.done) {
        const isTrap = SceneManager.isTrapName(out.to);
        this.anim.playerAnim = isTrap ? "gameover" : "victory";
        if (isTrap) AudioManager.playGameOver();
        else AudioManager.playVictory();
        if (this.bestRun === null || this.reward > this.bestRun) {
          this.bestRun = this.reward;
        }
      } else {
        this.anim.playerAnim = "idle";
      }

      this.renderUI();
      MDPOverlay.render(this.game, this.current);
    }

    async takeAction(action) {
      if (this.done || this.busy || this.demoActive || !this.game) return;
      this.hideError();
      this.busy = true;
      this.renderUI();

      // Interaction animation while waiting for backend
      if (action.includes("flip") || action.includes("lever") || action.includes("override")) {
        AudioManager.playSwitch();
      } else {
        AudioManager.playClick();
      }
      this.anim.playerAnim = "interact";

      let out;
      try {
        out = await APIClient.step(this.gameFile, this.current, action);
      } catch (err) {
        this.anim.playerAnim = "idle";
        this.busy = false;
        this.showError("Step failed (state unchanged): " + err.message);
        this.renderUI();
        return;
      }

      await this._applyConfirmedStep(out, false);
      this.busy = false;
      this.renderUI();
    }

    async runAgent() {
      const agent = el("arena-agent").value;
      const episodes = Math.max(1, Math.min(500, parseInt(el("arena-episodes").value, 10) || 100));
      if (!agent || !this.gameFile) return;

      const statusEl = el("arena-status");
      const outEl = el("arena-result");
      const runBtn = el("arena-run-btn");
      const watchBtn = el("arena-watch-btn");

      runBtn.disabled = true;
      watchBtn.disabled = true;
      statusEl.innerHTML = `<div style="font-size:12px;color:#43d9e8;margin-bottom:6px;">Training <strong>${agent}</strong> on <strong>${this.gameFile}</strong> for ${episodes} episodes via runner.py...</div><div class="loading-bar"><div class="loading-bar-fill"></div></div>`;
      outEl.innerHTML = "";

      try {
        const res = await APIClient.runAgent(this.gameFile, agent, episodes, 42);
        this.lastAgentResult = res;
        this.highlightPolicy = res.policy;
        watchBtn.disabled = false;

        statusEl.innerHTML = `<div style="font-size:12px;color:#65d98b;">Training complete! Click <strong>Watch Demo</strong> to animate the learned policy inside the subway world.</div>`;

        const optVal = res.optimal_value !== null ? Number(res.optimal_value).toFixed(2) : "N/A";
        const polRows = Object.entries(res.policy)
          .map(([s, a]) => `<div class="arena-policy-row"><span>${pretty(s)}</span><strong style="color:#ffd166;">${pretty(a)}</strong></div>`)
          .join("");

        outEl.innerHTML = `
          <div class="arena-stats">
            <div class="arena-stat"><span class="lbl">POLICY UTILITY</span><span class="val">${Number(res.policy_value).toFixed(2)}</span></div>
            <div class="arena-stat"><span class="lbl">OPTIMAL UTILITY</span><span class="val">${optVal}</span></div>
            <div class="arena-stat"><span class="lbl">% OF OPTIMAL</span><span class="val" style="color:${res.percent_of_optimal >= 90 ? "#65d98b" : "#ffd166"}">${Number(res.percent_of_optimal).toFixed(1)}%</span></div>
            <div class="arena-stat"><span class="lbl">LAST 10 EP AVG</span><span class="val">${Number(res.last_10_avg).toFixed(2)}</span></div>
          </div>
          <div class="side-label" style="margin-top:10px;">LEARNED POLICY (${res.agent})</div>
          <div class="arena-policy">${polRows}</div>
        `;
        this.renderUI();
      } catch (err) {
        statusEl.innerHTML = `<div style="font-size:12px;color:#ff5b64;">Agent error: ${err.message}</div>`;
      } finally {
        runBtn.disabled = false;
      }
    }

    async playDemoTrace(res) {
      this.startEpisode(true);
      this.demoActive = true;
      this.demoAbort = false;
      const banner = el("agent-banner");
      banner.textContent = `AGENT DEMO: ${res.agent} (${Number(res.percent_of_optimal).toFixed(1)}% OPT)`;
      banner.classList.add("visible");
      this.renderUI();

      const trace = res.demo_trace || [];
      for (const step of trace) {
        if (this.demoAbort) break;
        this.lastDialogue = `Agent [${res.agent}] chooses ${pretty(step.action)}...`;
        this.renderUI();
        this.anim.playerAnim = "interact";
        await this._sleep(360);
        if (this.demoAbort) break;
        await this._applyConfirmedStep(step, true);
        await this._sleep(300);
      }

      this.demoActive = false;
      banner.classList.remove("visible");
      this.renderUI();
    }

    renderUI() {
      if (!this.game) return;
      el("hud-title").textContent = pretty(this.game.name);
      el("stat-ep").textContent = String(this.episode);
      el("stat-steps").textContent = String(this.steps);

      const rwEl = el("stat-reward");
      rwEl.textContent = fmtSigned(this.reward);
      rwEl.className = "val " + (this.reward > 0 ? "pos" : this.reward < 0 ? "neg" : "");

      el("stat-best").textContent = this.bestRun === null ? "—" : fmtSigned(this.bestRun);
      el("stat-loc").textContent = pretty(this.current);
      el("scene-tag").textContent = pretty(this.current);

      // Action buttons (strictly generated from backend actions for current state)
      const actBox = el("action-list");
      actBox.innerHTML = "";
      const activeHintPol = this.highlightPolicy || (this.reveal ? this.game.optimal_policy : null);

      if (this.done) {
        const msg = document.createElement("div");
        msg.className = "hint-box";
        msg.innerHTML = `Reached terminal <strong>${pretty(this.current)}</strong>. Start a new episode to play again.`;
        actBox.appendChild(msg);
      } else {
        const acts = this.game.actions[this.current] || [];
        acts.forEach((a, i) => {
          const btn = document.createElement("button");
          const isHint = activeHintPol && activeHintPol[this.current] === a;
          btn.className = "action-btn" + (isHint ? " policy-hint" : "");
          btn.disabled = this.busy || this.demoActive;

          let meta = "";
          if (this.reveal && this.game.edges) {
            const outs = this.game.edges.filter((e) => e.from === this.current && e.action === a);
            if (outs.length) {
              meta = outs.map((o) => `${Math.round(o.prob * 100)}% ${o.to} (${fmtSigned(o.reward)})`).join(" · ");
            }
          } else if (isHint && this.highlightPolicy) {
            meta = "Agent learned choice";
          }

          btn.innerHTML = `<span>${pretty(a)}${meta ? `<span class="action-meta">${meta}</span>` : ""}</span><span class="action-key">${i + 1}</span>`;
          btn.addEventListener("click", () => this.takeAction(a));
          actBox.appendChild(btn);
        });
      }

      // Terminal Overlay
      const overlay = el("terminal-overlay");
      if (this.done && !this.demoActive) {
        const isTrap = SceneManager.isTrapName(this.current);
        const card = el("terminal-card");
        card.className = "terminal-card" + (isTrap ? " lose" : "");
        el("overlay-title").textContent = isTrap ? "GAME OVER" : "ESCAPED!";
        el("overlay-desc").textContent = isTrap
          ? `Caught in ${pretty(this.current)}. The anomaly claimed this run.`
          : `You reached ${pretty(this.current)} and survived the subway!`;
        el("overlay-reward").textContent = fmtSigned(this.reward);
        el("overlay-reward").style.color = this.reward >= 0 ? "#65d98b" : "#ff5b64";
        el("overlay-steps").textContent = String(this.steps);
        overlay.classList.add("visible");
      } else {
        overlay.classList.remove("visible");
      }

      // Bottom dialogue box
      el("dialogue-speaker").textContent = pretty(this.current);
      el("dialogue-text").textContent = this.lastDialogue;
      const trEl = el("dialogue-transition");
      if (this.lastTransition) {
        const t = this.lastTransition;
        const rCls = t.reward > 0 ? "r-pos" : t.reward < 0 ? "r-neg" : "";
        trEl.innerHTML = `<span>LAST: <strong>${pretty(t.from)}</strong> → ${pretty(t.action)} → <strong>${pretty(t.to)}</strong></span><span>REWARD: <span class="${rCls}">${fmtSigned(t.reward)}</span></span>`;
      } else {
        trEl.innerHTML = `<span>USE KEYS <strong>1-9</strong> OR CLICK ACTIONS</span>`;
      }

      // Event history log
      el("log-count").textContent = `${this.log.length} STEPS`;
      const logList = el("log-list");
      logList.innerHTML = "";
      if (!this.log.length) {
        logList.innerHTML = `<div style="color:#93a7be;padding:4px 0;">No moves yet.</div>`;
      } else {
        this.log.slice().reverse().forEach((entry) => {
          const row = document.createElement("div");
          row.className = "log-row " + (entry.reward > 0 ? "pos" : entry.reward < 0 ? "neg" : "");
          const rCls = entry.reward > 0 ? "r-pos" : entry.reward < 0 ? "r-neg" : "";
          row.innerHTML = `<span>${entry.from} (${entry.action}) → ${entry.to}</span><span class="${rCls}">${fmtSigned(entry.reward)}</span>`;
          logList.appendChild(row);
        });
      }
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    const controller = new GameController();
    window.subwayGame = controller;
    controller.init();
  });
})();
