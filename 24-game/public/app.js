const socket = io();

// ── DOM References ──────────────────────────────────────
const screens = {
  home:  document.getElementById('home-screen'),
  lobby: document.getElementById('lobby-screen'),
  game:  document.getElementById('game-screen'),
  end:   document.getElementById('end-screen')
};

const UI = {
  playerName:       document.getElementById('player-name'),
  roomCodeInput:    document.getElementById('room-code-input'),
  btnCreate:        document.getElementById('btn-create-room'),
  btnJoin:          document.getElementById('btn-join-room'),

  lobbyRoomCode:    document.getElementById('lobby-room-code'),
  lobbyPlayerList:  document.getElementById('lobby-player-list'),
  playerCount:      document.getElementById('player-count'),
  btnStart:         document.getElementById('btn-start-game'),
  waitingHost:      document.getElementById('waiting-host-text'),

  gamePlayerList:   document.getElementById('game-player-list'),
  centerCards:      document.getElementById('center-cards'),
  tileGrid:         document.getElementById('tile-grid'),
  builderHint:      document.getElementById('builder-hint'),
  builderShield:    document.getElementById('builder-shield'),
  btnUndo:          document.getElementById('btn-undo'),
  btnSubmit:        document.getElementById('btn-submit'),
  btnSurrender:     document.getElementById('btn-surrender'),
  stopwatch:        document.getElementById('stopwatch'),
  gameStatus:       document.getElementById('game-status'),
  statusText:       document.getElementById('status-text'),

  winnerName:       document.getElementById('winner-name'),
  finalRankings:    document.getElementById('final-rankings'),
  btnPlayAgain:     document.getElementById('btn-play-again')
};

// ── State ───────────────────────────────────────────────
let myPlayerId     = null;
let currentRoom    = null;
let availableCards = [];
let timerInterval  = null;
let secondsElapsed = 0;

// ── Tile Calculator State ───────────────────────────────
// Each tile: { value: number, expr: string, isOriginal: bool }
// expr builds a parenthesized math expression for the server
let tiles       = [];   // current active tiles
let selectedIdx = null; // index of first selected tile
let selectedOp  = null; // selected operator string (+,-,*,/)
let history     = [];   // stack of previous tile arrays for undo

// ── SVG Icons ───────────────────────────────────────────
const SVG = {
  player: `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;opacity:.7"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>`,
  crown:  `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0"><path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .55-.45 1-1 1H6c-.55 0-1-.45-1-1v-1h14v1z"/></svg>`
};

// ── Connection ──────────────────────────────────────────
socket.on('connect', () => { myPlayerId = socket.id; });

// ── Screen management ───────────────────────────────────
function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[name].classList.add('active');
}

// ── Status helper ───────────────────────────────────────
function setStatus(html, color = 'var(--text-2)') {
  UI.statusText.innerHTML = html;
  UI.statusText.style.color = color;
}

// ═══════════════════════════════════════════════════════
// HOME SCREEN
// ═══════════════════════════════════════════════════════
UI.btnCreate.addEventListener('click', () => {
  const name = UI.playerName.value.trim() || 'Player';
  socket.emit('create-room', { playerName: name });
});

UI.btnJoin.addEventListener('click', () => {
  const name = UI.playerName.value.trim() || 'Player';
  const code = UI.roomCodeInput.value.trim().toUpperCase();
  if (code.length === 5) {
    socket.emit('join-room', { roomCode: code, playerName: name });
  } else {
    showToast('Please enter a valid 5-character room code.', 'error');
  }
});

UI.roomCodeInput.addEventListener('keydown', e => { if (e.key === 'Enter') UI.btnJoin.click(); });
UI.playerName.addEventListener('keydown', e => { if (e.key === 'Enter') UI.btnCreate.click(); });

socket.on('room-created', ({ room }) => {
  currentRoom = room;
  updateLobby();
  showScreen('lobby');
});

socket.on('player-joined', ({ room }) => {
  currentRoom = room;
  if (screens.home.classList.contains('active')) showScreen('lobby');
  if (screens.lobby.classList.contains('active')) updateLobby();
});

