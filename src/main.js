import { createBoard } from './board.js';

function showBoard(board, place) {
  const cells = board.map((mark, index) => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.setAttribute('role', 'img');
    cell.setAttribute('aria-label', `Cell ${index + 1}, ${mark ?? 'empty'}`);
    cell.textContent = mark ?? '';
    return cell;
  });
  place.replaceChildren(...cells);
}

showBoard(createBoard(), document.querySelector('#board'));
