import { Chess } from './chess.js';
import { dailyPosition } from './activities.js';
import { words } from './words.js';

const params = new URLSearchParams(location.search);
const locale = (params.get('lang') || navigator.language).startsWith('ar') ? 'ar' : 'en';
const t = words[locale];
const localModes = ['practice', 'daily', 'local'];
const online = params.get('mode') === 'online';
const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat(locale);
const files = 'abcdefgh';
const sessions = new Map();
let mode = online ? 'online' : localModes.includes(params.get('mode')) ? params.get('mode') : 'practice';
let game, dailyFen, remote, selected, highlighted, lastMove, promotion, worker, retryTimer;
let bottom = 'w', keyboardSquare = 'e2', feedback = '', sending = false;
let squares = [], targets = [];
const other = side => side === 'w' ? 'b' : 'w';
const pieceName = type => type === 'b' ? t.bPiece : t[type];

document.documentElement.lang = locale;
document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
document.title = t.title;
for (const [id, key] of Object.entries({
  title: 'title', 'mode-caption': 'activity', 'score-title': 'score', 'empty-log': 'emptyLog',
  hint: 'hint', undo: 'undo', flip: 'flip', cancel: 'cancel',
})) $(id).textContent = t[key];
$('board').setAttribute('aria-label', t.board);
$('mode-label').hidden = online;
for (const id of localModes) $('mode').add(new Option(t[id], id));
$('mode').addEventListener('change', () => enterMode($('mode').value));

function stopComputer() {
  worker?.terminate();
  worker = undefined;
}

function clearSelection() {
  selected = undefined;
  targets = [];
  highlighted = undefined;
  feedback = '';
}

function enterMode(id) {
  if (game && !online) sessions.set(mode, { game, bottom, lastMove, dailyFen });
  stopComputer();
  mode = id;
  const saved = sessions.get(mode);
  const today = dailyPosition();
  if (saved && (mode !== 'daily' || saved.dailyFen === today)) {
    ({ game, bottom, lastMove, dailyFen } = saved);
  } else {
    dailyFen = today;
    game = mode === 'daily' ? new Chess(dailyFen) : new Chess();
    bottom = mode === 'daily' ? game.turn() : 'w';
    lastMove = undefined;
  }
  clearSelection();
  keyboardSquare = bottom === 'w' ? 'e2' : 'e7';
  if (!online) $('mode').value = mode;
  render();
  scheduleComputer();
}

function applyComputer(move) {
  if (move) {
    const applied = game.move(move);
    lastMove = { from: applied.from, to: applied.to };
  }
  render();
}

function scheduleComputer() {
  if (mode !== 'practice' || game.turn() !== 'b' || game.isGameOver() || worker) return;
  const position = game.fen();
  // Some embedded browsers disable workers. A legal reply still lets practice continue.
  function fallback() {
    if (mode !== 'practice' || game.fen() !== position) return;
    stopComputer();
    const legal = game.moves({ verbose: true });
    const move = legal.find(m => m.san.endsWith('#')) || legal.find(m => m.captured) || legal[Math.floor(Math.random() * legal.length)];
    applyComputer(move);
  }
  try {
    worker = new Worker(new URL('./opponent.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      stopComputer();
      if (mode === 'practice' && game.fen() === position) applyComputer(data);
    };
    worker.onerror = fallback;
    worker.postMessage(position);
  } catch {
    fallback();
  }
}

function legalInput() {
  if (online) return Boolean(remote?.canMove && remote.side === game.turn() && !remote.result && !sending);
  return !game.isGameOver() && (mode !== 'practice' || game.turn() === 'w');
}

function select(square) {
  selected = square;
  targets = game.moves({ square, verbose: true });
  highlighted = undefined;
  feedback = '';
}

function act(square) {
  if (!legalInput()) return;
  const move = targets.find(action => action.to === square);
  if (move) {
    if (move.promotion) {
      promotion = { from: move.from, to: move.to };
      openDialog(t.promote, ['q', 'r', 'b', 'n'].map(type => ({
        label: pieceName(type), piece: game.turn() + type,
        action: () => submitMove({ from: move.from, to: move.to, promotion: type }),
      })));
    } else submitMove({ from: move.from, to: move.to });
    return;
  }
  if (square !== selected && game.get(square)?.color === game.turn()) select(square);
  else clearSelection();
  render();
}

function submitMove(move) {
  if (!legalInput() || !game.moves({ square: move.from, verbose: true }).some(m => m.to === move.to && m.promotion === move.promotion)) return;
  clearSelection();
  if (online) {
    sending = true;
    feedback = t.sent;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      sending = false;
      feedback = t.retry;
      render();
    }, 7000);
    parent.postMessage({ type: 'city-chess-move', ...move, revision: remote.revision }, location.origin);
  } else {
    const result = game.move(move);
    if (mode === 'daily' && !game.isCheckmate()) {
      game.undo();
      feedback = t.tryAgain;
    } else lastMove = { from: result.from, to: result.to };
  }
  render();
  scheduleComputer();
}

