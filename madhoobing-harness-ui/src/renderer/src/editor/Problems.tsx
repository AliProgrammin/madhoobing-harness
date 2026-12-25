// The Problems and Output panel under the editor, as in mock A: the problems that the
// project's check commands printed, and the full output of the last run. A check runs only
// when the person clicks Run checks; the host runs it under nice, one at a time, with a stop
// and a timeout.
import { useEffect } from 'react'
import type { CheckRun } from '@shared/types'
import { Ic } from './bits'
import { ago, emit, openFile, warn, type Session } from './model'

/** Read the last run and the commands once; follow a run while it runs. */
export function useChecks(s: Session): void {
  const running = s.checks?.status === 'running'
  useEffect(() => {
    void window.harness.checks.commands(s.id).then((r) => {
      s.checkCommands = r.ok ? r.data : []
      emit(s)
    })
    void window.harness.checks.state(s.id).then((r) => {
      if (r.ok && JSON.stringify(r.data) !== JSON.stringify(s.checks)) {
        s.checks = r.data
        emit(s)
      }
    })
  }, [s])
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => {
      void window.harness.checks.state(s.id).then((r) => {
        if (!r.ok || JSON.stringify(r.data) === JSON.stringify(s.checks)) return
        s.checks = r.data
        emit(s)
      })
    }, 700)
    return () => clearInterval(t)
  }, [s, running])
}

export async function runChecks(s: Session): Promise<void> {
  const r = await window.harness.checks.run(s.id)
  if (!r.ok) return warn(r.error)
  s.checks = r.data
  s.panel = true
  emit(s)
}

export function toggleProblems(s: Session): void {
  s.panel = !s.panel
  emit(s)
}

const STATUS: Record<CheckRun['status'], string> = {
  running: 'Running',
  passed: 'Passed',
  failed: 'Failed',
  stopped: 'Stopped',
  timeout: 'Timed out after 10 minutes',
}

export function ProblemsPanel({ s }: { s: Session }): React.JSX.Element {
  const run = s.checks
  const list = run?.problems ?? []
  const running = run?.status === 'running'
  const tab = (t: Session['panelTab']): void => {
    s.panelTab = t
    emit(s)
  }
  return (
    <section className="bpanel" aria-label="Problems and output">
      <div className="bp-head">
        <div className="bp-tabs" role="tablist">
          <button role="tab" aria-selected={s.panelTab === 'problems'} onClick={() => tab('problems')}>
            Problems <span className="bp-count">{run ? list.length : ''}</span>
          </button>
          <button role="tab" aria-selected={s.panelTab === 'output'} onClick={() => tab('output')}>
            Output
          </button>
        </div>
        <span className="spacer" />
        {run && (
          <span className={`bp-state ${run.status}`} title={new Date(run.startedAt).toLocaleString()}>
            {running ? <span className="live" /> : null}
            {STATUS[run.status]}
            {!running && ` · ${ago(run.startedAt)}`}
          </span>
        )}
        {running ? (
          <button className="btn btn-sm bp-run" onClick={() => void window.harness.checks.stop()}>
            <Ic name="stop" size={12} />
            Stop
          </button>
        ) : (
          <button
            className="btn btn-sm bp-run"
            disabled={!s.checkCommands?.length}
            title={s.checkCommands?.length ? `Runs ${s.checkCommands.map((c) => c.command).join(', then ')}` : 'This project names no check commands'}
            onClick={() => void runChecks(s)}
          >
            <Ic name="play" size={12} />
            Run checks
          </button>
        )}
        <button className="iconbtn" aria-label="Close panel" title="Close panel" onClick={() => toggleProblems(s)}>
          <Ic name="x" size={12} />
        </button>
      </div>
      <div className="bp-body scroll">
        {s.panelTab === 'problems' ? (
          list.length ? (
            list.map((p, i) => (
              <button
                key={i}
                className="pb"
                title={`${p.path}:${p.line}:${p.col}`}
                onClick={() => void openFile(s, p.path, { line: p.line, col: p.col, loose: true })}
              >
                <span className={`sev ${p.sev}`} title={p.sev === 'err' ? 'Error' : 'Warning'}>
                  <Ic name={p.sev} size={14} />
                </span>
                <b>{p.message}</b>
                {p.code && <em>{p.code}</em>}
                <span className="loc">
                  {p.path.split('/').pop()}:{p.line}:{p.col}
                </span>
              </button>
            ))
          ) : (
            <p className="bp-none">{none(s)}</p>
          )
        ) : run ? (
          run.steps.map((step, i) => (
            <div key={i} className="bp-step">
              <div className={`out cmd${step.exitCode ? ' error' : ''}`}>
                <span>{step.label}</span>$ {step.command}
                <i>
                  {step.exitCode !== null
                    ? ` · exit ${step.exitCode} · ${(step.ms / 1000).toFixed(1)} s`
                    : running && !run.steps.slice(0, i).some((x) => x.exitCode === null)
                      ? ' · running'
                      : running
                        ? ' · waiting'
                        : ' · not finished'}
                </i>
              </div>
              {step.output && <div className="out">{step.output}</div>}
            </div>
          ))
        ) : (
          <p className="bp-none">No check has run in this session yet.</p>
        )}
      </div>
    </section>
  )
}

function none(s: Session): string {
  const run = s.checks
  if (!s.checkCommands) return 'Reading the check commands of this project.'
  if (!s.checkCommands.length)
    return 'This project names no check commands. Write them in the "## Commands" section of README.md, or add a typecheck or lint script to package.json.'
  if (!run) return `No check has run yet. Run checks runs ${s.checkCommands.map((c) => c.command).join(', then ')}.`
  if (run.status === 'running') return 'The checks run. Problems show here when each command ends.'
  if (run.status === 'passed') return 'No problems. Each check exited 0.'
  if (run.status === 'failed') return 'The checks failed, but no line named a file of this project. The Output tab has the full text.'
  return `${STATUS[run.status]}. The Output tab has the text so far.`
}
