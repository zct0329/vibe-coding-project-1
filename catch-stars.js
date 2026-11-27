(() => {
  'use strict';

  const field = document.querySelector('#catch-field');
  const ctx = field.getContext('2d');
  const game = field.closest('.catch-game');
  const start = document.querySelector('#catch-start');
  const pause = document.querySelector('#catch-pause');
  const time = document.querySelector('#catch-time');
  const scoreLabel = document.querySelector('#catch-score');
  const livesLabel = document.querySelector('#catch-lives');
  const message = document.querySelector('#catch-message');
  const { width, height } = field;
  const duration = 60;
  const ship = { x: width / 2, y: height - 33, halfWidth: 20, halfHeight: 13 };
  const objects = [];
  const keys = new Set();
  let state = 'ready';
  let activeTouch = null;
  let score = 0;
  let lives = 3;
  let elapsed = 0;
  let nextDrop = .35;
  let dropCount = 0;
  let previous = 0;
  let frame = null;

  const backdrop = ctx.createLinearGradient(0, 0, 0, height);
  backdrop.addColorStop(0, '#071127');
  backdrop.addColorStop(1, '#162c4b');

  function updateReadouts() {
    const labels = [
      [time, `${Math.ceil(duration - elapsed)} 秒`],
      [scoreLabel, String(score)],
      [livesLabel, String(lives)]
    ];
    for (const [label, value] of labels) {
      if (label.textContent !== value) label.textContent = value;
    }
  }

  function drawObject(object) {
    const { x, y, radius, star } = object;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    if (star) {
      for (let point = 0; point < 10; point++) {
        const angle = point * Math.PI / 5 - Math.PI / 2;
        const length = point % 2 === 0 ? radius : radius * .47;
        ctx.lineTo(Math.cos(angle) * length, Math.sin(angle) * length);
      }
      ctx.closePath();
      ctx.fillStyle = '#ffdb74';
      ctx.fill();
    } else {
      ctx.arc(0, 0, radius, 0, 2 * Math.PI);
      ctx.fillStyle = '#b57477';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-3, -3, radius / 3, 0, 2 * Math.PI);
      ctx.arc(4, 4, radius / 4, 0, 2 * Math.PI);
      ctx.fillStyle = '#7e4958';
      ctx.fill();
    }
    ctx.restore();
  }

  function draw() {
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#6a87ae';
    for (let i = 0; i < 45; i++) {
      const x = (71 * i + 13) % width;
      const y = (53 * i * i + 27) % height;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
    for (const object of objects) drawObject(object);

    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(20, 12);
    ctx.lineTo(0, 7);
    ctx.lineTo(-20, 12);
    ctx.closePath();
    ctx.fillStyle = '#85e8ff';
    ctx.fill();
    ctx.fillStyle = '#0a3b64';
    ctx.fillRect(-3, -4, 6, 9);
    ctx.restore();
  }

  function moveShip(x) {
    ship.x = Math.max(ship.halfWidth, Math.min(width - ship.halfWidth, x));
  }

  function moveFromPointer(event) {
    const rect = field.getBoundingClientRect();
    const visibleWidth = field.clientWidth;
    if (!visibleWidth) return;
    const scale = rect.width / field.offsetWidth;
    const left = rect.left + field.clientLeft * scale;
    moveShip((event.clientX - left) * width / (visibleWidth * scale));
    draw();
  }

  function stopDrag() {
    const pointer = activeTouch;
    activeTouch = null;
    if (pointer !== null && field.hasPointerCapture(pointer)) field.releasePointerCapture(pointer);
  }

  function setState(next, text) {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    stopDrag();
    keys.clear();
    state = next;
    message.textContent = text;
    field.toggleAttribute('data-running', next === 'running');
    pause.disabled = next === 'ready' || next === 'ended';
    pause.textContent = next === 'paused' ? '继续' : '暂停';
    if (next !== 'ready') start.textContent = '重新开始';
    updateReadouts();
    draw();
    if (next === 'running') {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function begin() {
    objects.length = 0;
    score = 0;
    lives = 3;
    elapsed = 0;
    nextDrop = .35;
    dropCount = 0;
    ship.x = width / 2;
    setState('running', '收集星星，避开陨石。');
    field.focus({ preventScroll: true });
  }

  function spawn() {
    const star = dropCount < 2 || Math.random() < .63;
    const radius = star ? 13 : 15;
    dropCount += 1;
    objects.push({ star, radius, x: radius + Math.random() * (width - radius * 2), y: -radius });
  }

  function hitsShip({ x, y, radius }) {
    const dx = Math.max(0, Math.abs(x - ship.x) - ship.halfWidth + 4);
    const dy = Math.max(0, Math.abs(y - ship.y) - ship.halfHeight);
    return dx * dx + dy * dy <= radius * radius;
  }

  function tick(now) {
    frame = null;
    const delta = Math.max(0, (now - previous) / 1000);
    previous = now;
    elapsed = Math.min(duration, elapsed + delta);
    const movement = Math.min(delta, .05);
    const progress = elapsed / duration;
    const direction = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    if (direction && activeTouch === null) moveShip(ship.x + 320 * movement * direction);
    if (elapsed >= nextDrop && elapsed < duration) {
      spawn();
      nextDrop = elapsed + .85 - .47 * progress;
    }

    for (let i = objects.length - 1; i >= 0; i--) {
      const object = objects[i];
      object.y += (110 + 135 * progress) * movement;
      if (hitsShip(object)) {
        objects.splice(i, 1);
        if (object.star) score += 1;
        else lives -= 1;
        if (lives === 0) break;
      } else if (object.y - object.radius > height) {
        objects.splice(i, 1);
      }
    }

    if (lives === 0 || elapsed === duration) {
      const reason = lives === 0 ? '生命已用完' : '时间到';
      setState('ended', `${reason}，最终得分 ${score}。`);
      return;
    }
    updateReadouts();
    draw();
    frame = requestAnimationFrame(tick);
  }

  function handlePointer(event) {
    if (state !== 'running') return;
    if (event.pointerId === activeTouch || (event.pointerType === 'mouse' && activeTouch === null)) {
      moveFromPointer(event);
    }
  }

  field.addEventListener('pointerenter', handlePointer);
  field.addEventListener('pointermove', handlePointer);
  field.addEventListener('pointerdown', (event) => {
    if (state !== 'running' || activeTouch !== null) return;
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    activeTouch = event.pointerId;
    field.setPointerCapture(activeTouch);
    moveFromPointer(event);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    field.addEventListener(name, (event) => {
      if (event.pointerId === activeTouch) stopDrag();
    });
  }

  game.addEventListener('keydown', (event) => {
    if (state !== 'running' || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    keys.add(event.key);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key));
  window.addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'running') setState('paused', '已暂停，点「继续」返回游戏。');
  });
  start.addEventListener('click', begin);
  pause.addEventListener('click', () => {
    if (state === 'running') setState('paused', '已暂停。');
    else if (state === 'paused') {
      setState('running', '收集星星，避开陨石。');
      field.focus({ preventScroll: true });
    }
  });

  draw();
})();