socket.on('error', msg => showToast(msg, 'error'));

socket.on('player-left', ({ room }) => {
  currentRoom = room;
  if (screens.lobby.classList.contains('active')) updateLobby();
  if (screens.game.classList.contains('active')) renderGamePlayers();
});

// ═══════════════════════════════════════════════════════
// LOBBY SCREEN
// ═══════════════════════════════════════════════════════
function updateLobby() {
  UI.lobbyRoomCode.textContent = currentRoom.id;
  UI.playerCount.textContent   = currentRoom.players.length;
  UI.lobbyPlayerList.innerHTML  = '';
  let amIHost = false;

  currentRoom.players.forEach(p => {
    const li = document.createElement('li');
    const nameSpan = document.createElement('span');
    nameSpan.style.cssText = 'display:flex;align-items:center;gap:8px;';
    nameSpan.innerHTML = SVG.player;
    nameSpan.appendChild(document.createTextNode(p.name + (p.id === myPlayerId ? ' (You)' : '')));
    li.appendChild(nameSpan);

    if (p.isHost) {
      if (p.id === myPlayerId) amIHost = true;
      const badge = document.createElement('span');
      badge.className = 'host-badge';
      badge.innerHTML = SVG.crown + ' HOST';
      li.appendChild(badge);
    }
    UI.lobbyPlayerList.appendChild(li);
  });

  if (amIHost) {
    UI.btnStart.classList.remove('hidden');
    UI.waitingHost.classList.add('hidden');
  } else {
    UI.btnStart.classList.add('hidden');
    UI.waitingHost.classList.remove('hidden');
  }
}

UI.btnStart.addEventListener('click', () => socket.emit('start-game'));

// ═══════════════════════════════════════════════════════
// GAME SCREEN
// ═══════════════════════════════════════════════════════
socket.on('game-started', ({ players }) => {
  currentRoom.players = players;
  startStopwatch();
  showScreen('game');
  renderGamePlayers();
});

socket.on('round-started', ({ centerCards, players }) => {
  currentRoom.players = players;
  availableCards = centerCards;
  renderGamePlayers();
  renderCenterCards();
  initTileCalculator();
  setStatus('Flip your card to claim!');
  activateShield('⏳ Click your face card to claim the round');
  UI.btnSurrender.classList.add('hidden');
});

// ── Players ─────────────────────────────────────────────
function renderGamePlayers() {
  UI.gamePlayerList.innerHTML = '';
  currentRoom.players.forEach(p => {
    const li = document.createElement('li');
    li.className = `player-card${p.id === myPlayerId ? ' is-my-card' : ''}`;
    li.id = `player-card-${p.id}`;

    const cardDiv  = document.createElement('div');
    cardDiv.className = 'face-card-container';
    cardDiv.id        = `face-card-${p.id}`;
    const inner = document.createElement('div');
    inner.className = 'face-card-inner';
    const back  = document.createElement('div');
    back.className = 'face-card-back';
    const front = document.createElement('div');
    front.className = 'face-card-front';
    if (p.faceCard) {
      front.style.backgroundImage = `url('assets/cards/${p.faceCard.suit}_${p.faceCard.value}.png')`;
    }
    inner.appendChild(back);
    inner.appendChild(front);
    cardDiv.appendChild(inner);

    if (p.id === myPlayerId) {
      cardDiv.addEventListener('click', () => {
        if (!cardDiv.classList.contains('up') && UI.builderShield.classList.contains('active')) {
          socket.emit('claim-answer');
        }
      });
    }

    const info = document.createElement('div');
    info.className = 'player-info';
    const nameEl = document.createElement('div');
    nameEl.className = 'player-name';
    nameEl.innerHTML = SVG.player + ' ' + p.name;
    if (p.id === myPlayerId) nameEl.innerHTML += ' <span style="color:var(--blue-light);font-size:.75rem;">(You)</span>';
    const penaltyEl = document.createElement('div');
    penaltyEl.className = 'penalty-count';
    penaltyEl.id        = `penalty-${p.id}`;
    penaltyEl.textContent = `${p.penalty} pts`;

    info.appendChild(nameEl);
    info.appendChild(penaltyEl);
    li.appendChild(cardDiv);
    li.appendChild(info);
    UI.gamePlayerList.appendChild(li);
  });
}

