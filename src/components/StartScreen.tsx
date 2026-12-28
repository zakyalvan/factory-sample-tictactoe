import { useState } from 'react';

type StartScreenProps = {
  onStart: (rawNames: { X: string; O: string }) => void;
};

export default function StartScreen({ onStart }: StartScreenProps) {
  const [xName, setXName] = useState('');
  const [oName, setOName] = useState('');

  return (
    <form
      className="start-screen"
      onSubmit={(event) => {
        event.preventDefault();
        onStart({ X: xName, O: oName });
      }}
    >
      <div className="field">
        <label htmlFor="player-x-name">Player X name</label>
        <input
          id="player-x-name"
          type="text"
          value={xName}
          onChange={(event) => setXName(event.target.value)}
          placeholder="Player X"
        />
      </div>
      <div className="field">
        <label htmlFor="player-o-name">Player O name</label>
        <input
          id="player-o-name"
          type="text"
          value={oName}
          onChange={(event) => setOName(event.target.value)}
          placeholder="Player O"
        />
      </div>
      <button type="submit">Start game</button>
    </form>
  );
}
