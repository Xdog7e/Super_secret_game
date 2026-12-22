/* Hand-crafted 16-bit Pixel Art Subway Anomaly scenes at native 320x180.
 * All drawing uses crisp integer pixel coordinates and limited palette.
 * Includes a generic underground scene fallback for any custom MDP game.json.
 */
window.SceneManager = (function () {
  const W = 320;
  const H = 180;

  const P = {
    deep: "#0b111c",
    navy: "#101827",
    blue: "#18283d",
    slate: "#243247",
    gray: "#343d4c",
    grayLt: "#4a566b",
    grayDk: "#1e2531",
    cyan: "#43d9e8",
    cyanDk: "#1b5968",
    elec: "#4b8bff",
    yellow: "#ffd166",
    yellowDk: "#b38324",
    red: "#ff5b64",
    redDk: "#7a232b",
    green: "#65d98b",
    greenDk: "#235c3a",
    white: "#eaf2f8",
    warm: "#ffeed1",
  };

  function r(ctx, x, y, w, h, c) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
  }

  function txt(ctx, str, x, y, c = P.white, size = 7, align = "left") {
    ctx.fillStyle = c;
    ctx.font = `bold ${size}px monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    ctx.fillText(str, Math.floor(x), Math.floor(y));
  }

  function drawTiledWall(ctx, x0, y0, w, h, tw = 16, th = 10, c1 = "#1e2a3c", c2 = "#233146", grout = "#131c29") {
    r(ctx, x0, y0, w, h, grout);
    for (let y = y0; y < y0 + h; y += th) {
      const offset = ((Math.floor((y - y0) / th) % 2) * tw) / 2;
      for (let x = x0 - tw; x < x0 + w; x += tw) {
        const bx = Math.max(x0, x + offset);
        const bw = Math.min(x0 + w, x + offset + tw - 1) - bx;
        if (bw > 0) {
          r(ctx, bx, y, bw, th - 1, ((x + y) / tw) % 2 === 0 ? c1 : c2);
        }
      }
    }
  }

  function drawFloor(ctx, y0, cBase = "#262e3b", cLine = "#1a202b", cHi = "#343d4c") {
    r(ctx, 0, y0, W, H - y0, cBase);
    r(ctx, 0, y0, W, 2, cHi);
    for (let y = y0 + 8; y < H; y += 10) {
      r(ctx, 0, y, W, 1, cLine);
    }
    for (let x = 0; x < W; x += 24) {
      r(ctx, x, y0, 1, H - y0, cLine);
    }
  }

  function drawFluorescent(ctx, x, y, w, t, seed = 0, color = P.cyan) {
    const f = Math.sin(t * 9.5 + seed * 3.1) * Math.sin(t * 23 + seed * 7.7);
    const on = f > -0.78;
    r(ctx, x - 2, y - 3, w + 4, 4, P.grayDk);
    r(ctx, x, y, w, 3, on ? P.white : "#283546");
    if (on) {
      ctx.fillStyle = color === P.cyan ? "rgba(67,217,232,0.08)" : "rgba(255,209,102,0.10)";
      ctx.beginPath();
      ctx.moveTo(x, y + 3);
      ctx.lineTo(x + w, y + 3);
      ctx.lineTo(x + w + 24, 146);
      ctx.lineTo(x - 24, 146);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawDust(ctx, t, count = 14, color = "rgba(234,242,248,0.28)") {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const px = ((i * 53 + t * (6 + (i % 5) * 2)) % W + W) % W;
      const py = 28 + ((i * 37 + Math.sin(t * 0.8 + i) * 14) % 120);
      ctx.fillRect(Math.floor(px), Math.floor(py), 1, 1);
    }
  }

  function drawSteam(ctx, x, y, t, dir = 1) {
    for (let i = 0; i < 6; i++) {
      const p = (t * 0.8 + i * 0.16) % 1;
      const sx = x + Math.sin(p * 6 + i) * 4 + dir * p * 10;
      const sy = y - p * 30;
      const sz = 2 + Math.floor(p * 4);
      ctx.fillStyle = `rgba(210, 228, 240, ${(1 - p) * 0.25})`;
      ctx.fillRect(Math.floor(sx), Math.floor(sy), sz, sz);
    }
  }

  function drawPassingTrain(ctx, y, t, color = P.yellow, speed = 170) {
    const cycle = (t * speed) % (W + 460);
    const tx = cycle - 220;
    if (tx > W + 10 || tx + 180 < -10) return;
    r(ctx, tx, y, 170, 26, "#0f1724");
    r(ctx, tx, y + 2, 170, 3, color === P.cyan ? P.cyan : P.yellow);
    for (let wx = 10; wx < 158; wx += 22) {
      r(ctx, tx + wx, y + 8, 14, 9, color === P.cyan ? "rgba(67,217,232,0.55)" : "rgba(255,209,102,0.55)");
    }
    r(ctx, tx + 166, y + 18, 4, 4, P.white);
  }

  // --- 9 UNIQUE SCENES ---

  const scenes = {
    ticket_hall(ctx, t) {
      r(ctx, 0, 0, W, 28, "#0e1522");
      r(ctx, 0, 26, W, 4, P.gray);
      drawTiledWall(ctx, 0, 30, W, 100, 18, 10, "#192638", "#1d2d42", "#111a28");
      drawFloor(ctx, 130, "#242c38", "#19202b", "#394456");

      // Header sign
      r(ctx, 84, 34, 152, 18, "#0b111c");
      r(ctx, 86, 36, 148, 14, "#152336");
      txt(ctx, "TICKET HALL - B1", 160, 40, P.yellow, 7, "center");

      // Ticket booth left
      r(ctx, 18, 66, 68, 64, "#2d3748");
      r(ctx, 22, 74, 60, 28, "#101827");
      r(ctx, 24, 76, 56, 24, "#183345");
      r(ctx, 14, 62, 76, 5, "#4a566b");
      txt(ctx, "TICKETS", 52, 69, P.cyan, 5, "center");
      r(ctx, 44, 100, 16, 4, P.grayDk);

      // Old vending machine
      r(ctx, 96, 72, 26, 58, "#3a4559");
      r(ctx, 99, 76, 20, 22, "#13293d");
      r(ctx, 101, 79, 7, 5, P.yellow);
      r(ctx, 110, 79, 7, 5, P.cyan);
      r(ctx, 101, 86, 16, 4, P.greenDk);
      r(ctx, 101, 104, 16, 8, "#0f1520");

      // Turnstile gates (center-right)
      for (let i = 0; i < 3; i++) {
        const gx = 152 + i * 24;
        r(ctx, gx, 102, 10, 32, P.gray);
        r(ctx, gx + 1, 104, 8, 3, i === 1 ? P.green : P.red);
        r(ctx, gx + 10, 114, 14, 3, P.yellowDk);
      }
      txt(ctx, "GATE", 180, 90, P.cyan, 6, "center");

      // Side stairwell door (far right)
      r(ctx, 246, 62, 46, 68, "#0f1722");
      r(ctx, 242, 58, 54, 4, P.grayLt);
      for (let s = 0; s < 5; s++) {
        r(ctx, 250 + s * 4, 108 + s * 4, 38 - s * 4, 3, "#263447");
      }
      // Green EXIT sign
      r(ctx, 250, 44, 38, 12, P.greenDk);
      r(ctx, 251, 45, 36, 10, Math.sin(t * 2) > -0.9 ? P.green : "#3a8f5c");
      txt(ctx, "EXIT", 269, 47, P.navy, 6, "center");

      drawFluorescent(ctx, 42, 26, 44, t, 1, P.yellow);
      drawFluorescent(ctx, 140, 26, 48, t, 2, P.cyan);
      drawFluorescent(ctx, 240, 26, 40, t, 3, P.yellow);
      drawDust(ctx, t, 18);
    },

    corridor_8(ctx, t) {
      r(ctx, 0, 0, W, 24, "#0b111c");
      drawTiledWall(ctx, 0, 24, W, 108, 16, 10, "#1c2636", "#212d40", "#111824");
      drawFloor(ctx, 132, "#202733", "#151b24", "#343f52");

      // Perspective deep tunnel center
      r(ctx, 122, 52, 76, 80, "#090e17");
      r(ctx, 130, 60, 60, 64, "#05080f");
      r(ctx, 138, 68, 44, 48, "#020408");
      // Tunnel light rings
      for (let i = 0; i < 3; i++) {
        const inset = i * 8;
        r(ctx, 122 + inset, 52 + inset, 76 - inset * 2, 2, i === 0 ? P.grayLt : P.grayDk);
      }
      // Faint eyes/beacon deep in corridor
      if (Math.sin(t * 3.5) > 0.2) {
        r(ctx, 159, 92, 2, 2, P.red);
      }

      // Direction sign
      r(ctx, 118, 30, 84, 15, "#101827");
      r(ctx, 120, 32, 80, 11, "#1e2e44");
      txt(ctx, "<- HALL | CORR 8 ->", 160, 35, P.yellow, 5, "center");

      // Concrete arches/pillars
      for (const px of [18, 78, 224, 284]) {
        r(ctx, px, 24, 14, 108, "#2b3648");
        r(ctx, px, 24, 3, 108, "#3e4d66");
        r(ctx, px + 11, 24, 3, 108, "#18202d");
      }

      // Posters
      r(ctx, 40, 64, 28, 38, "#cfd8e3");
      r(ctx, 42, 66, 24, 12, P.redDk);
      txt(ctx, "LINE 8", 54, 70, P.yellow, 5, "center");
      r(ctx, 44, 82, 20, 2, P.navy);
      r(ctx, 44, 87, 16, 2, P.navy);
      r(ctx, 44, 92, 18, 2, P.red);

      r(ctx, 246, 66, 28, 34, "#1e3a4c");
      r(ctx, 248, 68, 24, 30, "#24475e");
      txt(ctx, "ALERT", 260, 72, P.yellow, 5, "center");
      r(ctx, 256, 82, 8, 8, P.red);

      // Steam pipe left
      r(ctx, 0, 50, 22, 6, P.grayLt);
      drawSteam(ctx, 20, 50, t, 1);

      drawFluorescent(ctx, 46, 22, 34, t, 4, P.yellow);
      drawFluorescent(ctx, 142, 22, 36, t, 5, P.cyan);
      drawFluorescent(ctx, 238, 22, 34, t, 6, P.yellow);
      drawDust(ctx, t, 16);
    },

    switch_room(ctx, t) {
      r(ctx, 0, 0, W, 24, "#0d131d");
      drawTiledWall(ctx, 0, 24, W, 108, 20, 12, "#19222f", "#1e2938", "#0f1620");
      drawFloor(ctx, 132, "#222933", "#151a22", "#394454");

      // Hazard stripe floor band
      for (let x = 0; x < W; x += 16) {
        r(ctx, x, 132, 8, 4, P.yellowDk);
        r(ctx, x + 8, 132, 8, 4, "#101827");
      }

      // Sign
      r(ctx, 98, 28, 124, 15, "#101827");
      txt(ctx, "SWITCH ROOM - PWR", 160, 32, P.yellow, 6, "center");

      // Overhead cables
      ctx.strokeStyle = "#101827";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 34 + i * 7);
        ctx.quadraticCurveTo(160, 56 + i * 9, W, 30 + i * 6);
        ctx.stroke();
      }

      // Control Bank ALPHA (left)
      r(ctx, 28, 60, 88, 72, "#2b3545");
      r(ctx, 32, 64, 80, 64, "#1b2432");
      txt(ctx, "ALPHA", 72, 68, P.cyan, 6, "center");
      for (let i = 0; i < 4; i++) {
        const blink = Math.sin(t * 4 + i * 1.9) > 0;
        r(ctx, 38 + i * 18, 80, 10, 6, blink ? P.cyan : P.cyanDk);
      }
      // Lever alpha
      r(ctx, 64, 96, 16, 20, P.grayDk);
      r(ctx, 70, 92, 4, 14, P.grayLt);
      r(ctx, 66, 90, 12, 4, P.cyan);

      // Center Junction
      r(ctx, 136, 56, 48, 76, "#26303f");
      r(ctx, 142, 62, 36, 22, "#0d1724");
      const warnOn = Math.sin(t * 6) > 0;
      r(ctx, 152, 68, 16, 10, warnOn ? P.red : P.redDk);
      r(ctx, 142, 92, 36, 30, "#19222e");
      r(ctx, 148, 98, 4, 18, P.yellow);
      r(ctx, 158, 98, 4, 18, P.cyan);
      r(ctx, 168, 98, 4, 18, P.red);

      // Control Bank BETA (right)
      r(ctx, 204, 60, 88, 72, "#2b3545");
      r(ctx, 208, 64, 80, 64, "#1b2432");
      txt(ctx, "BETA", 248, 68, P.red, 6, "center");
      for (let i = 0; i < 4; i++) {
        const blink = Math.sin(t * 6 + i * 1.3) > 0.2;
        r(ctx, 214 + i * 18, 80, 10, 6, blink ? P.red : P.redDk);
      }
      r(ctx, 240, 96, 16, 20, P.grayDk);
      r(ctx, 246, 98, 4, 14, P.grayLt);
      r(ctx, 242, 108, 12, 4, P.red);

      // Tiny electrical spark
      if (Math.sin(t * 14) > 0.92) {
        r(ctx, 184, 78, 3, 1, P.yellow);
        r(ctx, 186, 80, 2, 2, P.white);
      }

      drawFluorescent(ctx, 118, 22, 84, t, 8, P.yellow);
      drawDust(ctx, t, 10, "rgba(255,209,102,0.22)");
    },

    platform_a(ctx, t) {
      // Far tunnel wall & tracks
      r(ctx, 0, 0, W, 24, "#0d1420");
      r(ctx, 0, 24, W, 86, "#111a28");
      drawTiledWall(ctx, 0, 24, W, 56, 20, 10, "#182436", "#1c2a3f", "#0f1826");

      // Distant tunnel mouth left & right
      r(ctx, 0, 44, 34, 66, "#05080f");
      r(ctx, 286, 44, 34, 66, "#05080f");

      // Tracks pit
      r(ctx, 0, 80, W, 32, "#0b1018");
      r(ctx, 0, 92, W, 2, "#3a4559");
      r(ctx, 0, 102, W, 2, "#4b5870");
      for (let x = 0; x < W; x += 14) {
        r(ctx, x, 94, 5, 8, "#1e242e");
      }

      // Animated passing local train silhouette
      drawPassingTrain(ctx, 64, t, P.yellow, 140);

      // Platform deck
      drawFloor(ctx, 112, "#293240", "#1c232e", "#46546a");
      // Yellow safety line
      for (let x = 0; x < W; x += 12) {
        r(ctx, x, 114, 9, 3, P.yellow);
      }

      // Pillars
      for (const px of [58, 160, 256]) {
        r(ctx, px, 24, 14, 90, "#2c384a");
        r(ctx, px + 1, 48, 12, 16, P.navy);
        txt(ctx, "A", px + 7, 52, P.yellow, 8, "center");
      }

      // Train info board
      r(ctx, 98, 28, 124, 18, "#0b111c");
      r(ctx, 100, 30, 120, 14, "#111b2a");
      const msg = Math.floor(t / 2) % 2 === 0 ? "LOCAL: DELAYED" : "PLAT A -> PLAT B";
      txt(ctx, msg, 160, 34, P.yellow, 6, "center");

      // Wooden bench
      r(ctx, 192, 118, 48, 6, "#78583e");
      r(ctx, 194, 124, 4, 10, "#1c232e");
      r(ctx, 234, 124, 4, 10, "#1c232e");

      drawFluorescent(ctx, 28, 22, 50, t, 2, P.yellow);
      drawFluorescent(ctx, 134, 22, 54, t, 3, P.cyan);
      drawFluorescent(ctx, 242, 22, 50, t, 4, P.yellow);
      drawDust(ctx, t, 12);
    },

    platform_b(ctx, t) {
      r(ctx, 0, 0, W, 24, "#08101c");
      r(ctx, 0, 24, W, 86, "#0d1b2e");

      // Passing express train glow behind screen doors
      r(ctx, 0, 62, W, 46, "#070e18");
      drawPassingTrain(ctx, 68, t * 1.4, P.cyan, 230);

      // Platform screen doors (glass & steel)
      for (let i = 0; i < 6; i++) {
        const dx = 10 + i * 51;
        r(ctx, dx, 46, 46, 66, "rgba(67,217,232,0.10)");
        r(ctx, dx, 46, 4, 66, "#2c3d54");
        r(ctx, dx + 42, 46, 4, 66, "#2c3d54");
        r(ctx, dx + 22, 46, 2, 66, "#1f3045");
        r(ctx, dx, 44, 46, 4, i % 2 === 0 ? P.cyan : P.elec);
      }

      // Platform deck
      drawFloor(ctx, 112, "#1c2638", "#111827", "#3a4f6e");
      r(ctx, 0, 114, W, 2, P.cyan);

      // Express LED sign
      r(ctx, 76, 26, 168, 16, "#070c14");
      const msg = Math.floor(t * 1.2) % 2 === 0 ? "EXPRESS - PLATFORM B" : "CAUTION: VOID RISK";
      txt(ctx, msg, 160, 31, Math.floor(t * 1.2) % 2 === 0 ? P.cyan : P.red, 6, "center");

      // Neon vertical accent pillars
      for (const px of [4, 158, 312]) {
        r(ctx, px, 24, 4, 90, px === 158 ? P.elec : P.cyan);
      }

      // Bench
      r(ctx, 84, 118, 42, 6, "#34445c");
      r(ctx, 86, 124, 4, 10, "#101827");
      r(ctx, 120, 124, 4, 10, "#101827");

      drawFluorescent(ctx, 30, 20, 56, t, 1, P.cyan);
      drawFluorescent(ctx, 234, 20, 56, t, 2, P.cyan);
      drawDust(ctx, t, 12, "rgba(67,217,232,0.28)");
    },

    maintenance(ctx, t) {
      r(ctx, 0, 0, W, 24, "#0d121a");
      drawTiledWall(ctx, 0, 24, W, 108, 16, 12, "#1e242e", "#242b38", "#11161e");
      drawFloor(ctx, 132, "#232830", "#141820", "#3b434f");

      // Overhead pipes + steam
      r(ctx, 0, 34, W, 6, "#465263");
      r(ctx, 0, 44, W, 4, "#313b47");
      drawSteam(ctx, 90, 34, t, -1);
      drawSteam(ctx, 230, 44, t + 0.5, 1);

      // Sign
      r(ctx, 94, 26, 132, 14, "#101827");
      txt(ctx, "MAINTENANCE BAY", 160, 30, P.yellow, 6, "center");

      // Metal workbench with tools (left)
      r(ctx, 18, 98, 76, 34, "#2d3542");
      r(ctx, 16, 94, 80, 5, "#4a566b");
      // Tool pegboard
      r(ctx, 22, 56, 68, 30, "#161c26");
      r(ctx, 28, 62, 3, 18, "#8ea0b5"); // wrench
      r(ctx, 36, 64, 3, 16, P.yellow);  // driver
      r(ctx, 48, 62, 10, 4, P.red);     // pliers
      r(ctx, 64, 60, 18, 14, "#2a384c");

      // Heavy bolted hatch (center)
      r(ctx, 128, 62, 64, 70, "#101620");
      r(ctx, 134, 68, 52, 64, "#323c4a");
      r(ctx, 138, 72, 44, 56, "#252e3a");
      r(ctx, 152, 92, 16, 16, P.grayLt);
      r(ctx, 156, 96, 8, 8, P.navy);
      txt(ctx, "HATCH", 160, 76, P.yellow, 6, "center");

      // Emergency Lever & Electrical box (right)
      r(ctx, 228, 62, 54, 46, "#343d4c");
      r(ctx, 232, 66, 46, 38, "#1b2430");
      txt(ctx, "LEVER", 255, 70, P.red, 6, "center");
      r(ctx, 252, 82, 6, 18, "#0f1520");
      r(ctx, 253, 80, 4, 14, P.grayLt);
      r(ctx, 249, 78, 12, 5, P.red);
      const ok = Math.sin(t * 3) > 0;
      r(ctx, 236, 84, 8, 6, ok ? P.green : P.greenDk);

      drawFluorescent(ctx, 122, 20, 76, t, 7, P.yellow);
      drawDust(ctx, t, 14);
    },

    signal_tower(ctx, t) {
      r(ctx, 0, 0, W, 24, "#090f1a");
      drawTiledWall(ctx, 0, 24, W, 108, 20, 12, "#121d2e", "#162338", "#0b1320");
      drawFloor(ctx, 132, "#192232", "#101724", "#2e415e");

      // Massive CRT Signal Screen
      r(ctx, 56, 32, 208, 72, "#243247");
      r(ctx, 62, 38, 196, 60, "#08141f");
      txt(ctx, "SIGNAL GRID CONTROL", 160, 42, P.cyan, 6, "center");

      // Network map lines on screen
      ctx.strokeStyle = P.cyanDk;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(82, 72);
      ctx.lineTo(130, 58);
      ctx.lineTo(190, 72);
      ctx.lineTo(238, 58);
      ctx.moveTo(130, 82);
      ctx.lineTo(190, 72);
      ctx.lineTo(238, 84);
      ctx.stroke();

      // Blinking nodes
      const nodes = [[82,72,P.yellow],[130,58,P.cyan],[130,82,P.cyan],[190,72,P.yellow],[238,58,P.green],[238,84,P.red]];
      nodes.forEach(([nx, ny, nc], i) => {
        const pulse = Math.sin(t * 5 + i) > -0.3;
        r(ctx, nx - 3, ny - 3, 6, 6, pulse ? nc : "#1b2c3d");
      });

      // Semaphore Signal Tower light left
      r(ctx, 18, 42, 22, 62, "#1d2635");
      r(ctx, 24, 48, 10, 10, Math.floor(t * 2) % 3 === 0 ? P.red : P.redDk);
      r(ctx, 24, 66, 10, 10, Math.floor(t * 2) % 3 === 1 ? P.yellow : P.yellowDk);
      r(ctx, 24, 84, 10, 10, Math.floor(t * 2) % 3 === 2 ? P.green : P.greenDk);

      // Radio rack right
      r(ctx, 280, 44, 28, 88, "#222e40");
      for (let i = 0; i < 6; i++) {
        r(ctx, 284, 52 + i * 12, 20, 8, "#0e1726");
        r(ctx, 286, 54 + i * 12, 4, 4, (i + Math.floor(t * 4)) % 2 === 0 ? P.cyan : P.green);
      }

      // Main override console desk
      r(ctx, 78, 112, 164, 22, "#2a384f");
      r(ctx, 84, 116, 152, 6, "#111a28");
      for (let x = 92; x < 228; x += 14) {
        r(ctx, x, 117, 8, 4, x === 162 ? P.red : (x % 28 === 0 ? P.cyan : P.yellow));
      }

      drawFluorescent(ctx, 110, 18, 100, t, 9, P.cyan);
      drawDust(ctx, t, 14, "rgba(67,217,232,0.22)");
    },

    exit_surface(ctx, t) {
      // Bright daylight sky!
      r(ctx, 0, 0, W, 98, "#5cb4e6");
      r(ctx, 0, 56, W, 42, "#8fd3f4");
      r(ctx, 0, 84, W, 14, "#c8efd4");

      // Sun & warm rays
      r(ctx, 232, 18, 28, 28, P.yellow);
      r(ctx, 236, 22, 20, 20, "#fff5c8");
      ctx.fillStyle = "rgba(255, 241, 168, 0.14)";
      ctx.beginPath();
      ctx.moveTo(220, 0);
      ctx.lineTo(290, 0);
      ctx.lineTo(190, 180);
      ctx.lineTo(90, 180);
      ctx.closePath();
      ctx.fill();

      // Pixel clouds
      const cx = (t * 8) % (W + 80) - 40;
      r(ctx, cx, 26, 44, 10, P.white);
      r(ctx, cx + 8, 20, 26, 6, P.white);
      const cx2 = ((t * 5) + 160) % (W + 80) - 40;
      r(ctx, cx2, 42, 36, 8, P.white);

      // Distant city skyline
      const blds = [[0,62,28],[28,50,24],[52,66,30],[82,44,26],[108,58,34],[260,52,30],[290,64,30]];
      for (const [bx, by, bw] of blds) {
        r(ctx, bx, by, bw, 98 - by, "#3d617d");
        for (let wy = by + 6; wy < 92; wy += 8) {
          for (let wx = bx + 4; wx < bx + bw - 4; wx += 6) {
            r(ctx, wx, wy, 3, 4, "#a8dcf0");
          }
        }
      }

      // Ground & subway exit stairwell framing
      r(ctx, 0, 98, W, 82, "#32493b");
      r(ctx, 0, 98, W, 6, P.green);
      r(ctx, 48, 118, 224, 62, "#2f3d4c");
      // Exit stairs coming up
      for (let i = 0; i < 6; i++) {
        r(ctx, 90 - i * 4, 104 + i * 8, 140 + i * 8, 7, i % 2 === 0 ? "#4a586b" : "#3a4657");
      }

      // Green EXIT arch sign
      r(ctx, 118, 78, 84, 20, P.greenDk);
      r(ctx, 122, 82, 76, 12, P.green);
      txt(ctx, "SURFACE EXIT", 160, 85, P.navy, 6, "center");

      // Golden floating motes
      drawDust(ctx, t, 20, "rgba(255,235,140,0.55)");
    },

    void_trap(ctx, t) {
      r(ctx, 0, 0, W, H, "#050408");
      // Cracked tunnel frame
      drawTiledWall(ctx, 0, 22, 74, 112, 16, 10, "#1c1318", "#22151c", "#0c070a");
      drawTiledWall(ctx, 246, 22, 74, 112, 16, 10, "#1c1318", "#22151c", "#0c070a");
      drawFloor(ctx, 134, "#171116", "#0b070a", "#301920");

      // Void abyss center
      r(ctx, 74, 22, 172, 112, "#020104");
      const pulse = Math.sin(t * 7) > 0;
      // Red warning beacon
      r(ctx, 148, 26, 24, 12, pulse ? P.red : P.redDk);
      if (pulse) {
        ctx.fillStyle = "rgba(255,91,100,0.16)";
        ctx.beginPath();
        ctx.moveTo(148, 38);
        ctx.lineTo(172, 38);
        ctx.lineTo(260, 150);
        ctx.lineTo(60, 150);
        ctx.closePath();
        ctx.fill();
      }

      // Cracked broken electrical panel
      r(ctx, 24, 72, 34, 42, "#2a1b22");
      r(ctx, 28, 76, 26, 34, "#10090d");
      if (Math.sin(t * 15) > 0.7) {
        r(ctx, 36, 86, 4, 2, P.yellow);
        r(ctx, 39, 88, 2, 4, P.red);
      }

      // Glitch horizontal bars
      for (let i = 0; i < 4; i++) {
        const gy = 54 + ((i * 23 + Math.floor(t * 12) * 7) % 72);
        r(ctx, 84, gy, 152, 2, pulse ? "rgba(255,91,100,0.18)" : "rgba(67,217,232,0.08)");
      }

      txt(ctx, "SIGNAL LOST", 160, 82, pulse ? P.red : "#612027", 9, "center");
      drawDust(ctx, t, 14, "rgba(255,91,100,0.35)");
    },

    generic(ctx, t, stateName, isTerminal, isTrap) {
      if (isTerminal) {
        if (isTrap) return this.void_trap(ctx, t);
        return this.exit_surface(ctx, t);
      }
      r(ctx, 0, 0, W, 24, "#0d1522");
      drawTiledWall(ctx, 0, 24, W, 108, 18, 10, "#192638", "#1e2e44", "#101926");
      drawFloor(ctx, 132, "#242c38", "#19202b", "#394456");

      r(ctx, 80, 32, 160, 20, "#0b111c");
      r(ctx, 82, 34, 156, 16, "#162436");
      txt(ctx, stateName.replace(/_/g, " ").toUpperCase(), 160, 39, P.yellow, 7, "center");

      // Archway left & right
      r(ctx, 26, 62, 52, 70, "#090f1a");
      r(ctx, 242, 62, 52, 70, "#090f1a");
      r(ctx, 128, 70, 64, 62, "#132133");
      r(ctx, 134, 76, 52, 50, "#1b2e46");
      r(ctx, 154, 96, 12, 12, P.cyan);

      drawFluorescent(ctx, 48, 22, 46, t, 2, P.cyan);
      drawFluorescent(ctx, 224, 22, 46, t, 5, P.yellow);
      drawDust(ctx, t, 14);
    },
  };

  function isTrapName(name) {
    const low = String(name || "").toLowerCase();
    return (
      low.includes("trap") ||
      low.includes("void") ||
      low.includes("volcano") ||
      low.includes("pit") ||
      low.includes("lava") ||
      low.includes("death") ||
      low.includes("fail") ||
      low.includes("lose")
    );
  }

  function render(ctx, stateName, t, isTerminal, isTrap) {
    if (scenes[stateName]) {
      scenes[stateName](ctx, t);
    } else {
      scenes.generic(ctx, t, stateName || "unknown", isTerminal, isTrap);
    }
  }

  return { W, H, render, isTrapName };
})();
