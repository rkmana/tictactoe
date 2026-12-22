const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
const POSITIONS = [4, 0, 2, 6, 8, 1, 3, 5, 7]; // center, corners, edges
const EMPTY_SCORES = { X: 0, O: 0, draw: 0 };
const MARKS = ['X', 'O'];
const MODES = ['cpu', 'local'];
const DIFFICULTIES = ['easy', 'smart', 'perfect'];
const other = player => player === 'X' ? 'O' : 'X';
const cleanScore = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const nextScore = value => Math.min(Number.MAX_SAFE_INTEGER, value + 1);
const validBoard = board => Array.isArray(board) && board.length === 9
  && POSITIONS.every(index => board[index] === null || MARKS.includes(board[index]));

function evaluateBoard(board) {
  for (const [first, second, third] of LINES) {
    const winner = board[first];
    if (winner !== null && winner === board[second] && winner === board[third]) {
      return { winner, line: [first, second, third], draw: false };
    }
  }
  return { winner: null, line: null, draw: !board.includes(null) };
}

export function evaluate(board) {
  return validBoard(board) ? evaluateBoard(board) : { winner: null, line: null, draw: false };
}

export function initialGame({
  mode = 'cpu', difficulty = 'smart', starter = 'X', human = 'X', scores = EMPTY_SCORES,
} = {}) {
  const first = MARKS.includes(starter) ? starter : 'X';
  return {
    mode: MODES.includes(mode) ? mode : 'cpu',
    difficulty: DIFFICULTIES.includes(difficulty) ? difficulty : 'smart',
    human: MARKS.includes(human) ? human : 'X',
    starter: first,
    board: Array(9).fill(null),
    turn: first,
    winner: null,
    line: null,
    draw: false,
    scores: { X: cleanScore(scores?.X), O: cleanScore(scores?.O), draw: cleanScore(scores?.draw) },
    roundId: 1,
    history: [],
  };
}

function startRound(state, settings = {}) {
  return { ...initialGame({ ...state, ...settings }), roundId: state.roundId + 1 };
}

export function gameReducer(state, action) {
  if (!action) return state;
  switch (action.type) {
    case 'move': {
      const { index } = action;
      const player = action.player === undefined ? state.turn : action.player;
      if (state.winner || state.draw || player !== state.turn
        || (action.roundId !== undefined && action.roundId !== state.roundId)
        || !Number.isInteger(index) || index < 0 || index > 8 || state.board[index] !== null) {
        return state;
      }
      const board = state.board.slice();
      board[index] = player;
      const result = evaluateBoard(board);
      const scoreKey = result.winner || (result.draw ? 'draw' : null);
      return {
        ...state,
        ...result,
        board,
        turn: scoreKey ? player : other(player),
        scores: scoreKey ? { ...state.scores, [scoreKey]: nextScore(state.scores[scoreKey]) } : state.scores,
        history: [...state.history, { index, player }],
      };
    }
    case 'newRound':
      return startRound(state, {
        starter: MARKS.includes(action.starter) ? action.starter : other(state.starter),
      });
    case 'settings': {
      const changed = {};
      for (const [key, allowed] of [
        ['mode', MODES], ['difficulty', DIFFICULTIES], ['human', MARKS], ['starter', MARKS],
      ]) {
        if (allowed.includes(action[key])) changed[key] = action[key];
      }
      if (action.preserveScores === false) changed.scores = EMPTY_SCORES;
      if (Object.keys(changed).length === 0) return state;
      return startRound(state, changed);
    }
    case 'clearScores':
      return { ...state, scores: { ...EMPTY_SCORES } };
    case 'undo': {
      if (state.winner || state.draw || !state.history.length) return state;
      const { history } = state;
      let cut = history.length - 1;
      if (state.mode === 'cpu') {
        while (cut >= 0 && history[cut].player !== state.human) cut--;
        if (cut < 0) return state;
      }
      const board = state.board.slice();
      for (let i = cut; i < history.length; i++) board[history[i].index] = null;
      return {
        ...state,
        board,
        history: history.slice(0, cut),
        turn: history[cut].player,
        roundId: state.roundId + 1,
      };
    }
    default:
      return state;
  }
}

function sample(choices, random) {
  const roll = random();
  const index = Number.isFinite(roll) ? Math.max(0, Math.min(choices.length - 1, Math.floor(roll * choices.length))) : 0;
  return choices[index];
}

function immediateWin(board, player, choices) {
  for (const index of choices) {
    board[index] = player;
    const wins = evaluateBoard(board).winner === player;
    board[index] = null;
    if (wins) return index;
  }
  return null;
}

// Cache scores from the player-to-move perspective. A one-point decay each ply
// chooses quick wins and delays forced losses without depth-dependent keys.
const memory = new Map();
const flipScore = child => child === 0 ? 0 : -Math.sign(child) * (Math.abs(child) - 1);

function minimax(board, player) {
  const result = evaluateBoard(board);
  if (result.winner) return result.winner === player ? 100 : -100;
  if (result.draw) return 0;
  const key = board.map(cell => cell ?? '-').join('') + player;
  if (memory.has(key)) return memory.get(key);
  let best = -Infinity;
  for (const index of POSITIONS) {
    if (board[index] !== null) continue;
    board[index] = player;
    const score = flipScore(minimax(board, other(player)));
    board[index] = null;
    if (score > best) best = score;
  }
  memory.set(key, best);
  return best;
}

export function chooseMove(board, player, difficulty = 'smart', random = Math.random) {
  if (!validBoard(board) || !MARKS.includes(player)) return null;
  const { winner, draw } = evaluateBoard(board);
  if (winner || draw) return null;
  const choices = POSITIONS.filter(index => board[index] === null);
  if (difficulty === 'easy') return sample(choices, random);

  const working = board.slice();
  if (difficulty !== 'perfect') {
    const winningMove = immediateWin(working, player, choices);
    if (winningMove !== null) return winningMove;
    const blockingMove = immediateWin(working, other(player), choices);
    if (blockingMove !== null) return blockingMove;
    const roll = random();
    if (!Number.isFinite(roll) || roll < .72) {
      if (choices.includes(4)) return 4;
      const corners = choices.filter(index => index % 2 === 0);
      if (corners.length) return sample(corners, random);
    }
    return sample(choices, random);
  }

  let choice = null, best = -Infinity;
  for (const index of choices) {
    working[index] = player;
    const score = flipScore(minimax(working, other(player)));
    working[index] = null;
    if (score > best) {
      best = score;
      choice = index;
    }
  }
  return choice;
}
