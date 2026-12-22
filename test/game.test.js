import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialGame, gameReducer, evaluate, chooseMove } from '../src/game.js';

const lines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
const move = (game, index, props = {}) => gameReducer(game, { type: 'move', index, ...props });
const moves = (game, indices) => indices.reduce((state, index) => move(state, index), game);
const empty = () => Array(9).fill(null);

test('initial state is clean, has sensible defaults, and copies saved scores', () => {
  const scores = { X: 7, O: 4, draw: 1 };
  const game = initialGame({ mode: 'local', starter: 'O', human: 'O', difficulty: 'easy', scores });
  assert.notEqual(game.scores, scores);
  assert.deepEqual(game.scores, scores);
  assert.equal(game.turn, 'O');
  assert.equal(game.human, 'O');
  assert.equal(game.mode, 'local');
  assert.equal(game.difficulty, 'easy');
  assert.deepEqual(game.board, empty());
  assert.notEqual(game.board, initialGame().board);
  const invalid = initialGame({ human: 'Z', starter: 'Q', mode: 'four', difficulty: 'x', scores: { X: -1, O: '2' } });
  assert.equal(invalid.mode, 'cpu');
  assert.equal(invalid.difficulty, 'smart');
  assert.equal(invalid.turn, 'X');
  assert.equal(invalid.human, 'X');
  assert.deepEqual(invalid.scores, { X: 0, O: 0, draw: 0 });
});

test('evaluate recognizes every winning line for either mark', () => {
  for (const winner of ['X', 'O']) for (const line of lines) {
    const board = empty();
    for (const index of line) board[index] = winner;
    assert.deepEqual(evaluate(Object.freeze(board)), { winner, line, draw: false });
  }
  assert.deepEqual(evaluate(empty()), { winner: null, line: null, draw: false });
  assert.deepEqual(evaluate([null, null]), { winner: null, line: null, draw: false });
  assert.deepEqual(evaluate(Array(9)), { winner: null, line: null, draw: false });
});

