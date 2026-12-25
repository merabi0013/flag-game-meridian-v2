import { useEffect, useState } from 'react';
import { useLearningMode } from '../hooks/useLearningMode';

export function LearningToggle() {
  const [on, setOn] = useLearningMode();
  return (
    <label className="learn-toggle">
      <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
      <span>📖 Learning mode: read about each flag after you answer</span>
    </label>
  );
}

/** Renders nothing unless learning mode is on. Show it only once the answer is out. */
export function LearnPanel({ id, name }) {
  const [on] = useLearningMode();
  return on && id && name ? <Facts key={id} id={id} name={name} /> : null;
}

function Facts({ id, name }) {
  const [facts, setFacts] = useState(null);

  useEffect(() => {
    let live = true;
    // Loaded only when someone uses learning mode.
    import('../data/flagFacts.json')
      .then((m) => live && setFacts(m.default[id] || {}))
      .catch(() => live && setFacts({}));
    return () => {
      live = false;
    };
  }, [id]);

  if (!facts) return null;
  const found = facts.meaning || facts.history || facts.description;

  return (
    <section className="learn-panel" aria-label={`About the flag of ${name}`}>
      <h3>About the flag of {name}</h3>
      {facts.meaning && (
        <>
          <h4>What it represents</h4>
          <p>{facts.meaning}</p>
        </>
      )}
      {facts.history && (
        <>
          <h4>History</h4>
          <p>{facts.history}</p>
        </>
      )}
      {facts.description && (
        <>
          <h4>Design</h4>
          <p>{facts.description}</p>
        </>
      )}
      {found ? <small>Source: CIA World Factbook (archived 2026)</small> : <p>No verified information for this flag yet.</p>}
    </section>
  );
}
