import { useEffect, useRef, useState } from 'react';
import { askSceptic, fetchExplanation, saveExplanation } from './api';
import { AutoTextarea } from './EditPanels';
import { EMPTY, SCEPTIC, scepticInput, toExplanation, type Explanation } from './explain';
import { computeStatuses, taskKey, type Course, type CourseNode, type Task } from './model';
import { toggleTask, useStore } from './store';

const SAVE_DELAY = 700;

/** The browser's copy exists only while the file is behind, so nothing typed is ever lost. */
function readUnsaved(key: string): Explanation | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? toExplanation(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Write an explanation from a blank page, then defend it against a sceptic. */
export function ExplainPage({ course, node, task }: { course: Course; node: CourseNode; task: Task }) {
  const progress = useStore().progress[course.id] ?? {};
  const locked = computeStatuses(course, progress).get(node.id) === 'locked';
  const done = Boolean(progress[taskKey(node.id, task.id)]);
  const back = `#/c/${course.id}/${node.id}`;
  const ref = { course: course.id, node: node.id, task: task.id };
  const unsavedKey = `skill-circuits:explanation:${course.id}/${node.id}/${task.id}`;

  const [doc, setDoc] = useState<Explanation | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'failed'>('saved');
  const [thinking, setThinking] = useState(false);
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  /** Whether the text changed since the last challenge (or since opening the page). */
  const [revised, setRevised] = useState(false);

  const latest = useRef<Explanation>(EMPTY);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Once the page is left, nothing here may write again: a newer visit could have newer text. */
  const open = useRef(true);

  const save = async () => {
    clearTimeout(timer.current);
    const sent = latest.current;
    setSaveState('saving');
    try {
      await saveExplanation(ref, sent);
      if (latest.current !== sent) return; // typed on meanwhile; that save is already queued
      localStorage.removeItem(unsavedKey);
      setSaveState('saved');
    } catch {
      if (!open.current) return; // still in the browser; the next visit saves it
      setSaveState('failed');
      clearTimeout(timer.current);
      timer.current = setTimeout(save, 5000);
    }
  };

  const change = (next: Explanation) => {
    latest.current = next;
    setDoc(next);
    localStorage.setItem(unsavedKey, JSON.stringify(next));
    clearTimeout(timer.current);
    timer.current = setTimeout(save, SAVE_DELAY);
  };

  useEffect(() => {
    let gone = false;
    open.current = true;
    const unsaved = readUnsaved(unsavedKey);
    if (unsaved) change(unsaved);
    else
      fetchExplanation(ref).then(
        (e) => {
          if (gone) return;
          latest.current = e ?? EMPTY;
          setDoc(latest.current);
        },
        (e: Error) => !gone && setLoadError(e.message),
      );
    return () => {
      gone = true;
      open.current = false;
      clearTimeout(timer.current);
      if (localStorage.getItem(unsavedKey)) save(); // leaving: don't wait for the timer
    };
  }, []);

  const challenge = async () => {
    setThinking(true);
    setChallengeError(null);
    try {
      const reply = await askSceptic(ref, latest.current);
      if (!open.current) return;
      change({ ...latest.current, rounds: [...latest.current.rounds, { at: new Date().toISOString(), ...reply }] });
      setRevised(false);
    } catch (e) {
      setChallengeError((e as Error).message);
    } finally {
      setThinking(false);
    }
  };

  const copyPrompt = async () => {
    await navigator.clipboard.writeText(`${SCEPTIC}\n\n---\n\n${scepticInput(course, node, task, latest.current)}`);
    setCopied(true);
  };

  const finish = () => {
    if (!done) toggleTask(course.id, node.id, task.id);
    location.hash = back;
  };

  const header = (
    <>
      <a href={back} className="back">
        ← {node.title}
      </a>
      <h1>{task.text}</h1>
    </>
  );
  if (locked)
    return (
      <div className="explain-page">
        {header}
        <p className="muted">This node is still locked. Finish the nodes before it first.</p>
      </div>
    );
  if (loadError)
    return (
      <div className="explain-page">
        {header}
        <pre className="error-box">Couldn't open your explanation: {loadError}</pre>
      </div>
    );
  if (!doc) return <div className="explain-page">{header}</div>;

  const last = doc.rounds.at(-1);
  const answer = (text: string) =>
    change({ ...doc, rounds: doc.rounds.map((r, i) => (i === doc.rounds.length - 1 ? { ...r, answer: text } : r)) });
  const canChallenge = Boolean(doc.text.trim()) && !thinking && (!last || revised || Boolean(last.answer?.trim()));
  const defended = doc.rounds.some((r) => r.holds || r.answer?.trim());

  return (
    <div className="explain-page">
      {header}
      <p className="muted small">
        Close the book and your notes. Start from the simplest thing you're sure of and build up from there.
      </p>
      <AutoTextarea
        className="explain-text"
        aria-label="Your explanation"
        placeholder="In your own words…"
        autoFocus={!doc.text}
        readOnly={thinking}
        value={doc.text}
        onChange={(e) => {
          setRevised(true);
          change({ ...doc, text: e.target.value });
        }}
      />

      {doc.rounds.map((r, i) => (
        <div key={r.at} className="round">
          <div className={`challenge ${r.holds ? 'holds' : ''}`}>
            <span className="challenge-label">{r.holds ? 'It holds' : 'Sceptic'}</span>
            <p>{r.challenge}</p>
          </div>
          {i === doc.rounds.length - 1 && !r.holds ? (
            <AutoTextarea
              className="answer"
              aria-label="Your answer"
              placeholder="Answer here, or fix your explanation above…"
              readOnly={thinking}
              value={r.answer ?? ''}
              onChange={(e) => answer(e.target.value)}
            />
          ) : (
            r.answer && <p className="answer-text">{r.answer}</p>
          )}
        </div>
      ))}

      {challengeError && (
        <div className="error-box" role="alert">
          <p>{challengeError}</p>
          <p>
            You can copy the sceptic's instructions with your explanation and paste them into any Claude chat instead.{' '}
            <button className="link" onClick={copyPrompt}>
              {copied ? 'Copied' : 'Copy'}
            </button>
          </p>
        </div>
      )}

      <div className="form-actions">
        <button className={last?.holds ? '' : 'primary'} disabled={!canChallenge} onClick={challenge}>
          {thinking ? 'Reading it…' : last ? 'Challenge again' : 'Challenge me'}
        </button>
        {done ? (
          <span className="status-pill completed">done</span>
        ) : defended ? (
          <button className={last?.holds ? 'primary' : ''} disabled={thinking} onClick={finish}>
            Mark as done
          </button>
        ) : (
          doc.text.trim() && (
            <button className="link" disabled={thinking} onClick={finish}>
              Finish without a challenge
            </button>
          )
        )}
        <span className="muted small save-state" role="status">
          {saveState === 'failed'
            ? "Can't reach the app's server. Your text is kept in this browser; retrying."
            : doc.text && (saveState === 'saving' ? 'Saving…' : 'Saved')}
        </span>
      </div>

      {done && task.points && (
        <details className="points">
          <summary>What a full explanation covers</summary>
          <ul>
            {task.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
