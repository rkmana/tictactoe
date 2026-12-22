import { useEffect, useReducer, useRef } from 'react'
import { chooseMove, gameReducer, initialGame } from './game.js'
import './App.css'

const KEY = 'gridline-game-v1'
const POSITIONS = ['Top left', 'Top middle', 'Top right', 'Middle left', 'Center', 'Middle right', 'Bottom left', 'Bottom middle', 'Bottom right']
const DIFFICULTIES = [
  ['easy', 'Easy', 'An easygoing opponent that plays open squares at random.'],
  ['smart', 'Smart', 'Looks for wins, blocks yours, and favors strong squares.'],
  ['perfect', 'Perfect', 'Plays optimally. A draw is the best you can force.'],
]
function restore() {
  try { return initialGame(JSON.parse(localStorage.getItem(KEY)) || {}) }
  catch { return initialGame() }
}
function markIcon(value) {
  return <svg viewBox="0 0 64 64" aria-hidden="true" className={'mark mark-' + value.toLowerCase()}>
    {value === 'X' ? <path d="M15 15l34 34m0-34L15 49" /> : <circle cx="32" cy="32" r="22" />}
  </svg>
}
function actionIcon(type) {
  return <svg className="action-icon" viewBox="0 0 24 24" aria-hidden="true">
    {type === 'undo' ? <path d="M10 6 5 11l5 5m-5-5h9a5 5 0 0 1 5 5v2" /> : <path d="M5 10a7.5 7.5 0 1 1 .5 6M5 5v5h5" />}
  </svg>
}
function App() {
  const [state, dispatch] = useReducer(gameReducer, undefined, restore)
  const cells = useRef([])
  const {board, turn, winner, line, draw, mode, difficulty, human, scores, history, starter, roundId} = state
  const cpu = mode === 'cpu'
  const finished = Boolean(winner || draw)
  const thinking = cpu && turn !== human && !finished
  const canUndo = !finished && history.some(move => !cpu || move.player === human)
  const roundNumber = scores.X + scores.O + scores.draw + (finished ? 0 : 1)
  const names = cpu ? { [human]: 'You', [human === 'X' ? 'O' : 'X']: 'Computer' } : { X: 'Player X', O: 'Player O' }
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ mode, difficulty, human, scores })) } catch { /* Game still runs if storage is unavailable. */ }
  }, [mode, difficulty, human, scores])
  useEffect(() => {
    if (!thinking) return
    const timer = setTimeout(() => {
      const index = chooseMove(board, turn, difficulty)
      if (index !== null && index >= 0) dispatch({ type: 'move', index, player: turn, roundId })
    }, 360)
    return () => clearTimeout(timer)
  }, [thinking, board, turn, difficulty, roundId])
  function settings(update) { dispatch({ type: 'settings', preserveScores: false, ...update }) }
  function squareKey(event, index) {
    const row = Math.floor(index / 3), col = index % 3
    const next = {
      ArrowRight: row * 3 + (col + 1) % 3,
      ArrowLeft: row * 3 + (col + 2) % 3,
      ArrowDown: ((row + 1) % 3) * 3 + col,
      ArrowUp: ((row + 2) % 3) * 3 + col,
      Home: 0,
      End: 8,
    }[event.key]
    if (next !== undefined) { event.preventDefault(); cells.current[next]?.focus() }
  }
  const headline = draw ? 'It’s a draw.' : winner
    ? cpu ? (winner === human ? 'You win!' : 'Computer wins.') : `${winner} wins!`
    : thinking ? 'Computer thinking…' : cpu ? 'Your move.' : `${turn}’s turn.`
  const statusDetail = draw ? 'All nine squares are filled.' : winner ? 'Three in a row. Nicely played.'
    : thinking ? `Playing as ${turn}` : `Place an ${turn} on an empty square.`
  return <main className="arena">
    <header className="mast">
      <div className="brand">
        <span className="brand-icon">{markIcon('X')}{markIcon('O')}</span>
        <span>GRIDLINE <small>ARCADE</small></span>
      </div>
      <span className="mast-meta"><span /> LOCAL PLAY · NO SIGN-IN</span>
    </header>

    <div className="layout">
      <section className="controls" aria-labelledby="game-title">
        <div className="intro-copy">
        <p className="eyebrow"><span>01</span> THE CLASSICS</p>
        <h1 id="game-title">Tic Tac <em>Toe.</em></h1>
        <p className="description">Three in a row. Outsmart the computer, or pass the screen to a friend.</p>
        </div>
        <div className="settings">
          <fieldset>
            <legend>Game mode</legend>
            <div className="segmented">
              <button type="button" aria-pressed={cpu} onClick={() => { if (!cpu) settings({mode:'cpu'}) }}>Vs computer</button>
              <button type="button" aria-pressed={!cpu} onClick={() => { if (cpu) settings({mode:'local'}) }}>Two players</button>
            </div>
          </fieldset>
          {cpu && <div className="cpu-settings">
            <label htmlFor="difficulty">Difficulty</label>
            <select id="difficulty" value={difficulty} aria-describedby="difficulty-note" onChange={e => settings({difficulty:e.target.value})}>
              {DIFFICULTIES.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            <p id="difficulty-note">{DIFFICULTIES.find(item => item[0] === difficulty)?.[2]}</p>
            <fieldset>
              <legend>Play as</legend>
              <div className="pick-mark">
                {['X','O'].map(mark => <button type="button" key={mark} aria-label={`Play as ${mark}`} aria-pressed={human === mark}
                  onClick={() => { if (human !== mark) settings({human:mark,starter:'X'}) }}>
                  {markIcon(mark)}<span>{mark}</span>
                </button>)}
              </div>
            </fieldset>
          </div>}
        </div>
      </section>

      <section className="playfield" aria-labelledby="board-title">
        <header className="board-head">
          <div>
            <p className="board-tag" id="board-title">ROUND {String(Math.max(1, roundNumber)).padStart(2, '0')}</p>
            <div role="status" aria-live="polite" aria-atomic="true">
              <h2>{headline}</h2><p>{statusDetail}</p>
            </div>
          </div>
          <span className="turn-chip" aria-hidden="true">{draw ? '—' : markIcon(winner || turn)}</span>
        </header>
        <div className={'board' + (finished ? ' finished' : '')} role="group" aria-label="Tic-tac-toe board">
          {board.map((value, index) => {
            const locked = Boolean(value || finished || thinking)
            return <button key={index} type="button" className={'cell' + (value ? ' occupied' : ' empty') + (line?.includes(index) ? ' winning' : '')}
              aria-label={`${POSITIONS[index]}, ${value || 'empty'}`} aria-disabled={locked}
              ref={node => { cells.current[index] = node }}
              onKeyDown={e => squareKey(e, index)}
              onClick={() => { if (!locked) dispatch({type:'move', index, player:turn, roundId}) }}>
              {value && markIcon(value)}
            </button>
          })}
        </div>
        <div className="round-actions">
          <button type="button" className="secondary" onClick={() => dispatch({type:'undo'})} disabled={!canUndo}>{actionIcon('undo')} Undo</button>
          <button type="button" className="primary" onClick={() => dispatch({type:'newRound'})}>{actionIcon('new')} New round</button>
        </div>
      </section>

      <aside className="side" aria-label="Scoreboard and controls">
        <section className="scoreboard">
          <div className="score-head"><h2>Scoreboard</h2><span>THIS BROWSER</span></div>
          <ul className="scores">
            {['X','O'].map(mark => <li key={mark}>{markIcon(mark)}<div>{names[mark]} <small>{mark}</small></div><strong aria-label={`${mark} wins ${scores[mark]}`}>{scores[mark]}</strong></li>)}
            <li><span className="draw-mark">=</span><div>Draws</div><strong aria-label={`Draws ${scores.draw}`}>{scores.draw}</strong></li>
          </ul>
          <button type="button" className="clear" disabled={scores.X + scores.O + scores.draw === 0} onClick={() => dispatch({type:'clearScores'})}>Clear scores</button>
        </section>
        <section className="tips">
          <span className="tip-icon" aria-hidden="true">↗</span>
          <h2>Play your way.</h2>
          <p>Tap any empty square, or use the arrow keys and Enter. New rounds alternate who goes first.</p>
          <small>THIS ROUND STARTED WITH {starter}</small>
        </section>
      </aside>
    </div>
    <footer className="footer"><span>GRIDLINE / TIC TAC TOE</span><span>BUILT BY RAHUL KUMAR MANNA</span></footer>
  </main>
}

export default App