function openDialog(title, options) {
  $('prompt-title').textContent = title;
  $('prompt').setAttribute('aria-labelledby', 'prompt-title');
  const buttons = options.map(({ label, piece, action }) => {
    const button = document.createElement('button');
    button.type = 'button';
    if (piece) {
      button.setAttribute('aria-label', label);
      button.append(pieceElement(piece));
    } else button.textContent = label;
    button.onclick = () => { $('prompt').close(); action(); };
    return button;
  });
  $('prompt-options').replaceChildren(...buttons);
  $('prompt').showModal();
  buttons[0]?.focus();
}

$('cancel').onclick = () => $('prompt').close();
$('prompt').addEventListener('close', () => { promotion = undefined; });
$('flip').onclick = () => { bottom = other(bottom); render(); };
$('reset').onclick = () => {
  function restart() {
    stopComputer();
    game = mode === 'daily' ? new Chess(dailyPosition()) : new Chess();
    dailyFen = dailyPosition();
    lastMove = undefined;
    clearSelection();
    render();
  }
  if (game.history().length && !game.isGameOver()) {
    openDialog(t.confirmReset, [{ label: t.newGame, action: restart }]);
  } else restart();
};
$('undo').onclick = () => {
  stopComputer();
  game.undo();
  if (mode === 'practice' && game.turn() === 'b') game.undo();
  const move = game.history({ verbose: true }).at(-1);
  lastMove = move && { from: move.from, to: move.to };
  clearSelection();
  render();
};
$('hint').onclick = () => {
  const mate = game.moves({ verbose: true }).find(move => move.san.endsWith('#'));
  if (!mate) return;
  select(mate.from);
  highlighted = mate.from;
  feedback = t.hintText;
  render();
};

function pieceElement(code) {
  const piece = document.createElement('span');
  piece.className = 'piece';
  piece.dataset.piece = code;
  piece.setAttribute('aria-hidden', 'true');
  return piece;
}

function coordinate(text, kind) {
  const label = document.createElement('span');
  label.className = 'coord ' + kind;
  label.setAttribute('aria-hidden', 'true');
  label.textContent = text;
  return label;
}

function setupBoard() {
  for (let i = 0; i < 64; i++) {
    const button = document.createElement('button');
    button.type = 'button';
    button.onclick = () => {
      keyboardSquare = button.dataset.square;
      act(keyboardSquare);
    };
    button.onfocus = () => {
      keyboardSquare = button.dataset.square;
      for (const cell of squares) cell.tabIndex = cell === button ? 0 : -1;
    };
    squares.push(button);
  }
  $('board').append(...squares);
  $('board').addEventListener('keydown', event => {
    if (event.key === 'Escape') { clearSelection(); render(); return; }
    const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const step = steps[event.key];
    if (!step) return;
    const index = squares.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const x = Math.max(0, Math.min(7, index % 8 + step[0]));
    const y = Math.max(0, Math.min(7, Math.floor(index / 8) + step[1]));
    squares[y * 8 + x].focus();
  });
}

