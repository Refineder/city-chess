import { Chess } from './chess.js';

const value = { p: 100, n: 315, b: 325, r: 500, q: 900, k: 0 };

function evaluate(game) {
  if (game.isInsufficientMaterial() || game.isDrawByFiftyMoves()) return 0;
  let score = 0;
  for (const row of game.board()) {
    for (const piece of row) {
      if (!piece) continue;
      const file = piece.square.charCodeAt(0) - 97;
      const rank = Number(piece.square[1]) - 1;
      const advance = piece.color === 'w' ? rank : 7 - rank;
      const center = 7 - Math.abs(3.5 - file) - Math.abs(3.5 - rank);
      let bonus = 0;
      if (piece.type === 'p') bonus = advance * 5 + center * 2;
      if (piece.type === 'n' || piece.type === 'b') bonus = center * 5;
      if (piece.type === 'r') bonus = advance * 2;
      if (piece.type === 'k' && advance < 2 && (file < 3 || file > 5)) bonus = 18;
      score += (value[piece.type] + bonus) * (piece.color === 'w' ? 1 : -1);
    }
  }
  return game.turn() === 'w' ? score : -score;
}

function priority(move) {
  if (move.san.endsWith('#')) return 20000;
  const gain = move.captured ? value[move.captured] * 10 - value[move.piece] : 0;
  return gain + (move.promotion ? value[move.promotion] : 0) + (move.san.endsWith('+') ? 45 : 0);
}

function search(game, depth, alpha, beta) {
  if (depth === 0) return evaluate(game);
  const moves = game.moves({ verbose: true }).sort((a, b) => priority(b) - priority(a));
  if (!moves.length) return game.isCheck() ? -10000 - depth : 0;
  let best = -Infinity;
  for (const move of moves) {
    game.move(move);
    const score = move.san.endsWith('#') ? 10000 + depth : -search(game, depth - 1, -beta, -alpha);
    game.undo();
    best = Math.max(best, score);
    alpha = Math.max(alpha, best);
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseMove(fen) {
  const game = new Chess(fen);
  const moves = game.moves({ verbose: true }).sort((a, b) => priority(b) - priority(a));
  let best = -Infinity;
  let choices = [];
  for (const move of moves) {
    game.move(move);
    const score = move.san.endsWith('#') ? 10002 : -search(game, 1, -Infinity, 1 - best);
    game.undo();
    if (score > best) {
      best = score;
      choices = [move];
    } else if (score === best) choices.push(move);
  }
  const move = choices[Math.floor(Math.random() * choices.length)];
  return move ? { from: move.from, to: move.to, promotion: move.promotion } : null;
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.addEventListener('message', event => self.postMessage(chooseMove(event.data)));
}