// ── Center cards ────────────────────────────────────────
function renderCenterCards() {
  UI.centerCards.innerHTML = '';
  availableCards.forEach(c => {
    const div = document.createElement('div');
    div.className = 'playing-card anim-enter';
    div.style.backgroundImage = `url('assets/cards/${c.suit}_${c.value}.png')`;
    UI.centerCards.appendChild(div);
  });
}

// ── Claim events ────────────────────────────────────────
socket.on('claim-accepted', ({ playerId }) => {
  flipCardUp(playerId);
  const pName = getPlayerName(playerId);
  setStatus(`⏳ <strong>${pName}</strong> is solving…`, 'var(--blue-light)');

  if (playerId === myPlayerId) {
    deactivateShield();
    UI.btnSurrender.classList.remove('hidden');
  }
});

socket.on('answer-correct', ({ playerId }) => {
  const pName = getPlayerName(playerId);
  setStatus(`✅ <strong>${pName}</strong> is Correct!`, 'var(--green)');
  activateShield('⏳ Preparing next round…');
  UI.btnSurrender.classList.add('hidden');
  flashResult('correct');
  resetClaimState();
});

socket.on('answer-wrong', ({ playerId, penaltyAmount }) => {
  const pName = getPlayerName(playerId);
  setStatus(`❌ <strong>${pName}</strong> was Wrong! +${penaltyAmount} pts penalty`, 'var(--red)');
  activateShield('⏳ Preparing next round…');
  UI.btnSurrender.classList.add('hidden');
  flashResult('wrong');

  const p = currentRoom.players.find(p => p.id === playerId);
  if (p) {
    p.penalty += penaltyAmount;
    const el = document.getElementById(`penalty-${playerId}`);
    if (el) el.textContent = `${p.penalty} pts`;
  }
  resetClaimState();
});

socket.on('next-round', () => {});

