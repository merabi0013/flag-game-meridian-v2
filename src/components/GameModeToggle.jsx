export default function GameModeToggle({ mode, onChange, style, onStyleChange }) {
  return (
    <div className="option-group">
      <span className="option-label">Game mode</span>
      <div className="segmented">
        <button type="button" className={mode === 'solo' ? 'active' : ''} onClick={() => onChange('solo')}>
          Solo
        </button>
        <button type="button" className={mode === 'multiplayer' ? 'active' : ''} onClick={() => onChange('multiplayer')}>
          Multiplayer
        </button>
      </div>
      {mode === 'multiplayer' && (
        <>
          <div className="segmented multiplayer-style">
            <button type="button" className={style === 'toss' ? 'active' : ''} aria-pressed={style === 'toss'} onClick={() => onStyleChange('toss')}>
              Toss and Play
            </button>
            <button type="button" className={style === 'lobby' ? 'active' : ''} aria-pressed={style === 'lobby'} onClick={() => onStyleChange('lobby')}>
              Lobby
            </button>
          </div>
          <p className="admin-form-note">
            {style === 'toss' ? 'Take turns on this device.' : 'Each player uses their own device and joins with a code.'}
          </p>
        </>
      )}
    </div>
  );
}
