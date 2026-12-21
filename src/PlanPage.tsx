import { useMemo, useState } from 'react';
import { canEdit, saveFile } from './api';
import { statusText } from './DeadlinePanel';
import { computeStatuses, isGroup, type Course, type NodeStatus, type Progress } from './model';
import { buildPlan, type Plan, type PlanDay } from './planner';
import {
  WEEKDAYS,
  addDays,
  budgetOn,
  fmtDay,
  fmtMinutes,
  fromDate,
  scheduleToYaml,
  toDate,
  today,
  type Availability,
} from './schedule';
import { putAvailability, useStore, validCourses } from './store';
import { TaskItemView } from './Tasks';

/** Estimated minutes of work checked off per day, from the check timestamps. */
function doneByDay(courses: Course[], progress: Record<string, Progress>): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of courses) {
    const p = progress[c.id] ?? {};
    for (const n of c.nodes)
      for (const item of n.tasks)
        for (const t of isGroup(item) ? item.anyOf : [item]) {
          const at = p[`${n.id}/${t.id}`];
          if (!at) continue;
          const d = toDate(new Date(at));
          out.set(d, (out.get(d) ?? 0) + (t.minutes ?? 30));
        }
  }
  return out;
}

export function usePlan(): { plan: Plan; courses: Course[]; progress: Record<string, Progress>; statusOf: (c: string, n: string) => NodeStatus } {
  const store = useStore();
  return useMemo(() => {
    const courses = validCourses(store);
    const plan = buildPlan(courses, store.progress, store.availability, today());
    const statuses = new Map(courses.map((c) => [c.id, computeStatuses(c, store.progress[c.id] ?? {})]));
    return {
      plan,
      courses,
      progress: store.progress,
      statusOf: (c: string, n: string) => statuses.get(c)?.get(n) ?? 'locked',
    };
  }, [store]);
}

export function DayAgenda({ day }: { day: PlanDay }) {
  const { courses, progress, statusOf } = usePlan();
  const title = (id: string) => courses.find((c) => c.id === id)?.title ?? id;
  // Label each run of tasks from the same node once.
  let prev = '';
  const header = (courseId: string, nodeId: string, nodeTitle: string) => {
    const key = `${courseId}/${nodeId}`;
    if (key === prev) return null;
    prev = key;
    return (
      <a className="agenda-node" href={`#/c/${courseId}/${nodeId}`}>
        {title(courseId)} · {nodeTitle}
      </a>
    );
  };
  return (
    <div className="agenda-day-items">
      {day.done.map((e) => (
        <div key={`d-${e.courseId}/${e.node.id}/${e.task.id}`} className="agenda-item">
          {header(e.courseId, e.node.id, e.node.title)}
          <TaskItemView courseId={e.courseId} node={e.node} item={e.task} progress={progress[e.courseId] ?? {}} />
        </div>
      ))}
      {day.items.map((it, i) => (
        <div key={i} className="agenda-item">
          {header(it.courseId, it.node.id, it.node.title)}
          <TaskItemView
            courseId={it.courseId}
            node={it.node}
            item={it.item}
            progress={progress[it.courseId] ?? {}}
            disabled={statusOf(it.courseId, it.node.id) === 'locked'}
            minutes={it.minutes}
            suffix={it.part ? `(part ${it.part.index} of ${it.part.count})` : undefined}
          />
        </div>
      ))}
      {day.items.length === 0 && day.done.length === 0 && <div className="muted small">Nothing planned.</div>}
    </div>
  );
}