socket.on('game-over', ({ rankings, winner }) => {
  stopStopwatch();
  UI.winnerName.textContent = winner.name;
  UI.finalRankings.innerHTML = '';
  const medals = ['🥇', '🥈', '🥉'];
  rankings.forEach((p, i) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <span style="display:flex;align-items:center;gap:8px;">
        <span class="rank">${medals[i] || '#' + (i + 1)}</span>
        <span>${p.name}</span>
      </span>
      <span class="pts">${p.penalty} pts penalty</span>`;
    UI.finalRankings.appendChild(li);
  });
  showScreen('end');
});

UI.btnPlayAgain.addEventListener('click', () => window.location.reload());

// ═══════════════════════════════════════════════════════
// TILE CALCULATOR
// ═══════════════════════════════════════════════════════
//
// Flow:
//   1. User clicks tile A → it highlights (selectedIdx = index)
//   2. User clicks operator coin → it highlights (selectedOp = '+'/'-'/'*'/'/')
//   3. User clicks tile B → A and B merge into a result tile
//      Result tile value = A op B, expr = "(exprA op exprB)"
//   4. Repeat until 1 tile remains
//   5. If value === 24 → submit sends expr to server
//
// Undo: restores the previous tiles array from history stack.

function initTileCalculator() {
  tiles = availableCards.map(c => ({
    value: cardNumericValue(c.value),
    expr:  c.value,     // the raw token for the server expression (e.g. "8", "A")
    isOriginal: true
  }));
  selectedIdx = null;
  selectedOp  = null;
  history     = [];
  renderTiles();
  setHint('Select a number tile to begin');
}

function cardNumericValue(val) {
  if (val === 'A') return 1; // default; user can toggle
  return parseInt(val, 10);
}

// ── Render Tiles ────────────────────────────────────────
function renderTiles() {
  UI.tileGrid.innerHTML = '';

  tiles.forEach((tile, idx) => {
    const el = document.createElement('div');
    el.className = 'tile';
    if (!tile.isOriginal) el.classList.add('tile-computed');
    if (idx === selectedIdx) el.classList.add('tile-selected');

    // Value display
    const valEl = document.createElement('div');
    valEl.className = 'tile-value';
    const displayVal = formatTileValue(tile.value);
    valEl.textContent = displayVal;
    if (displayVal.length > 4) valEl.classList.add('xsmall');
    else if (displayVal.length > 2) valEl.classList.add('small');
    el.appendChild(valEl);

    // Ace toggle for original Ace cards
    if (tile.isOriginal && tile.expr === 'A') {
      const toggle = document.createElement('div');
      toggle.className = 'ace-toggle';
      [1, 11].forEach(v => {
        const btn = document.createElement('button');
        btn.className = 'ace-btn';
        btn.textContent = v;
        if (tile.value === v) btn.classList.add('active');
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          tile.value = v;
          renderTiles();
        });
        toggle.appendChild(btn);
      });
      el.appendChild(toggle);
    }

    // Click to select/deselect
    el.addEventListener('click', () => handleTileClick(idx));
    UI.tileGrid.appendChild(el);
  });

  // Update submit button state
  if (tiles.length === 1) {
    const result = tiles[0].value;
    if (Math.abs(result - 24) < 0.0001) {
      setHint('🎉 You got 24! Hit Submit!', 'success');
    } else {
      setHint(`Result is ${formatTileValue(result)}, not 24. Undo to try again.`, 'error');
    }
  }

  // Update undo button
  UI.btnUndo.disabled = history.length === 0;
}

function formatTileValue(v) {
  if (Number.isInteger(v)) return String(v);
  // Show fractions nicely: up to 2 decimal places
  const rounded = Math.round(v * 100) / 100;
  return String(rounded);
}

// ── Tile Click Handler ──────────────────────────────────
function handleTileClick(idx) {
  // If nothing selected yet → select this tile
  if (selectedIdx === null) {
    selectedIdx = idx;
    setHint('Now select an operator (+, −, ×, ÷)');
    renderTiles();
    return;
  }

  // If same tile clicked → deselect
  if (selectedIdx === idx) {
    selectedIdx = null;
    selectedOp  = null;
    clearOpSelection();
    setHint('Select a number tile to begin');
    renderTiles();
    return;
  }

  // If operator is already selected → this is the second tile → merge!
  if (selectedOp !== null) {
    mergeTiles(selectedIdx, idx, selectedOp);
    return;
  }

  // Otherwise, switch selection to this tile
  selectedIdx = idx;
  setHint('Now select an operator (+, −, ×, ÷)');
  renderTiles();
}

// ── Operator Click Handler ──────────────────────────────
document.querySelectorAll('.coin-op').forEach(btn => {
  btn.addEventListener('click', () => {
    if (selectedIdx === null) {
      showToast('Select a number tile first!', 'warning');
      return;
    }

    const op = btn.getAttribute('data-op');

    // If op already selected, clicking same op deselects
    if (selectedOp === op) {
      selectedOp = null;
      clearOpSelection();
      setHint('Now select an operator (+, −, ×, ÷)');
      return;
    }

    selectedOp = op;
    clearOpSelection();
    btn.classList.add('op-selected');
    setHint('Now select the second number tile');
  });
});

function clearOpSelection() {
  document.querySelectorAll('.coin-op').forEach(b => b.classList.remove('op-selected'));
}

// ── Merge Two Tiles ─────────────────────────────────────
function mergeTiles(idxA, idxB, op) {
  const tileA = tiles[idxA];
  const tileB = tiles[idxB];

  // Check division by zero
  if (op === '/' && tileB.value === 0) {
    showToast('Cannot divide by zero!', 'error');
    return;
  }

  // Calculate result
  let result;
  switch (op) {
    case '+': result = tileA.value + tileB.value; break;
    case '-': result = tileA.value - tileB.value; break;
    case '*': result = tileA.value * tileB.value; break;
    case '/': result = tileA.value / tileB.value; break;
  }

  // Build expression string for the server
  // Wrap in parens so operator precedence is always correct
  const newExpr = `(${tileA.expr}${op}${tileB.expr})`;

  // Save current state for undo
  history.push(tiles.map(t => ({ ...t })));

  // Create the merged tile
  const merged = { value: result, expr: newExpr, isOriginal: false };

  // Remove old tiles (higher index first to avoid shift issues)
  const [lo, hi] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
  tiles.splice(hi, 1);
  tiles.splice(lo, 1);
  tiles.push(merged);

  // Reset selection
  selectedIdx = null;
  selectedOp  = null;
  clearOpSelection();

  if (tiles.length > 1) {
    setHint('Select the next tile to continue');
  }

  renderTiles();
}

// ── Undo ────────────────────────────────────────────────
UI.btnUndo.addEventListener('click', () => {
  if (history.length === 0) return;
  tiles = history.pop();
  selectedIdx = null;
  selectedOp  = null;
  clearOpSelection();
  setHint('Undone! Select a tile to continue');
  renderTiles();
});

// ── Submit ──────────────────────────────────────────────
UI.btnSubmit.addEventListener('click', () => {
  if (tiles.length !== 1) {
    showToast('Combine all tiles first! You need exactly one result.', 'warning');
    return;
  }

  const finalExpr = tiles[0].expr;
  socket.emit('submit-answer', { expression: finalExpr });
  UI.btnSubmit.disabled = true;
  setTimeout(() => UI.btnSubmit.disabled = false, 2000);
});

UI.btnSurrender.addEventListener('click', () => socket.emit('surrender'));

// ── Hint bar ────────────────────────────────────────────
function setHint(msg, type = '') {
  UI.builderHint.textContent = msg;
  UI.builderHint.className = 'builder-hint';
  if (type) UI.builderHint.classList.add(type);
}

// ═══════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════
function getPlayerName(id) {
  return currentRoom.players.find(p => p.id === id)?.name || 'Someone';
}

function flipCardUp(playerId) {
  document.getElementById(`face-card-${playerId}`)?.classList.add('up');
  document.getElementById(`player-card-${playerId}`)?.classList.add('is-claiming');
}

function resetClaimState() {
  document.querySelectorAll('.face-card-container').forEach(el => el.classList.remove('up'));
  document.querySelectorAll('.player-card').forEach(el => el.classList.remove('is-claiming'));
}

function activateShield(msg = '⏳ Waiting…') {
  UI.builderShield.classList.add('active');
  const txt = UI.builderShield.querySelector('.shield-text');
  if (txt) txt.textContent = msg;
}

function deactivateShield() {
  UI.builderShield.classList.remove('active');
}

function flashResult(type) {
  const area = document.querySelector('.center-area');
  if (!area) return;
  area.classList.remove('correct-flash', 'wrong-shake');
  void area.offsetWidth;
  area.classList.add(type === 'correct' ? 'correct-flash' : 'wrong-shake');
}

// ── Toast notifications ─────────────────────────────────
function showToast(msg, type = 'info') {
  const toast = document.createElement('div');
  toast.style.cssText = `
    position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%);
    background: ${type === 'error' ? 'var(--red)' : type === 'warning' ? 'var(--yellow)' : 'var(--blue)'};
    color: ${type === 'warning' ? '#000' : '#fff'};
    padding: 0.75rem 1.5rem; border-radius: 999px;
    font-weight: 700; font-size: 0.9rem;
    box-shadow: 0 8px 24px rgba(0,0,0,0.4);
    z-index: 9999; animation: toastIn 0.3s ease;
  `;
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// ── Stopwatch ───────────────────────────────────────────
function startStopwatch() {
  secondsElapsed = 0;
  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    secondsElapsed++;
    const m = Math.floor(secondsElapsed / 60);
    const s = secondsElapsed % 60;
    UI.stopwatch.textContent = `${m}:${s.toString().padStart(2, '0')}`;
  }, 1000);
}

function stopStopwatch() { clearInterval(timerInterval); }
