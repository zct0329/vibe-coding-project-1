(() => {
  const field = document.querySelector("#star-field");
  const game = field.closest(".star-game");
  const paint = field.getContext("2d");
  const start = document.querySelector("#star-start");
  const pause = document.querySelector("#star-pause");
  const message = document.querySelector("#star-message");
  const timeLabel = document.querySelector("#star-time");
  const scoreLabel = document.querySelector("#star-score");
  const livesLabel = document.querySelector("#star-lives");
  const bestLabel = document.querySelector("#star-best");
  if (!paint) {
    start.disabled = true;
    message.textContent = "当前浏览器无法运行这个游戏。";
    return;
  }

  const width = field.width;
  const height = field.height;
  const sky = paint.createLinearGradient(0, 0, width, height);
  sky.addColorStop(0, "#142554");
  sky.addColorStop(.55, "#090f25");
  sky.addColorStop(1, "#111d40");
  const duration = 60;
  const bossArrival = 43;
  const bossWarning = 39;
  const popupLifetime = .65;
  const storageKey = "xing-gui-tu-wei-best";
  const keys = new Set();
  const player = { x: width / 2, y: height - 42, shield: 0 };
  const enemies = [];
  const beams = [];
  const threats = [];
  const bursts = [];
  const scorePopups = [];
  const formations = [
    [-66, -33, 0, 33, 66],
    [-42, 0, 42],
    [-72, -36, 36, 72],
  ];
  const stars = Array.from({ length: 46 }, (_, index) => ({
    x: (index * 97 + 11) % width,
    y: (index * 137 + 23) % height,
    size: index % 7 === 0 ? 2 : 1,
  }));
  const directions = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  };

  let phase = "ready";
  let frame = null;
  let lastTime = null;
  let elapsed = 0;
  let score = 0;
  let lives = 3;
  let best = 0;
  let nextWave = .7;
  let nextBeam = 0;
  let wave = 0;
  let boss = null;
  let outcome = "";
  try {
    const stored = Number(localStorage.getItem(storageKey));
    if (Number.isSafeInteger(stored) && stored > 0) best = stored;
  } catch {
    // Some preview browsers disable storage for local files.
  }

  function setText(element, value) {
    const text = String(value);
    if (element.textContent !== text) element.textContent = text;
  }

  function showStats() {
    setText(timeLabel, `${Math.ceil(duration - elapsed)} 秒`);
    setText(scoreLabel, score);
    setText(livesLabel, lives);
    setText(bestLabel, best);
  }

  function locate(x, y) {
    player.x = Math.max(17, Math.min(width - 17, x));
    player.y = Math.max(23, Math.min(height - 22, y));
  }

  function follow(event) {
    const bounds = field.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = (event.clientX - bounds.left) * width / bounds.width;
    const y = (event.clientY - bounds.top) * height / bounds.height;
    locate(x, y - (event.pointerType === "mouse" ? 0 : 28));
  }

  function polygon(points, color) {
    paint.beginPath();
    points.forEach(([x, y], index) => {
      if (index === 0) paint.moveTo(x, y);
      else paint.lineTo(x, y);
    });
    paint.closePath();
    paint.fillStyle = color;
    paint.fill();
  }

  function drawPlayer() {
    const { x, y, shield } = player;
    if (shield > 0 && Math.floor(elapsed * 18) % 2) paint.globalAlpha = .48;
    polygon([[x - 6, y + 8], [x, y + 22 + Math.sin(elapsed * 38) * 3], [x + 6, y + 8]], "#3d85ff");
    polygon([[x, y - 17], [x + 6, y - 3], [x + 16, y + 7], [x + 16, y + 11],
      [x + 5, y + 8], [x, y + 11], [x - 5, y + 8], [x - 16, y + 11],
      [x - 16, y + 7], [x - 6, y - 3]], "#80e9ff");
    polygon([[x, y - 10], [x + 4, y + 1], [x, y + 5], [x - 4, y + 1]], "#183f76");
    paint.globalAlpha = 1;
  }

  function drawEnemies() {
    for (const enemy of enemies) {
      const { x, y, elite } = enemy;
      const color = enemy.flashUntil > elapsed ? "#fff6ec" : elite ? "#ffc58d" : "#ff798e";
      polygon([[x, y + 12], [x - 14, y + 1], [x - 12, y - 9], [x - 5, y - 4],
        [x + 5, y - 4], [x + 12, y - 9], [x + 14, y + 1]], color);
      paint.fillStyle = "#362246";
      paint.fillRect(x - 3, y - 5, 6, 9);
    }
    if (!boss) return;
    const { x, y, hp, maxHp } = boss;
    const color = boss.flashUntil > elapsed ? "#fff0ff" : "#dd8cff";
    polygon([[x - 58, y + 11], [x - 45, y - 16], [x - 24, y - 9], [x - 14, y - 21],
      [x + 14, y - 21], [x + 24, y - 9], [x + 45, y - 16], [x + 58, y + 11],
      [x + 33, y + 18], [x + 11, y + 13], [x, y + 21], [x - 11, y + 13], [x - 33, y + 18]], color);
    paint.fillStyle = "#fff0ff";
    paint.fillRect(x - 9, y - 6, 18, 12);
    paint.fillStyle = "#442956";
    paint.fillRect(24, 22, width - 48, 7);
    paint.fillStyle = "#dd8cff";
    paint.fillRect(24, 22, (width - 48) * hp / maxHp, 7);
  }

  function drawFeedback() {
    paint.font = "bold 14px system-ui, sans-serif";
    paint.textAlign = "center";
    paint.textBaseline = "middle";
    for (const popup of scorePopups) {
      const fraction = (elapsed - popup.since) / popupLifetime;
      const x = Math.max(27, Math.min(width - 27, popup.x));
      const y = Math.max(17, popup.y - 18 - fraction * 22);
      paint.globalAlpha = Math.min(1, (1 - fraction) * 3);
      paint.lineWidth = 3;
      paint.strokeStyle = "#071127";
      paint.fillStyle = popup.points > 100 ? "#ffdb9e" : "#b5f7ff";
      paint.strokeText(`+${popup.points}`, x, y);
      paint.fillText(`+${popup.points}`, x, y);
    }
    paint.globalAlpha = 1;
    if (phase === "running" && elapsed >= bossWarning && elapsed < bossArrival) {
      paint.fillStyle = "#302251";
      paint.fillRect(56, 15, width - 112, 30);
      paint.fillStyle = "#ffe0a3";
      paint.fillText("首领正在接近", width / 2, 30);
    }
  }

  function draw() {
    paint.fillStyle = sky;
    paint.fillRect(0, 0, width, height);
    for (const star of stars) {
      paint.fillStyle = star.size === 2 ? "#7494c3" : "#344e79";
      const y = (star.y + elapsed * (22 + star.size * 17)) % height;
      paint.fillRect(star.x, y, star.size, star.size + 1);
    }
    drawEnemies();
    paint.fillStyle = "#92f5ff";
    for (const beam of beams) paint.fillRect(beam.x - 2, beam.y - 7, 4, 14);
    for (const threat of threats) {
      paint.fillStyle = threat.large ? "#ffd09c" : "#ff9ba8";
      paint.beginPath();
      paint.arc(threat.x, threat.y, threat.radius, 0, Math.PI * 2);
      paint.fill();
    }
    for (const burst of bursts) {
      paint.globalAlpha = Math.min(1, burst.life * 2.5);
      paint.fillStyle = burst.color;
      paint.fillRect(burst.x - 1, burst.y - 1, 3, 3);
    }
    paint.globalAlpha = 1;
    if (lives > 0) drawPlayer();
    drawFeedback();

    if (phase === "running") return;
    const overlay = { ready: "准备起飞", paused: "已暂停", ended: outcome };
    paint.fillStyle = "#071127ad";
    const centered = height / 2;
    const ended = phase === "ended";
    paint.fillRect(0, centered - (ended ? 46 : 29), width, ended ? 92 : 58);
    paint.fillStyle = "#edf5ff";
    paint.font = "bold 24px system-ui, sans-serif";
    paint.textAlign = "center";
    paint.textBaseline = "middle";
    paint.fillText(overlay[phase], width / 2, centered - (ended ? 14 : 0));
    if (ended) {
      paint.fillStyle = "#b5f7ff";
      paint.font = "bold 15px system-ui, sans-serif";
      paint.fillText(`本局 ${score} 分 · 最高 ${best} 分`, width / 2, centered + 19);
    }
  }

  function explode(x, y, color, count) {
    for (let index = 0; index < count; index += 1) {
      const angle = index * Math.PI * 2 / count;
      const speed = 34 + Math.random() * 82;
      bursts.push({ x, y, color, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .48 });
    }
  }

  function spawnWave() {
    const offsets = formations[wave % formations.length];
    const center = 93 + (wave * 59) % (width - 186);
    offsets.forEach((offset, index) => {
      const elite = elapsed >= 20 && index === Math.floor(offsets.length / 2);
      enemies.push({
        x: center + offset, baseX: center + offset, y: -28 - Math.abs(offset) * .45,
        hp: elite ? 3 : 1, elite, drift: elapsed >= 10 ? 17 : 7,
        nextFire: elapsed + 1.45 + index * .22,
      });
    });
    wave += 1;
    nextWave = elapsed + (3.3 - elapsed * .024);
  }

  function spawnBoss() {
    boss = { x: width / 2, y: -35, hp: 66, maxHp: 66, nextFire: elapsed + 1.7 };
    message.textContent = "首领出现！紫色血条清空即可通关。";
  }

  function fireAtPlayer(x, y, spread = 0) {
    const angle = Math.atan2(Math.max(40, player.y - y), player.x - x);
    const count = spread ? 5 : 1;
    const speed = spread ? 151 : 103 + elapsed * 1.5;
    for (let index = 0; index < count; index += 1) {
      const heading = angle + (index - (count - 1) / 2) * spread;
      threats.push({
        x, y, vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed,
        radius: spread ? 4 : 3, large: Boolean(spread),
      });
    }
  }

  function advanceEnemies(step) {
    if (elapsed < bossArrival && elapsed >= nextWave) spawnWave();
    if (elapsed >= bossArrival && !boss) spawnBoss();
    for (let index = enemies.length - 1; index >= 0; index -= 1) {
      const enemy = enemies[index];
      enemy.y += (56 + elapsed * 1.4) * step;
      enemy.x = enemy.baseX + Math.sin(elapsed * 1.6 + enemy.baseX * .03) * enemy.drift;
      if (enemy.y > height + 16) {
        enemies.splice(index, 1);
      } else if (elapsed >= 7 && enemy.y > 35 && enemy.y < player.y - 30 && elapsed >= enemy.nextFire) {
        fireAtPlayer(enemy.x, enemy.y + 11);
        enemy.nextFire = elapsed + (enemy.elite ? 1.15 : 2.1);
      }
    }
    if (!boss) return;
    boss.y = Math.min(82, boss.y + 94 * step);
    boss.x = width / 2 + Math.sin((elapsed - bossArrival) * 1.18) * 91;
    if (elapsed >= boss.nextFire) {
      fireAtPlayer(boss.x, boss.y + 22, .23);
      boss.nextFire = elapsed + Math.max(.52, .92 - (elapsed - bossArrival) * .023);
    }
  }

  function firePlayer() {
    if (elapsed < nextBeam) return;
    const offsets = elapsed >= 31 ? [-10, 0, 10] : elapsed >= 15 ? [-6, 6] : [0];
    for (const offset of offsets) beams.push({ x: player.x + offset, y: player.y - 17, vx: offset * 4 });
    nextBeam = elapsed + .18;
  }

  function advanceBeams(step) {
    for (let index = beams.length - 1; index >= 0; index -= 1) {
      const beam = beams[index];
      beam.x += beam.vx * step;
      beam.y -= 350 * step;
      const hit = enemies.findIndex(enemy => Math.abs(beam.x - enemy.x) < 15 && Math.abs(beam.y - enemy.y) < 13);
      if (hit !== -1) {
        const enemy = enemies[hit];
        beams.splice(index, 1);
        enemy.hp -= 1;
        enemy.flashUntil = elapsed + .09;
        if (enemy.hp === 0) {
          const points = enemy.elite ? 300 : 100;
          score += points;
          scorePopups.push({ x: enemy.x, y: enemy.y, points, since: elapsed });
          explode(enemy.x, enemy.y, enemy.elite ? "#ffc58d" : "#ff798e", 9);
          enemies.splice(hit, 1);
        }
      } else if (boss && Math.abs(beam.x - boss.x) < 58 && Math.abs(beam.y - boss.y) < 21) {
        beams.splice(index, 1);
        boss.hp -= 1;
        boss.flashUntil = elapsed + .09;
        if (boss.hp === 0) {
          explode(boss.x, boss.y, "#f1bfff", 25);
          boss = null;
          score += 2000 + Math.floor(duration - elapsed) * 20 + lives * 300;
          finish("首领击破");
          return;
        }
      } else if (beam.y < -10 || beam.x < -5 || beam.x > width + 5) {
        beams.splice(index, 1);
      }
    }
  }

  function hurt() {
    if (player.shield > 0) return;
    player.shield = 1.35;
    lives -= 1;
    explode(player.x, player.y, "#9aefff", 12);
    if (lives === 0) finish("战机坠落");
  }

  function advanceThreats(step) {
    player.shield = Math.max(0, player.shield - step);
    for (let index = threats.length - 1; index >= 0; index -= 1) {
      const threat = threats[index];
      threat.x += threat.vx * step;
      threat.y += threat.vy * step;
      if (Math.hypot(threat.x - player.x, threat.y - player.y) < 9 + threat.radius) {
        threats.splice(index, 1);
        hurt();
        if (phase !== "running") return;
      } else if (threat.x < -10 || threat.x > width + 10 || threat.y > height + 10) {
        threats.splice(index, 1);
      }
    }
    const hit = enemies.findIndex(enemy => Math.abs(enemy.x - player.x) < 21 && Math.abs(enemy.y - player.y) < 18);
    if (hit !== -1) {
      const [enemy] = enemies.splice(hit, 1);
      explode(enemy.x, enemy.y, "#ff798e", 8);
      hurt();
    }
    if (phase === "running" && boss && Math.abs(boss.x - player.x) < 59 && Math.abs(boss.y - player.y) < 26) hurt();
  }

  function advance(step) {
    const wasBeforeWarning = elapsed < bossWarning;
    elapsed = Math.min(duration, elapsed + step);
    if (elapsed >= duration - 1e-8) {
      elapsed = duration;
      finish("时间到");
      return;
    }
    if (wasBeforeWarning && elapsed >= bossWarning) message.textContent = "首领正在接近，准备躲避扇形弹幕。";
    while (scorePopups.length && elapsed - scorePopups[0].since >= popupLifetime) scorePopups.shift();
    let horizontal = 0;
    let vertical = 0;
    for (const key of keys) {
      horizontal += directions[key][0];
      vertical += directions[key][1];
    }
    const distance = 265 * step / Math.max(1, Math.hypot(horizontal, vertical));
    locate(player.x + horizontal * distance, player.y + vertical * distance);
    advanceEnemies(step);
    firePlayer();
    advanceBeams(step);
    if (phase !== "running") return;
    advanceThreats(step);
    for (let index = bursts.length - 1; index >= 0; index -= 1) {
      const burst = bursts[index];
      burst.x += burst.vx * step;
      burst.y += burst.vy * step;
      burst.life -= step;
      if (burst.life <= 0) bursts.splice(index, 1);
    }
  }

  function tick(now) {
    frame = null;
    if (phase !== "running") return;
    const delta = lastTime === null ? 0 : Math.min((now - lastTime) / 1000, .10);
    lastTime = now;
    const count = Math.max(1, Math.ceil(delta * 120));
    for (let index = 0; index < count && phase === "running"; index += 1) advance(delta / count);
    showStats();
    draw();
    if (phase === "running") frame = requestAnimationFrame(tick);
  }

  function stopFrame() {
    cancelAnimationFrame(frame);
    frame = null;
    lastTime = null;
    keys.clear();
    field.removeAttribute("data-running");
  }

  function resume() {
    phase = "running";
    field.dataset.running = "";
    pause.textContent = "暂停";
    pause.disabled = false;
    if (boss) message.textContent = "首领战进行中。";
    else if (elapsed >= bossWarning) message.textContent = "首领正在接近，准备躲避扇形弹幕。";
    else message.textContent = "行动开始。";
    field.focus({ preventScroll: true });
    frame = requestAnimationFrame(tick);
  }

  function begin() {
    stopFrame();
    enemies.length = beams.length = threats.length = bursts.length = scorePopups.length = 0;
    boss = null;
    wave = score = elapsed = nextBeam = 0;
    nextWave = .7;
    lives = 3;
    player.shield = 0;
    locate(width / 2, height - 42);
    start.textContent = "重新开始";
    showStats();
    resume();
    draw();
  }

  function finish(result) {
    phase = "ended";
    outcome = result;
    stopFrame();
    if (score > best) {
      best = score;
      try { localStorage.setItem(storageKey, String(best)); } catch { /* 当前环境无法持久保存。 */ }
    }
    start.textContent = "再玩一次";
    pause.disabled = true;
    message.textContent = `${result}。本局 ${score} 分，最高 ${best} 分。`;
    showStats();
  }

  function togglePause() {
    if (phase === "running") {
      phase = "paused";
      stopFrame();
      pause.textContent = "继续游戏";
      message.textContent = "已暂停。点「继续游戏」接着玩。";
      draw();
    } else if (phase === "paused") {
      resume();
    }
  }

  game.addEventListener("keydown", event => {
    if (phase !== "running" || !Object.hasOwn(directions, event.key)) return;
    event.preventDefault();
    keys.add(event.key);
  });
  window.addEventListener("keyup", event => keys.delete(event.key));
  window.addEventListener("blur", () => keys.clear());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && phase === "running") togglePause();
  });

  field.addEventListener("pointerdown", event => {
    if (phase !== "running" || !event.isPrimary || event.button !== 0) return;
    if (event.pointerType !== "mouse") field.setPointerCapture(event.pointerId);
    follow(event);
  });
  field.addEventListener("pointerenter", event => {
    if (phase !== "running" || !event.isPrimary || event.pointerType !== "mouse") return;
    follow(event);
    draw();
  });
  field.addEventListener("pointermove", event => {
    if (phase !== "running" || !event.isPrimary) return;
    if (event.pointerType === "mouse" || field.hasPointerCapture(event.pointerId)) follow(event);
  });
  start.addEventListener("click", begin);
  pause.addEventListener("click", togglePause);
  showStats();
  draw();
})();