function nameFor(side) {
  if (online) return remote?.[side === 'w' ? 'white' : 'black'] || t[side];
  if (mode === 'practice') return side === 'w' ? t.you : t.opponent;
  return t[side];
}
function renderPlayer(id, side, finished) {
  const chip = document.createElement('span');
  chip.className = 'token';
  chip.dataset.color = side;
  const name = document.createElement('bdi');
  name.className = 'name';
  name.textContent = nameFor(side);
  $(id).replaceChildren(chip, name);
  if (name.textContent !== t[side]) {
    const color = document.createElement('span');
    color.className = 'side'; color.textContent = t[side];
    $(id).append(color);
  }
  if ((!online || remote) && !finished && side === game.turn()) {
    const turn = document.createElement('span');
    turn.className = 'to-play';
    turn.textContent = game.isCheck() ? t.check : t.toMove;
    $(id).append(turn);
  }
}

function drawReason() {
  if (game.isStalemate()) return t.stale;
  if (game.isInsufficientMaterial()) return t.material;
  if (game.isDrawByFiftyMoves()) return t.fifty;
  if (!online && game.isThreefoldRepetition()) return t.repetition;
  return '';
}

function statusCopy(over) {
  if (online && !remote) return [t.wait, t.loading];
  if (mode === 'daily') {
    if (game.isCheckmate()) return [t.solved, t.solvedTip];
    return [game.turn() === 'w' ? t.dailyWhite : t.dailyBlack, t.puzzleTip];
  }
  if (over) {
    const score = online ? remote.result : game.isCheckmate() ? (game.turn() === 'b' ? '1-0' : '0-1') : '1/2-1/2';
    if (score === '1-0' || score === '0-1') return [score === '1-0' ? t.whiteWins : t.blackWins, game.isCheckmate() ? t.mate : ''];
    return [t.drawn, drawReason()];
  }
  let title;
  if (online) title = remote.side !== game.turn() ? t.theirTurn : remote.canMove ? t.practiceTurn : t.wait;
  else if (mode === 'practice') title = game.turn() === 'w' ? t.practiceTurn : t.thinking;
  else title = game.turn() === 'w' ? t.whiteTurn : t.blackTurn;
  let tip = selected ? t.progress : legalInput() ? t.playTip : t.waiting;
  if (game.isCheck()) tip = mode === 'local' || !legalInput() ? t.checkBoth : t.checkTip;
  return [title, tip];
}

function showMoves(moves) {
  // A composed exercise can begin on Black's half of the first move.
  const blackStarts = mode === 'daily' && dailyFen.split(' ')[1] === 'b';
  const sheet = blackStarts && moves.length ? ['', ...moves] : moves;
  const list = $('history');
  const stamp = [mode, ...sheet].join('|');
  if (list.dataset.stamp !== stamp) {
    list.dataset.stamp = stamp;
    const rows = [];
    for (let i = 0; i < sheet.length; i += 2) {
      const row = document.createElement('li');
      for (const [j, content] of [number.format(i / 2 + 1) + '.', sheet[i] || '…', sheet[i + 1] || ''].entries()) {
        const cell = document.createElement('span');
        if (j === 0) cell.className = 'num';
        cell.textContent = content;
        row.append(cell);
      }
      rows.push(row);
    }
    list.replaceChildren(...rows);
    list.scrollTop = list.scrollHeight;
  }
  $('empty-log').hidden = Boolean(moves.length);
  $('move-count').textContent = moves.length ? number.format(moves.length) : '';
}

