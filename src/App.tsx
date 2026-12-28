import { useState } from 'react';
import Board from './components/Board';
import type { DisplayNames } from './components/Board';
import StartScreen from './components/StartScreen';
import { applyMove, createBoard, evaluate } from './game';
import type { Board as BoardState } from './game';

export default function App() {
  const [names, setNames] = useState<DisplayNames | null>(null);
  const [board, setBoard] = useState<BoardState>(() => createBoard());

  if (names === null) {
    return (
      <main>
        <h1>Tic-tac-toe</h1>
        <StartScreen
          onStart={(raw) => {
            const x = raw.X.trim();
            const o = raw.O.trim();
            setNames({
              X: x === '' ? 'Player X' : x,
              O: o === '' ? 'Player O' : o,
            });
            setBoard(createBoard());
          }}
        />
      </main>
    );
  }

  const outcome = evaluate(board);

  return (
    <main>
      <h1>Tic-tac-toe</h1>
      <Board
        board={board}
        names={names}
        outcome={outcome}
        onCellSelect={(index) => setBoard((current) => applyMove(current, index))}
        onPlayAgain={() => setBoard(createBoard())}
      />
    </main>
  );
}