test('winning, drawing, and last-move win score exactly once and lock the board', () => {
  const win = moves(initialGame(), [0, 3, 1, 4, 2]);
  assert.equal(win.turn, 'X');
  assert.equal(win.winner, 'X');
  assert.deepEqual(win.line, [0, 1, 2]);
  assert.deepEqual(win.scores, { X: 1, O: 0, draw: 0 });
  assert.equal(move(win, 5), win);
  assert.equal(gameReducer(win, { type: 'undo' }), win);
  const oWin = moves(initialGame({ starter: 'O' }), [0, 3, 1, 4, 2]);
  assert.deepEqual(oWin.scores, { X: 0, O: 1, draw: 0 });
  const draw = moves(initialGame(), [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.equal(draw.draw, true);
  assert.equal(draw.winner, null);
  assert.deepEqual(draw.scores, { X: 0, O: 0, draw: 1 });
  assert.equal(move(draw, 0), draw);
  assert.equal(gameReducer(draw, { type: 'undo' }), draw);
  const finalWin = moves(initialGame(), [0, 1, 2, 3, 6, 5, 8, 7, 4]);
  assert.equal(finalWin.winner, 'X');
  assert.equal(finalWin.draw, false);
  assert.equal(finalWin.scores.draw, 0);
});

test('invalid, occupied, foreign-player, stale, and unknown actions are ignored', () => {
  const normal = initialGame();
  for (const index of [-1, 9, 42, 1.8, '0', NaN, null, undefined]) assert.equal(move(normal, index), normal);
  for (const player of ['O', null, 'Y']) assert.equal(move(normal, 0, { player }), normal);
  assert.equal(move(normal, 0, { roundId: normal.roundId - 1 }), normal);
  assert.equal(move(normal, 0, { roundId: normal.roundId + 1 }), normal);
  assert.equal(gameReducer(normal, { type: 'pass' }), normal);
  assert.equal(gameReducer(normal, { type: 'settings', mode: 'team', difficulty: 'ninja' }), normal);
  assert.equal(gameReducer(normal, null), normal);
  const played = move(normal, 0, { player: 'X', roundId: normal.roundId });
  assert.equal(move(played, 0), played);
  assert.equal(played.turn, 'O');
  assert.deepEqual(played.history, [{ index: 0, player: 'X' }]);
  assert.deepEqual(normal.board, empty());
});

test('new rounds alternate the opener and reject delayed CPU actions', () => {
  const current = move(initialGame({ scores: { X: 2, O: 1, draw: 3 } }), 4);
  const previousCPUAction = { type: 'move', index: 0, player: 'O', roundId: current.roundId };
  const restarted = gameReducer(current, { type: 'newRound' });
  assert.equal(restarted.starter, 'O');
  assert.equal(restarted.turn, 'O');
  assert.equal(restarted.roundId, current.roundId + 1);
  assert.deepEqual(restarted.scores, current.scores);
  assert.deepEqual(restarted.board, empty());
  assert.deepEqual(restarted.history, []);
  assert.equal(gameReducer(restarted, previousCPUAction), restarted);
  assert.equal(gameReducer(restarted, { type: 'newRound' }).turn, 'X');
  assert.equal(gameReducer(restarted, { type: 'newRound', starter: 'O' }).turn, 'O');
});

test('settings reset the board, preserving or clearing scores by explicit choice', () => {
  const oldGame = move(initialGame({ scores: { X: 2, O: 1, draw: 3 } }), 2);
  const state = gameReducer(oldGame, { type: 'settings', mode: 'local', difficulty: 'perfect', human: 'O', starter: 'O' });
  assert.equal(state.mode, 'local');
  assert.equal(state.difficulty, 'perfect');
  assert.equal(state.human, 'O');
  assert.equal(state.turn, 'O');
  assert.equal(state.roundId, oldGame.roundId + 1);
  assert.deepEqual(state.scores, oldGame.scores);
  assert.deepEqual(state.board, empty());
  const scoreReset = gameReducer(oldGame, { type: 'clearScores' });
  assert.deepEqual(scoreReset.scores, { X: 0, O: 0, draw: 0 });
  assert.equal(scoreReset.board, oldGame.board);
  assert.equal(scoreReset.roundId, oldGame.roundId);
  const freshSettings = gameReducer(oldGame, { type: 'settings', mode: 'local', preserveScores: false });
  assert.deepEqual(freshSettings.scores, { X: 0, O: 0, draw: 0 });
  assert.deepEqual(freshSettings.board, empty());
});

test('local undo removes one move without affecting scores', () => {
  const original = moves(initialGame({ mode: 'local', scores: { X: 1, O: 2 } }), [4, 2, 8]);
  const game = gameReducer(original, { type: 'undo' });
  assert.deepEqual(game.board, [null, null, 'O', null, 'X', null, null, null, null]);
  assert.equal(game.turn, 'X');
  assert.equal(game.history.length, 2);
  assert.equal(game.scores, original.scores);
  assert.equal(original.board[8], 'X');
  assert.equal(game.roundId, original.roundId + 1);
});

test('CPU undo rolls back to the human turn and invalidates delayed CPU replies', () => {
  const opening = initialGame({ human: 'O', starter: 'X' });
  const firstCPU = move(opening, 4);
  assert.equal(gameReducer(firstCPU, { type: 'undo' }), firstCPU);
  for (const game of [move(firstCPU, 2), moves(firstCPU, [2, 0])]) {
    const reverted = gameReducer(game, { type: 'undo' });
    assert.equal(reverted.turn, 'O');
    assert.equal(reverted.roundId, game.roundId + 1);
    assert.deepEqual(reverted.history, firstCPU.history);
    assert.deepEqual(reverted.board, firstCPU.board);
    const replayed = move(reverted, 1);
    assert.equal(gameReducer(replayed, { type: 'move', index: 0, player: 'X', roundId: game.roundId }), replayed);
    const legal = move(replayed, 0, { player: 'X', roundId: replayed.roundId });
    assert.equal(legal.turn, 'O');
  }
});

test('easy selects legal moves and smart takes immediate wins before blocking', () => {
  const board = Object.freeze(['X', 'X', null, 'O', 'O', null, null, null, null]);
  const result = chooseMove(board, 'X', 'easy', () => .99);
  assert.equal(board[result], null);
  assert.notEqual(chooseMove(board, 'X', 'easy', () => 0), result);
  assert.equal(chooseMove(board, 'X', 'smart', () => .99), 2);
  assert.equal(chooseMove(Object.freeze(['X', null, 'X', 'O', null, null, null, null, null]), 'O', 'smart'), 1);
  assert.equal(chooseMove(empty(), 'O', 'smart', () => 0), 4);
  assert.equal(chooseMove(['X','X','X','O','O',null,null,null,null],'O','perfect'), null);
  assert.equal(chooseMove(['X','O','X','X','O','O','O','X','X'],'O','easy'), null);
  assert.equal(chooseMove(empty(), 'Y', 'perfect'), null);
  assert.equal(chooseMove([null, null], 'X', 'smart'), null);
});

test('perfect cannot lose against any legal opponent move, for either mark and starter', () => {
  for (const player of ['X', 'O']) for (const starter of ['X', 'O']) {
    const visited = new Set();
    let outcomes = 0;
    let deepest = 0;
    function walk(board, turn, ply) {
      const key = board.map(cell => cell ?? '-').join('') + turn;
      if (visited.has(key)) return;
      visited.add(key);
      const { winner, draw } = evaluate(board);
      if (winner || draw) {
        outcomes++;
        deepest = Math.max(deepest, ply);
        assert.ok(draw || winner === player, `Perfect ${player} lost with ${starter} starting: ${key}`);
        return;
      }
      const legal = board.flatMap((cell, index) => cell === null ? [index] : []);
      const children = turn === player ? [chooseMove(Object.freeze(board), player, 'perfect')] : legal;
      assert.ok(children.every(index => legal.includes(index)));
      for (const index of children) {
        const child = board.slice();
        child[index] = turn;
        walk(child, turn === 'X' ? 'O' : 'X', ply + 1);
      }
    }
    walk(empty(), starter, 0);
    assert.ok(outcomes > 20);
    assert.equal(deepest, 9);
  }
});