function render() {
  const canMove = legalInput();
  const check = game.isCheck();
  const over = online ? Boolean(remote?.result) : game.isGameOver();
  const moves = online ? remote?.history || [] : game.history();
  $('activity-title').textContent = t[mode];
  const [status, tip] = statusCopy(over);
  if ($('status').textContent !== status) $('status').textContent = status;
  $('guidance').textContent = tip;
  if ($('feedback').textContent !== feedback) $('feedback').textContent = feedback;
  $('hint').hidden = mode !== 'daily';
  $('hint').disabled = over;
  $('undo').hidden = online || mode === 'daily';
  $('undo').disabled = !moves.length;
  $('reset').hidden = online;
  $('reset').textContent = mode === 'daily' ? t.resetDaily : t.reset;
  renderPlayer('near-player', bottom, over);
  renderPlayer('far-player', other(bottom), over);
  const legalTo = new Set(targets.map(m => m.to));
  for (const [i, button] of squares.entries()) {
    const x = bottom === 'w' ? i % 8 : 7 - i % 8;
    const y = bottom === 'w' ? 7 - Math.floor(i / 8) : Math.floor(i / 8);
    const square = files[x] + (y + 1);
    const piece = game.get(square);
    let classes = 'square';
    if ((x + y) % 2 === 0) classes += ' dark';
    if (square === lastMove?.from || square === lastMove?.to) classes += ' last';
    if (square === selected) classes += ' selected';
    if (square === highlighted) classes += ' hinted';
    if (legalTo.has(square)) classes += ' legal';
    if (check && piece?.type === 'k' && piece.color === game.turn()) classes += ' checked';
    button.className = classes;
    button.dataset.square = square;
    button.tabIndex = square === keyboardSquare ? 0 : -1;
    button.setAttribute('aria-label', square + ', ' + (piece ? t[piece.color] + ' ' + pieceName(piece.type) : t.empty));
    button.setAttribute('aria-pressed', String(selected === square));
    button.setAttribute('aria-disabled', String(!canMove));
    const children = [];
    if (piece) children.push(pieceElement(piece.color + piece.type));
    if (i % 8 === 0) children.push(coordinate(String(y + 1), 'rank'));
    if (i >= 56) children.push(coordinate(files[x], 'file'));
    button.replaceChildren(...children);
  }
  showMoves(moves);
}

function acceptState(event) {
  const state = event.data;
  if (event.origin !== location.origin || event.source !== parent || parent === window || state?.type !== 'city-chess-state') return;
  if (typeof state.fen !== 'string' || !['w', 'b'].includes(state.side) || typeof state.canMove !== 'boolean'
    || typeof state.white !== 'string' || typeof state.black !== 'string' || !Number.isSafeInteger(state.revision)
    || !Array.isArray(state.history) || state.history.some(s => typeof s !== 'string')
    || (state.result != null && !['1-0','0-1','1/2-1/2'].includes(state.result))) return;
  if (remote && state.revision < remote.revision) return;
  let updated;
  try { updated = new Chess(state.fen); } catch { return; }
  const changed = !remote || state.fen !== remote.fen || state.revision !== remote.revision || state.side !== remote.side;
  if (changed || !state.canMove || state.result) {
    clearSelection();
    if (promotion && $('prompt').open) $('prompt').close();
  }
  if (state.side !== remote?.side) {
    bottom = state.side;
    keyboardSquare = bottom === 'w' ? 'e2' : 'e7';
  }
  if (sending && $('feedback').textContent === t.sent) feedback = '';
  sending = false;
  clearTimeout(retryTimer);
  remote = state;
  game = updated;
  lastMove = state.lastMove;
  render();
}

setupBoard();
enterMode(mode);
if (online) {
  window.addEventListener('message', acceptState);
  if (parent !== window) parent.postMessage({ type: 'city-chess-ready' }, location.origin);
}
window.addEventListener('pagehide', stopComputer);
window.addEventListener('pageshow', scheduleComputer);
