import { canSkip } from '../utils/gameLogic';
import FlagDisplay from './FlagDisplay';
import ProgressBar from './ProgressBar';
import ScoreDisplay from './ScoreDisplay';
import AnswerOption from './AnswerOption';
import AnswerInput from './AnswerInput';
import Button from './Button';
import { LearnPanel, LearningToggle } from './LearningMode';

/** The in-round view (progress, flag, answers), shared by normal and daily games. */
export function GameTopbar({ title, state }) {
  return (
          <div className="game-topbar">
            <div>
              <span className="eyebrow">{title}</span>
              <div className="game-progress">
                Flag {state.index + 1} of {state.questions.length}
              </div>
              <ProgressBar index={state.index} total={state.questions.length} />
            </div>
            <ScoreDisplay
              score={state.score}
              streak={state.streak}
              timerEnabled={state.timerEnabled}
              timeRemaining={state.timeRemaining}
            />
          </div>
  );
}

export function FlagCard({ state, country, pool, submitAnswer, useHint, skip, advance }) {
  const questionKey = state.questions?.[state.index]?.id;
  return (
            <div className="flag-card">
              <FlagDisplay country={country} />

              <div className="answer-zone">
                {state.difficulty === 'easy' ? (
                  <div className="mc-grid">
                    {(state.currentOptions || []).map((opt) => (
                      <AnswerOption
                        key={opt.id}
                        option={opt}
                        answered={state.answered}
                        isCorrectOption={state.answered && opt.id === state.lastAnswer?.countryId}
                        isChosenWrong={
                          state.answered &&
                          !state.lastAnswer?.correct &&
                          opt.id === state.lastAnswer?.chosenId
                        }
                        onSelect={(id) => {
                          if (state.answered) return;
                          submitAnswer(id);
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <AnswerInput
                    pool={pool}
                    difficulty={state.difficulty}
                    answered={state.answered}
                    lastAnswer={state.lastAnswer}
                    questionKey={questionKey}
                    onSubmit={submitAnswer}
                    onAdvance={advance}
                  />
                )}

                <div className={`feedback-line${state.lastHint && !state.answered ? ' hint' : state.answered ? (state.lastAnswer?.correct ? ' correct' : ' wrong') : ''}`}>
                  {state.answered
                    ? state.lastAnswer?.correct
                      ? `Correct — ${state.lastAnswer.countryName} (+${state.lastAnswer.gained})`
                      : `Not quite. That's ${state.lastAnswer?.countryName}.`
                    : state.lastHint?.type === 'text'
                    ? state.lastHint.text
                    : ''}
                </div>

                <div className="action-row">
                  <div className="action-row-left">
                    <Button variant="ghost" size="sm" disabled={state.answered || state.hintsUsedThisQuestion > 0} onClick={useHint}>
                      💡 Hint
                    </Button>
                    <Button variant="ghost" size="sm" disabled={!canSkip(state)} onClick={skip}>
                      Skip
                    </Button>
                  </div>
                  <Button variant="primary" disabled={!state.answered} onClick={advance}>
                    Next flag →
                  </Button>
                </div>
                <LearningToggle />
                {state.answered && <LearnPanel id={country.id} name={country.name} />}
              </div>
            </div>
  );
}