export function PlanPage() {
  const store = useStore();
  const { plan, courses, progress } = usePlan();
  const [showAll, setShowAll] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const start = today();
  const done = useMemo(() => doneByDay(courses, progress), [courses, progress]);

  const sumDone = (days: number) => {
    let s = 0;
    for (let i = 0; i < days; i++) s += done.get(addDays(start, -i)) ?? 0;
    return s;
  };

  const days = showAll ? plan.days : plan.days.slice(0, 14);
  const deadlines = [...plan.deadlines].sort((a, b) => a.deadline.date.localeCompare(b.deadline.date));

  return (
    <div className="list-page plan-page">
      <header className="list-header">
        <div>
          <a href="#/" className="back">
            ← Courses
          </a>
          <h1>Plan</h1>
        </div>
        <div className="stats">
          <div>
            <strong>{fmtMinutes(sumDone(1))}</strong>
            <span>today</span>
          </div>
          <div>
            <strong>{fmtMinutes(sumDone(7))}</strong>
            <span>last 7 days</span>
          </div>
          <div>
            <strong>{fmtMinutes(sumDone(30))}</strong>
            <span>last 30 days</span>
          </div>
        </div>
      </header>
      <p className="muted small">Times are task estimates for what you checked off, not a stopwatch.</p>

      <section>
        <h2>Deadlines</h2>
        {deadlines.length === 0 && (
          <p className="muted">No deadlines yet. Open a course and click Deadlines to add one; the daily plan appears here.</p>
        )}
        <div className="deadline-table">
          {deadlines.map((s, i) => (
            <a key={s.key} className={`deadline-row stagger ${s.state}`} style={{ '--i': i } as React.CSSProperties} href={`#/c/${s.courseId}`} onClick={() => localStorage.setItem(`skill-circuits:focus:${s.courseId}`, s.deadline.id)}>
              <span className="dl-date">{fmtDay(s.deadline.date)}</span>
              <span className="dl-title">
                {s.deadline.title} <span className="muted">· {s.courseTitle}</span>
              </span>
              <span className="dl-state">{statusText(s)}</span>
              <span className="dl-left muted">{s.remaining > 0 ? fmtMinutes(s.remaining) : ''}</span>
            </a>
          ))}
        </div>
      </section>

      {deadlines.length > 0 && (
        <section>
          <h2>Day by day</h2>
          <div className="agenda">
            {days.map((d, i) => (
              <div key={d.date} className={`agenda-day stagger ${d.date === start ? 'today' : ''}`} style={{ '--i': i + 2 } as React.CSSProperties}>
                <div className="agenda-date">
                  <strong>{d.date === start ? 'Today' : fmtDay(d.date)}</strong>
                  <span className="muted small">
                    {d.budget === 0 ? 'day off' : `${fmtMinutes(d.planned + d.done.reduce((s, e) => s + e.minutes, 0))} / ${fmtMinutes(d.budget)}`}
                  </span>
                </div>
                <DayAgenda day={d} />
              </div>
            ))}
          </div>
          {plan.days.length > 14 && (
            <button className="link" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Show 2 weeks' : `Show all ${plan.days.length} days`}
            </button>
          )}
        </section>
      )}

      <section>
        <h2>Calendar</h2>
        <p className="muted small">
          Past days show what you checked off; coming days show planned work against your available time.
          {canEdit && ' Click a day to change how much time you have that day.'}
        </p>
        <Calendar plan={plan} done={done} availability={store.availability} selected={selectedDay} onSelect={setSelectedDay} />
        {selectedDay && <DayEditor date={selectedDay} availability={store.availability} plan={plan} onClose={() => setSelectedDay(null)} />}
      </section>

      <section>
        <h2>Weekly study time</h2>
        <WeeklyEditor availability={store.availability} />
      </section>
    </div>
  );
}

