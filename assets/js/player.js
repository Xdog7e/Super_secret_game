/* Pixel-art Player character (young traveler with backpack and yellow scarf).
 * Drawn on crisp pixel grid (native 16x24 sprite scaled by integer factor 2 -> 32x48).
 * Animations:
 *   idle     (4 frames)
 *   walk     (6 frames)
 *   interact (4 frames)
 *   victory  (4 frames)
 *   gameover (4 frames)
 */
window.Player = (function () {
  const C = {
    hair: "#241e2e",
    hairHi: "#403754",
    skin: "#f0c29c",
    skinSh: "#c9926d",
    eye: "#101827",
    scarf: "#ffd166",
    scarfSh: "#d49a28",
    jacket: "#43d9e8",
    jacketSh: "#248ba0",
    jacketDk: "#184f63",
    pack: "#5c4338",
    packHi: "#805f4d",
    packStrap: "#3a2922",
    pants: "#2d3a54",
    pantsSh: "#1c2538",
    boot: "#191c26",
    bootHi: "#3b4459",
    hand: "#f0c29c",
  };

  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function drawFrame(ctx, x, y, anim, frame, facing = 1, scale = 2) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(facing * scale, scale);

    // Soft pixel ground shadow
    ctx.fillStyle = "rgba(5, 8, 14, 0.45)";
    ctx.fillRect(-6, 11, 12, 2);

    // Animation offsets
    let bob = 0;
    let scarfWave = 0;
    let leftLeg = 0;
    let rightLeg = 0;
    let armF = 0;
    let armB = 0;
    let armUp = false;
    let lean = 0;
    let reach = false;
    let blink = false;
    let slumped = false;

    if (anim === "idle") {
      bob = frame === 1 || frame === 2 ? -0.5 : 0;
      scarfWave = frame === 2 ? 1 : frame === 3 ? -1 : 0;
      blink = frame === 3;
    } else if (anim === "walk") {
      const legs = [2, 1, 0, -2, -1, 0];
      const arms = [-2, -1, 0, 2, 1, 0];
      leftLeg = legs[frame % 6];
      rightLeg = -legs[frame % 6];
      armF = arms[frame % 6];
      armB = -arms[frame % 6];
      bob = frame % 3 === 1 ? -1 : 0;
      scarfWave = frame % 2 === 0 ? -1 : -2;
    } else if (anim === "interact") {
      lean = frame >= 1 && frame <= 2 ? 1 : 0;
      reach = frame >= 1 && frame <= 3;
      scarfWave = frame === 2 ? -1 : 0;
    } else if (anim === "victory") {
      armUp = true;
      bob = frame % 2 === 0 ? -2 : 0;
      scarfWave = frame % 2 === 0 ? -2 : 1;
    } else if (anim === "gameover") {
      slumped = true;
      bob = 1 + (frame >= 2 ? 1 : 0);
      scarfWave = -1;
      blink = frame >= 1;
    }

    const by = Math.round(bob);
    const ox = -7 + lean;
    const oy = -12 + by;

    // Backpack (behind body)
    px(ctx, ox + 1, oy + 9, 4, 8, C.pack);
    px(ctx, ox + 1, oy + 9, 3, 2, C.packHi);
    px(ctx, ox + 2, oy + 12, 2, 2, C.packStrap);
    px(ctx, ox + 4, oy + 10, 1, 6, C.packStrap);

    // Back leg
    const rl = Math.round(rightLeg);
    if (!slumped) {
      px(ctx, ox + 6 + rl, oy + 17, 3, 4, C.pantsSh);
      px(ctx, ox + 6 + rl, oy + 21, 4, 2, C.boot);
    } else {
      px(ctx, ox + 5, oy + 18, 4, 3, C.pantsSh);
      px(ctx, ox + 4, oy + 20, 4, 2, C.boot);
    }

    // Front leg
    const ll = Math.round(leftLeg);
    if (!slumped) {
      px(ctx, ox + 4 + ll, oy + 17, 3, 4, C.pants);
      px(ctx, ox + 4 + ll, oy + 21, 4, 2, C.boot);
      px(ctx, ox + 6 + ll, oy + 21, 2, 1, C.bootHi);
    } else {
      px(ctx, ox + 8, oy + 18, 4, 3, C.pants);
      px(ctx, ox + 9, oy + 20, 4, 2, C.boot);
    }

    // Torso / Jacket
    px(ctx, ox + 4, oy + 9, 6, 8, C.jacket);
    px(ctx, ox + 4, oy + 9, 2, 8, C.jacketSh);
    px(ctx, ox + 6, oy + 14, 4, 3, C.jacketDk);
    // Zipper line
    px(ctx, ox + 7, oy + 10, 1, 7, C.jacketSh);

    // Back arm
    if (armUp) {
      px(ctx, ox + 9, oy + 3, 2, 6, C.jacketSh);
      px(ctx, ox + 9, oy + 2, 2, 2, C.hand);
    } else if (!reach) {
      px(ctx, ox + 8 + Math.round(armB), oy + 10, 2, 5, C.jacketSh);
    }

    // Yellow Scarf + trailing tail
    px(ctx, ox + 3, oy + 8, 8, 2, C.scarf);
    px(ctx, ox + 3, oy + 9, 8, 1, C.scarfSh);
    px(ctx, ox + 1, oy + 9 + (scarfWave < 0 ? -1 : 0), 3, 2, C.scarf);
    px(ctx, ox + (scarfWave < -1 ? -1 : 0), oy + 10 + (scarfWave > 0 ? 1 : 0), 2, 2, C.scarfSh);

    // Head
    px(ctx, ox + 4, oy + 2, 7, 6, C.skin);
    px(ctx, ox + 4, oy + 6, 3, 2, C.skinSh);

    // Hair
    px(ctx, ox + 3, oy + 0, 8, 3, C.hair);
    px(ctx, ox + 3, oy + 2, 2, 5, C.hair);
    px(ctx, ox + 4, oy + 1, 4, 1, C.hairHi);
    px(ctx, ox + 9, oy + 2, 2, 2, C.hair);

    // Eyes
    if (!blink) {
      px(ctx, ox + 8, oy + 4, 1, 2, C.eye);
      px(ctx, ox + 10, oy + 4, 1, 2, C.eye);
    } else {
      px(ctx, ox + 8, oy + 5, 1, 1, C.eye);
      px(ctx, ox + 10, oy + 5, 1, 1, C.eye);
    }

    // Front arm
    if (armUp) {
      px(ctx, ox + 3, oy + 3, 2, 6, C.jacket);
      px(ctx, ox + 3, oy + 2, 2, 2, C.hand);
    } else if (reach) {
      px(ctx, ox + 8, oy + 9, 6, 2, C.jacket);
      px(ctx, ox + 13, oy + 9, 2, 2, C.hand);
    } else {
      px(ctx, ox + 5 + Math.round(armF), oy + 10, 2, 5, C.jacket);
      px(ctx, ox + 5 + Math.round(armF), oy + 14, 2, 2, C.hand);
    }

    // Victory sparkle around head
    if (anim === "victory" && frame % 2 === 0) {
      px(ctx, ox + 13, oy + 0, 1, 3, "#ffd166");
      px(ctx, ox + 12, oy + 1, 3, 1, "#ffd166");
      px(ctx, ox - 1, oy + 3, 1, 3, "#65d98b");
      px(ctx, ox - 2, oy + 4, 3, 1, "#65d98b");
    }

    ctx.restore();
  }

  return { drawFrame };
})();
