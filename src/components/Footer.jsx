import SupportLink from './SupportLink';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <span>
          Meridian © 2026 <a href="https://github.com/merabi0013">Merabi (merabi0013)</a> ·{' '}
          <a href="https://github.com/merabi0013/flag-game-meridian-v2">Source</a> ·{' '}
          <a href="https://github.com/merabi0013/flag-game-meridian-v2/blob/main/LICENSING.md">AGPL-3.0</a> · flags via
          flagcdn.com
        </span>
        <SupportLink className="footer-support-link" />
      </div>
    </footer>
  );
}
