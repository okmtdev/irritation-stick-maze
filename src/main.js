(function () {
  'use strict';

  // ============================================================
  //  Configuration
  // ============================================================
  var STAGES = [
    { name: 'かんたん', cols: 8, rows: 6, bugs: 0, bugSpeed: 0, extraWalls: 2 },
    { name: 'ふつう', cols: 12, rows: 8, bugs: 1, bugSpeed: 1.0, extraWalls: 4 },
    { name: 'むずかしい', cols: 16, rows: 11, bugs: 2, bugSpeed: 1.6, extraWalls: 5 },
    { name: 'えくすとら', cols: 20, rows: 14, bugs: 3, bugSpeed: 1.9, extraWalls: 7 },
  ];

  var TIME_LIMIT = 60;
  var INVINCIBLE_MS = 1200;
  var PLAYER_R = 0.32;
  var BUG_R = 0.28;
  var TRAIL_MAX = 50;

  // ============================================================
  //  State
  // ============================================================
  var canvas, ctx;
  var currentStage = 0;
  var maze, mazeW, mazeH, cellSize;
  var startCell, goalCell;
  var player, hearts, invincibleUntil, frozen, trail;
  var bugs, appleCell, appleCollected;
  var timerStart, timeLeft, running, rafId, lastFrame;
  var mouseTarget = null;
  var clearedStages;

  // ============================================================
  //  Init
  // ============================================================
  document.addEventListener('DOMContentLoaded', function () {
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');
    loadProgress();
    updateTitle();
    bindEvents();
  });

  // ============================================================
  //  LocalStorage
  // ============================================================
  function loadProgress() {
    try {
      clearedStages = new Set(JSON.parse(localStorage.getItem('maze_cleared') || '[]'));
    } catch (e) {
      clearedStages = new Set();
    }
  }

  function saveProgress() {
    localStorage.setItem('maze_cleared', JSON.stringify(Array.from(clearedStages)));
  }

  // ============================================================
  //  Screen helpers
  // ============================================================
  function showScreen(id) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.remove('active');
    document.getElementById(id).classList.add('active');
  }

  function hideOverlays() {
    var ids = ['pause-overlay', 'gameover-overlay', 'clear-overlay'];
    ids.forEach(function (id) { document.getElementById(id).classList.add('hidden'); });
  }

  function showOverlay(id) {
    document.getElementById(id).classList.remove('hidden');
  }

  // ============================================================
  //  Title screen
  // ============================================================
  function updateTitle() {
    for (var i = 0; i < 4; i++) {
      document.getElementById('clear-' + i).style.display = clearedStages.has(i) ? '' : 'none';
    }
    var extraBtn = document.getElementById('extra-btn');
    var lock = document.getElementById('lock-3');
    if (clearedStages.has(2)) {
      extraBtn.classList.remove('locked');
      lock.style.display = 'none';
    } else {
      extraBtn.classList.add('locked');
      lock.style.display = '';
    }
  }

  // ============================================================
  //  Events
  // ============================================================
  function bindEvents() {
    var btns = document.querySelectorAll('.stage-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        var s = parseInt(this.dataset.stage);
        if (s === 3 && !clearedStages.has(2)) return;
        startGame(s);
      });
    }

    document.getElementById('pause-btn').addEventListener('click', pauseGame);
    document.getElementById('resume-btn').addEventListener('click', resumeGame);
    document.getElementById('quit-btn').addEventListener('click', quitToTitle);
    document.getElementById('retry-btn').addEventListener('click', function () {
      hideOverlays();
      startGame(currentStage);
    });
    document.getElementById('gameover-title-btn').addEventListener('click', quitToTitle);
    document.getElementById('next-stage-btn').addEventListener('click', function () {
      hideOverlays();
      var next = currentStage + 1;
      if (next < 4 && (next !== 3 || clearedStages.has(2))) startGame(next);
      else quitToTitle();
    });
    document.getElementById('clear-title-btn').addEventListener('click', quitToTitle);

    // Pointer
    canvas.addEventListener('mousemove', onMouse);
    canvas.addEventListener('mousedown', onMouse);
    canvas.addEventListener('touchmove', onTouch, { passive: false });
    canvas.addEventListener('touchstart', onTouch, { passive: false });
    canvas.addEventListener('mouseleave', function () { mouseTarget = null; });
    canvas.addEventListener('touchend', function () { mouseTarget = null; });
    canvas.addEventListener('touchcancel', function () { mouseTarget = null; });

    window.addEventListener('resize', function () {
      if (running) { sizeMaze(); render(); }
    });
  }

  function onMouse(e) {
    if (!running) return;
    var r = canvas.getBoundingClientRect();
    mouseTarget = { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onTouch(e) {
    e.preventDefault();
    if (!running || !e.touches.length) return;
    var r = canvas.getBoundingClientRect();
    mouseTarget = { x: e.touches[0].clientX - r.left, y: e.touches[0].clientY - r.top };
  }

  // ============================================================
  //  Maze generation  (recursive backtracker)
  // ============================================================
  function generateMaze(cols, rows, extra) {
    var w = 2 * cols + 1;
    var h = 2 * rows + 1;
    var grid = [];
    var y, x;
    for (y = 0; y < h; y++) {
      grid[y] = [];
      for (x = 0; x < w; x++) grid[y][x] = 0;
    }

    var visited = [];
    for (y = 0; y < rows; y++) {
      visited[y] = [];
      for (x = 0; x < cols; x++) visited[y][x] = false;
    }

    visited[0][0] = true;
    grid[1][1] = 1;
    var stack = [[0, 0]];

    while (stack.length) {
      var cur = stack[stack.length - 1];
      var cx = cur[0], cy = cur[1];
      var nb = [];
      if (cx > 0 && !visited[cy][cx - 1]) nb.push([cx - 1, cy]);
      if (cx < cols - 1 && !visited[cy][cx + 1]) nb.push([cx + 1, cy]);
      if (cy > 0 && !visited[cy - 1][cx]) nb.push([cx, cy - 1]);
      if (cy < rows - 1 && !visited[cy + 1][cx]) nb.push([cx, cy + 1]);

      if (nb.length) {
        var pick = nb[Math.floor(Math.random() * nb.length)];
        var nx = pick[0], ny = pick[1];
        grid[cy + ny + 1][cx + nx + 1] = 1;   // remove wall
        grid[2 * ny + 1][2 * nx + 1] = 1;     // open cell
        visited[ny][nx] = true;
        stack.push([nx, ny]);
      } else {
        stack.pop();
      }
    }

    // Extra openings for alternate routes
    var opened = 0;
    for (var i = 0; i < extra * 30 && opened < extra; i++) {
      var ry = 2 + Math.floor(Math.random() * (h - 4));
      var rx = 2 + Math.floor(Math.random() * (w - 4));
      if (grid[ry][rx] === 0) {
        var hN = grid[ry][rx - 1] === 1 && grid[ry][rx + 1] === 1;
        var vN = grid[ry - 1] && grid[ry - 1][rx] === 1 && grid[ry + 1] && grid[ry + 1][rx] === 1;
        if ((hN && !vN) || (vN && !hN)) {
          grid[ry][rx] = 1;
          opened++;
        }
      }
    }

    return { grid: grid, w: w, h: h };
  }

  // ============================================================
  //  Canvas sizing
  // ============================================================
  function sizeMaze() {
    var wrap = document.getElementById('canvas-wrapper');
    var maxW = wrap.clientWidth - 16;
    var maxH = wrap.clientHeight - 16;
    cellSize = Math.floor(Math.min(maxW / mazeW, maxH / mazeH));
    if (cellSize < 6) cellSize = 6;
    canvas.width = mazeW * cellSize;
    canvas.height = mazeH * cellSize;
  }

  // ============================================================
  //  BFS
  // ============================================================
  function bfs(sx, sy, gx, gy, blocked) {
    if (sx === gx && sy === gy) return true;
    var vis = [];
    for (var y = 0; y < mazeH; y++) {
      vis[y] = [];
      for (var x = 0; x < mazeW; x++) vis[y][x] = false;
    }
    vis[sy][sx] = true;
    if (blocked) {
      for (var i = 0; i < blocked.length; i++) vis[blocked[i].y][blocked[i].x] = true;
    }
    var q = [[sx, sy]], head = 0;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < q.length) {
      var c = q[head++];
      for (var d = 0; d < 4; d++) {
        var nx = c[0] + dirs[d][0], ny = c[1] + dirs[d][1];
        if (nx < 0 || nx >= mazeW || ny < 0 || ny >= mazeH) continue;
        if (vis[ny][nx] || maze[ny][nx] === 0) continue;
        if (nx === gx && ny === gy) return true;
        vis[ny][nx] = true;
        q.push([nx, ny]);
      }
    }
    return false;
  }

  // ============================================================
  //  Bugs
  // ============================================================
  function randomDir(cx, cy) {
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    var valid = [];
    for (var i = 0; i < 4; i++) {
      var nx = cx + dirs[i][0], ny = cy + dirs[i][1];
      if (nx >= 0 && nx < mazeW && ny >= 0 && ny < mazeH && maze[ny][nx] === 1) valid.push(dirs[i]);
    }
    return valid.length ? valid[Math.floor(Math.random() * valid.length)] : [0, 0];
  }

  function createBugs(count, speed) {
    var result = [];
    for (var b = 0; b < count; b++) {
      var bx, by, att = 0;
      do {
        bx = 1 + Math.floor(Math.random() * (mazeW - 2));
        by = 1 + Math.floor(Math.random() * (mazeH - 2));
        att++;
      } while (
        (maze[by][bx] !== 1 ||
          Math.abs(bx - startCell.x) + Math.abs(by - startCell.y) < 6 ||
          result.some(function (o) { return o.cellX === bx && o.cellY === by; })) &&
        att < 500
      );
      if (att >= 500) continue;
      result.push({
        x: (bx + 0.5) * cellSize,
        y: (by + 0.5) * cellSize,
        cellX: bx, cellY: by,
        dir: randomDir(bx, by),
        speed: speed,
        timer: 0,
      });
    }
    return result;
  }

  function updateBugs(dt) {
    for (var i = 0; i < bugs.length; i++) {
      var bug = bugs[i];
      bug.timer += dt;
      var interval = 1.0 / Math.max(bug.speed, 0.01);
      if (bug.timer < interval) continue;
      bug.timer -= interval;

      var dx = bug.dir[0], dy = bug.dir[1];
      var nx = bug.cellX + dx, ny = bug.cellY + dy;

      var pcx = Math.floor(player.x / cellSize);
      var pcy = Math.floor(player.y / cellSize);
      if (pcx < 0) pcx = 0; if (pcx >= mazeW) pcx = mazeW - 1;
      if (pcy < 0) pcy = 0; if (pcy >= mazeH) pcy = mazeH - 1;

      var canMove = nx >= 0 && nx < mazeW && ny >= 0 && ny < mazeH && maze[ny][nx] === 1;
      var shouldMove = canMove;

      if (canMove) {
        // Anti-trap: ensure player can still reach goal
        var blocked = [{ x: nx, y: ny }];
        for (var j = 0; j < bugs.length; j++) {
          if (j !== i) blocked.push({ x: bugs[j].cellX, y: bugs[j].cellY });
        }
        if (!bfs(pcx, pcy, goalCell.x, goalCell.y, blocked)) shouldMove = false;
      }

      if (shouldMove) {
        bug.cellX = nx;
        bug.cellY = ny;
        bug.x = (nx + 0.5) * cellSize;
        bug.y = (ny + 0.5) * cellSize;
        if (Math.random() < 0.3) {
          bug.dir = randomDir(nx, ny);
        } else {
          var fx = nx + dx, fy = ny + dy;
          if (!(fx >= 0 && fx < mazeW && fy >= 0 && fy < mazeH && maze[fy][fx] === 1)) {
            bug.dir = randomDir(nx, ny);
          }
        }
      } else {
        bug.dir = randomDir(bug.cellX, bug.cellY);
      }
    }
  }

  // ============================================================
  //  Apple placement
  // ============================================================
  function placeApple() {
    var cands = [];
    for (var y = 1; y < mazeH - 1; y++) {
      for (var x = 1; x < mazeW - 1; x++) {
        if (maze[y][x] !== 1) continue;
        if (x === startCell.x && y === startCell.y) continue;
        if (x === goalCell.x && y === goalCell.y) continue;
        var ds = Math.abs(x - startCell.x) + Math.abs(y - startCell.y);
        var dg = Math.abs(x - goalCell.x) + Math.abs(y - goalCell.y);
        if (ds > 4 && dg > 3) cands.push({ x: x, y: y });
      }
    }
    return cands.length ? cands[Math.floor(Math.random() * cands.length)] : null;
  }

  // ============================================================
  //  Wall collision
  // ============================================================
  function isOnWall(px, py) {
    var r = cellSize * PLAYER_R * 0.7;
    var checks = [
      [px - r, py - r], [px + r, py - r],
      [px - r, py + r], [px + r, py + r],
      [px, py - r], [px, py + r],
      [px - r, py], [px + r, py],
    ];
    for (var i = 0; i < checks.length; i++) {
      var gx = Math.floor(checks[i][0] / cellSize);
      var gy = Math.floor(checks[i][1] / cellSize);
      if (gx < 0 || gx >= mazeW || gy < 0 || gy >= mazeH) return true;
      if (maze[gy][gx] === 0) return true;
    }
    return false;
  }

  // ============================================================
  //  Damage
  // ============================================================
  function takeDamage(now) {
    if (now < invincibleUntil) return;
    hearts--;
    updateHearts();

    canvas.classList.add('shake');
    setTimeout(function () { canvas.classList.remove('shake'); }, 400);

    if (hearts <= 0) {
      gameOver('ハートが　なくなった！');
      return;
    }

    var rollback = Math.min(12, trail.length - 1);
    if (rollback > 0) {
      var t = trail[trail.length - 1 - rollback];
      player.x = t.x;
      player.y = t.y;
      trail = trail.slice(0, trail.length - rollback);
    } else {
      player.x = (startCell.x + 0.5) * cellSize;
      player.y = (startCell.y + 0.5) * cellSize;
      trail = [{ x: player.x, y: player.y }];
    }

    invincibleUntil = now + INVINCIBLE_MS;
    frozen = true;
    mouseTarget = null;
  }

  // ============================================================
  //  HUD
  // ============================================================
  function updateHearts() {
    var el = document.getElementById('hearts');
    var s = '';
    for (var i = 0; i < 3; i++) {
      s += i < hearts
        ? '<span style="font-size:1.4em">❤️</span>'
        : '<span style="font-size:1.4em;opacity:0.3">🤍</span>';
    }
    el.innerHTML = s;
  }

  function updateTimer() {
    var el = document.getElementById('timer');
    var sec = Math.ceil(timeLeft);
    el.textContent = sec;
    el.style.color = sec <= 10 ? '#d32f2f' : '#5a3e1b';
    el.style.fontWeight = sec <= 10 ? '900' : 'bold';
  }

  // ============================================================
  //  Start Game
  // ============================================================
  function startGame(stage) {
    currentStage = stage;
    var cfg = STAGES[stage];
    hideOverlays();
    showScreen('game-screen');

    var m = generateMaze(cfg.cols, cfg.rows, cfg.extraWalls);
    maze = m.grid;
    mazeW = m.w;
    mazeH = m.h;

    startCell = { x: 1, y: 1 };
    goalCell = { x: mazeW - 2, y: mazeH - 2 };

    sizeMaze();

    player = { x: (startCell.x + 0.5) * cellSize, y: (startCell.y + 0.5) * cellSize };
    hearts = 3;
    invincibleUntil = 0;
    frozen = false;
    trail = [{ x: player.x, y: player.y }];
    mouseTarget = null;

    appleCell = placeApple();
    appleCollected = false;

    bugs = createBugs(cfg.bugs, cfg.bugSpeed);

    timerStart = performance.now();
    timeLeft = TIME_LIMIT;

    updateHearts();
    updateTimer();

    var hints = [
      'かべに　さわらないように　ゴールしよう！',
      'むしに　きをつけて！',
      'むしが　はやくて　おおいよ！',
      'さいごの　ちょうせん！　がんばれ！',
    ];
    document.getElementById('game-hint').textContent = hints[stage];

    running = true;
    lastFrame = performance.now();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(gameLoop);
  }

  // ============================================================
  //  Game Loop
  // ============================================================
  function gameLoop(ts) {
    if (!running) return;
    var dt = Math.min((ts - lastFrame) / 1000, 0.1);
    lastFrame = ts;
    update(dt, ts);
    render();
    rafId = requestAnimationFrame(gameLoop);
  }

  // ============================================================
  //  Update
  // ============================================================
  function update(dt, now) {
    // Timer
    var elapsed = (now - timerStart) / 1000;
    timeLeft = Math.max(0, TIME_LIMIT - elapsed);
    updateTimer();
    if (timeLeft <= 0) { gameOver('じかんぎれ！'); return; }

    // Invincibility
    var isInv = now < invincibleUntil;
    if (isInv) {
      frozen = true;
    } else if (frozen) {
      frozen = false;
    }

    // Player movement
    if (mouseTarget && !frozen) {
      var speed = cellSize * 5.5;
      var dx = mouseTarget.x - player.x;
      var dy = mouseTarget.y - player.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1) {
        var move = Math.min(dist, speed * dt);
        var nx = player.x + (dx / dist) * move;
        var ny = player.y + (dy / dist) * move;

        // Check wall collision along path
        var steps = Math.ceil(move / (cellSize * 0.25)) + 1;
        var hitWall = false;
        for (var s = 1; s <= steps; s++) {
          var t = s / steps;
          if (isOnWall(player.x + (nx - player.x) * t, player.y + (ny - player.y) * t)) {
            hitWall = true;
            break;
          }
        }

        if (hitWall) {
          takeDamage(now);
        } else {
          player.x = nx;
          player.y = ny;
          var last = trail[trail.length - 1];
          var td = Math.sqrt(Math.pow(player.x - last.x, 2) + Math.pow(player.y - last.y, 2));
          if (td > cellSize * 0.35) {
            trail.push({ x: player.x, y: player.y });
            if (trail.length > TRAIL_MAX) trail.shift();
          }
        }
      }
    }

    // Goal check
    if (!frozen) {
      var gx = (goalCell.x + 0.5) * cellSize;
      var gy = (goalCell.y + 0.5) * cellSize;
      var gd = Math.sqrt(Math.pow(player.x - gx, 2) + Math.pow(player.y - gy, 2));
      if (gd < cellSize * 0.5) { stageClear(); return; }
    }

    // Apple
    if (appleCell && !appleCollected) {
      var ax = (appleCell.x + 0.5) * cellSize;
      var ay = (appleCell.y + 0.5) * cellSize;
      var ad = Math.sqrt(Math.pow(player.x - ax, 2) + Math.pow(player.y - ay, 2));
      if (ad < cellSize * 0.55) {
        appleCollected = true;
        if (hearts < 3) { hearts++; updateHearts(); }
      }
    }

    // Bugs
    updateBugs(dt);

    // Bug collision
    if (!isInv && !frozen) {
      var pr = cellSize * PLAYER_R;
      var br = cellSize * BUG_R;
      for (var i = 0; i < bugs.length; i++) {
        var bd = Math.sqrt(Math.pow(player.x - bugs[i].x, 2) + Math.pow(player.y - bugs[i].y, 2));
        if (bd < pr + br) { takeDamage(now); break; }
      }
    }
  }

  // ============================================================
  //  Render
  // ============================================================
  function render() {
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Maze cells
    for (var y = 0; y < mazeH; y++) {
      for (var x = 0; x < mazeW; x++) {
        ctx.fillStyle = maze[y][x] === 0 ? '#6b4226' : '#fdf6e3';
        ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
      }
    }

    // Grid lines (subtle)
    ctx.strokeStyle = 'rgba(0,0,0,0.04)';
    ctx.lineWidth = 0.5;
    for (var y = 0; y <= mazeH; y++) {
      ctx.beginPath(); ctx.moveTo(0, y * cellSize); ctx.lineTo(w, y * cellSize); ctx.stroke();
    }
    for (var x = 0; x <= mazeW; x++) {
      ctx.beginPath(); ctx.moveTo(x * cellSize, 0); ctx.lineTo(x * cellSize, h); ctx.stroke();
    }

    // Start
    ctx.fillStyle = '#a5d6a7';
    ctx.fillRect(startCell.x * cellSize, startCell.y * cellSize, cellSize, cellSize);
    ctx.fillStyle = '#2e7d32';
    ctx.font = 'bold ' + Math.max(10, cellSize * 0.55) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('S', (startCell.x + 0.5) * cellSize, (startCell.y + 0.55) * cellSize);

    // Goal
    ctx.fillStyle = '#fff176';
    ctx.fillRect(goalCell.x * cellSize, goalCell.y * cellSize, cellSize, cellSize);
    ctx.fillStyle = '#f57f17';
    ctx.font = 'bold ' + Math.max(10, cellSize * 0.55) + 'px sans-serif';
    ctx.fillText('G', (goalCell.x + 0.5) * cellSize, (goalCell.y + 0.55) * cellSize);

    // Apple
    if (appleCell && !appleCollected) {
      var ax = (appleCell.x + 0.5) * cellSize;
      var ay = (appleCell.y + 0.5) * cellSize;
      var ar = cellSize * 0.35;
      ctx.beginPath();
      ctx.arc(ax, ay + ar * 0.05, ar, 0, Math.PI * 2);
      ctx.fillStyle = '#e53935';
      ctx.fill();
      ctx.strokeStyle = '#b71c1c';
      ctx.lineWidth = Math.max(1, ar * 0.1);
      ctx.stroke();
      // Stem
      ctx.beginPath();
      ctx.moveTo(ax, ay - ar * 0.7);
      ctx.lineTo(ax + ar * 0.15, ay - ar * 1.1);
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = Math.max(1, ar * 0.12);
      ctx.stroke();
      // Leaf
      ctx.beginPath();
      ctx.ellipse(ax + ar * 0.35, ay - ar * 0.85, ar * 0.3, ar * 0.15, Math.PI / 5, 0, Math.PI * 2);
      ctx.fillStyle = '#43a047';
      ctx.fill();
    }

    // Bugs
    for (var i = 0; i < bugs.length; i++) {
      drawBug(bugs[i]);
    }

    // Player
    var pr = cellSize * PLAYER_R;
    var isInv = performance.now() < invincibleUntil;
    var visible = !isInv || Math.floor(performance.now() / 120) % 2 === 0;
    if (visible) {
      // Shadow
      ctx.beginPath();
      ctx.ellipse(player.x + 1, player.y + pr * 0.6, pr * 0.7, pr * 0.25, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fill();
      // Body
      ctx.beginPath();
      ctx.arc(player.x, player.y, pr, 0, Math.PI * 2);
      ctx.fillStyle = isInv ? '#ffab91' : '#e8652b';
      ctx.fill();
      ctx.strokeStyle = '#b54a1a';
      ctx.lineWidth = Math.max(1, pr * 0.15);
      ctx.stroke();
      // Eyes
      var er = pr * 0.14;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(player.x - pr * 0.28, player.y - pr * 0.12, er * 1.2, 0, Math.PI * 2);
      ctx.arc(player.x + pr * 0.28, player.y - pr * 0.12, er * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#333';
      ctx.beginPath();
      ctx.arc(player.x - pr * 0.28, player.y - pr * 0.12, er * 0.6, 0, Math.PI * 2);
      ctx.arc(player.x + pr * 0.28, player.y - pr * 0.12, er * 0.6, 0, Math.PI * 2);
      ctx.fill();
      // Mouth
      ctx.beginPath();
      ctx.arc(player.x, player.y + pr * 0.2, pr * 0.2, 0.1, Math.PI - 0.1);
      ctx.strokeStyle = '#b54a1a';
      ctx.lineWidth = Math.max(1, pr * 0.08);
      ctx.stroke();
    }
  }

  function drawBug(bug) {
    var br = cellSize * BUG_R;

    // Shadow
    ctx.beginPath();
    ctx.ellipse(bug.x + 1, bug.y + br * 0.6, br * 0.65, br * 0.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fill();

    // Legs
    ctx.strokeStyle = '#4a148c';
    ctx.lineWidth = Math.max(1, br * 0.12);
    for (var l = -1; l <= 1; l++) {
      var ly = bug.y + l * br * 0.45;
      ctx.beginPath(); ctx.moveTo(bug.x - br, ly); ctx.lineTo(bug.x - br * 1.35, ly + br * 0.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bug.x + br, ly); ctx.lineTo(bug.x + br * 1.35, ly + br * 0.3); ctx.stroke();
    }

    // Body
    ctx.beginPath();
    ctx.arc(bug.x, bug.y, br, 0, Math.PI * 2);
    ctx.fillStyle = '#7b1fa2';
    ctx.fill();
    ctx.strokeStyle = '#4a148c';
    ctx.lineWidth = Math.max(1, br * 0.1);
    ctx.stroke();

    // Eyes
    var eyeOff = br * 0.3;
    var eyeR = br * 0.2;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(bug.x - eyeOff, bug.y - eyeOff * 0.3, eyeR, 0, Math.PI * 2);
    ctx.arc(bug.x + eyeOff, bug.y - eyeOff * 0.3, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(bug.x - eyeOff, bug.y - eyeOff * 0.3, eyeR * 0.5, 0, Math.PI * 2);
    ctx.arc(bug.x + eyeOff, bug.y - eyeOff * 0.3, eyeR * 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Antennae
    ctx.strokeStyle = '#4a148c';
    ctx.lineWidth = Math.max(1, br * 0.08);
    ctx.beginPath();
    ctx.moveTo(bug.x - br * 0.3, bug.y - br * 0.7);
    ctx.quadraticCurveTo(bug.x - br * 0.6, bug.y - br * 1.4, bug.x - br * 0.8, bug.y - br * 1.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bug.x + br * 0.3, bug.y - br * 0.7);
    ctx.quadraticCurveTo(bug.x + br * 0.6, bug.y - br * 1.4, bug.x + br * 0.8, bug.y - br * 1.2);
    ctx.stroke();
  }

  // ============================================================
  //  Game Over / Clear / Pause
  // ============================================================
  function gameOver(reason) {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    document.getElementById('gameover-reason').textContent = reason;
    showOverlay('gameover-overlay');
  }

  function stageClear() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);

    clearedStages.add(currentStage);
    saveProgress();

    var elapsed = TIME_LIMIT - timeLeft;
    document.getElementById('clear-time').textContent = 'タイム：' + elapsed.toFixed(1) + ' びょう';
    var heartStr = '';
    for (var i = 0; i < hearts; i++) heartStr += '❤️';
    document.getElementById('clear-hearts').textContent = 'のこりハート：' + heartStr;

    var nextBtn = document.getElementById('next-stage-btn');
    var next = currentStage + 1;
    nextBtn.style.display = (next < 4 && (next !== 3 || clearedStages.has(2))) ? '' : 'none';

    showOverlay('clear-overlay');
  }

  function pauseGame() {
    if (!running) return;
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    showOverlay('pause-overlay');
  }

  function resumeGame() {
    hideOverlays();
    var now = performance.now();
    timerStart = now - (TIME_LIMIT - timeLeft) * 1000;
    running = true;
    lastFrame = now;
    rafId = requestAnimationFrame(gameLoop);
  }

  function quitToTitle() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    hideOverlays();
    updateTitle();
    showScreen('title-screen');
  }

})();
