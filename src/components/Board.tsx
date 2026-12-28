import { currentPlayer } from '../game';
import type { Board as BoardState, Outcome } from '../game';

export type DisplayNames = { X: string; O: string };

type BoardProps = {
  board: BoardState;
  names: DisplayNames;
  outcome: Outcome;
  onCellSelect: (index: number) => void;
  onPlayAgain: () => void;
};

export default function Board({ board, names, outcome, onCellSelect, onPlayAgain }: BoardProps) {
  let statusText: string;
  if (outcome.status === 'won') {
    statusText = `${names[outcome.winner]} wins`;
  } else if (outcome.status === 'draw') {
    statusText = 'Draw';
  } else {
    statusText = `${names[currentPlayer(board)]} to move`;
  }

  const winningLine: readonly number[] = outcome.status === 'won' ? outcome.line : [];

  return (
    <div>
      <p className="status" aria-live="polite">
        {statusText}
      </p>
      <div className="board">
        {board.map((mark, index) => (
          <button
            key={index}
            type="button"
            className={
              winningLine.includes(index) ? 'cell winning-cell' : 'cell'
            }
            aria-label={`Cell ${index + 1}, ${mark ?? 'empty'}`}
            onClick={() => onCellSelect(index)}
          >
            {mark ?? ''}
          </button>
        ))}
      </div>
      {outcome.status !== 'playing' && (
        <button type="button" className="play-again" onClick={onPlayAgain}>
          Play again
        </button>
      )}
    </div>
  );
}