function Calendar({
  plan,
  done,
  availability,
  selected,
  onSelect,
}: {
  plan: Plan;
  done: Map<string, number>;
  availability: Availability;
  selected: string | null;
  onSelect: (d: string) => void;
}) {
  const start = today();
  const lastDeadline = plan.deadlines.reduce((m, s) => (s.deadline.date > m ? s.deadline.date : m), start);
  const lastPlanned = plan.days.length ? plan.days[plan.days.length - 1].date : start;
  const end = [lastDeadline, lastPlanned, addDays(start, 27)].sort().pop()!;
  const months: Date[] = [];
  for (let d = new Date(fromDate(start).getFullYear(), fromDate(start).getMonth(), 1); toDate(d) <= end && months.length < 6; d.setMonth(d.getMonth() + 1))
    months.push(new Date(d));

  const planned = new Map(plan.days.map((d) => [d.date, d.planned + d.done.reduce((s, e) => s + e.minutes, 0)]));
  const deadlinesOn = new Map<string, string[]>();
  for (const s of plan.deadlines) deadlinesOn.set(s.deadline.date, [...(deadlinesOn.get(s.deadline.date) ?? []), s.deadline.title]);

  return (
    <div className="calendar">
      {months.map((m) => {
        const first = toDate(m);
        const offset = (m.getDay() + 6) % 7;
        const daysIn = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
        return (
          <div key={first} className="cal-month">
            <div className="cal-title">{m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</div>
            <div className="cal-grid">
              {WEEKDAYS.map((w) => (
                <div key={w} className="cal-wd">
                  {w}
                </div>
              ))}
              {Array.from({ length: offset }, (_, i) => (
                <div key={`e${i}`} />
              ))}
              {Array.from({ length: daysIn }, (_, i) => {
                const date = addDays(first, i);
                const past = date < start;
                const budget = budgetOn(availability, date);
                const value = past ? (done.get(date) ?? 0) : (planned.get(date) ?? 0);
                const dls = deadlinesOn.get(date);
                const fill = budget ? Math.min(1, value / budget) : value ? 1 : 0;
                return (
                  <button
                    key={date}
                    className={`cal-day ${past ? 'past' : ''} ${date === start ? 'today' : ''} ${budget === 0 ? 'off' : ''} ${
                      date in availability.overrides ? 'override' : ''
                    } ${selected === date ? 'selected' : ''}`}
                    disabled={!canEdit || past}
                    title={`${fmtDay(date)} · ${past ? 'done' : 'planned'} ${fmtMinutes(value)} of ${fmtMinutes(budget)}${dls ? ` · due: ${dls.join(', ')}` : ''}`}
                    onClick={() => onSelect(date)}
                  >
                    <span className="cal-num">{i + 1}</span>
                    {dls && <span className="cal-flag">⚑</span>}
                    {value > 0 && <span className="cal-min">{fmtMinutes(value)}</span>}
                    <span className="cal-fill" style={{ height: `${fill * 100}%` }} />
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

async function saveAvailability(a: Availability) {
  await saveFile('schedule.yaml', scheduleToYaml(a));
  putAvailability(a);
}

function DayEditor({ date, availability, plan, onClose }: { date: string; availability: Availability; plan: Plan; onClose: () => void }) {
  const override = availability.overrides[date];
  const [value, setValue] = useState(String(budgetOn(availability, date)));
  const [error, setError] = useState<string | null>(null);
  const day = plan.days.find((d) => d.date === date);
  const set = async (minutes: number | null) => {
    const overrides = { ...availability.overrides };
    if (minutes === null) delete overrides[date];
    else overrides[date] = minutes;
    try {
      await saveAvailability({ ...availability, overrides });
      if (minutes === null) setValue(String(availability.weekly[WEEKDAYS[(fromDate(date).getDay() + 6) % 7]]));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <div className="day-editor">
      <div className="day-editor-head">
        <strong>{fmtDay(date)}</strong>
        <button className="icon" onClick={onClose}>
          ✕
        </button>
      </div>
      {canEdit && (
        <div className="day-editor-row">
          <span>Time available</span>
          <input type="number" min={0} step={15} value={value} onChange={(e) => setValue(e.target.value)} />
          <span className="muted small">min</span>
          <button onClick={() => set(Math.max(0, Number(value) || 0))}>Set</button>
          <button onClick={() => set(0)}>Day off</button>
          {override !== undefined && (
            <button className="ghost" onClick={() => set(null)}>
              Use weekly default
            </button>
          )}
        </div>
      )}
      {error && <pre className="error-box">{error}</pre>}
      {day && <DayAgenda day={day} />}
    </div>
  );
}

function WeeklyEditor({ availability }: { availability: Availability }) {
  const [weekly, setWeekly] = useState(availability.weekly);
  const [state, setState] = useState<string | null>(null);
  const dirty = WEEKDAYS.some((d) => weekly[d] !== availability.weekly[d]);
  const total = WEEKDAYS.reduce((s, d) => s + weekly[d], 0);
  return (
    <div className="weekly">
      <div className="weekly-grid">
        {WEEKDAYS.map((d) => (
          <label key={d}>
            <span>{d}</span>
            <input
              type="number"
              min={0}
              step={15}
              disabled={!canEdit}
              value={weekly[d]}
              onChange={(e) => setWeekly({ ...weekly, [d]: Math.max(0, Number(e.target.value) || 0) })}
            />
          </label>
        ))}
      </div>
      <div className="muted small">
        {fmtMinutes(total)} per week (minutes per day).
        {!canEdit && ' Run the app with npm run dev to change this.'}
      </div>
      {canEdit && (
        <div className="form-actions">
          <button
            className="primary"
            disabled={!dirty}
            onClick={async () => {
              try {
                await saveAvailability({ ...availability, weekly });
                setState('Saved');
              } catch (e) {
                setState((e as Error).message);
              }
            }}
          >
            Save
          </button>
          {state && <span className="muted small">{state}</span>}
        </div>
      )}
    </div>
  );
}
