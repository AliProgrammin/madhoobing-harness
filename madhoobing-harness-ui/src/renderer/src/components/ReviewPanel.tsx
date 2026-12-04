import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { useStore } from '../store'
import { Icon } from '../icons'
import {
  answeredQuestions,
  formatReviewFeedback,
  questionBlockCount,
  parsePlan,
  resolvePlanAssetUrl,
  type DecisionOption,
  type PlanBlock,
  type PlanSection,
} from '@shared/plan'
import type { PlanComment, PlanDecision, PlanDetail, PlanSummary, Project } from '@shared/types'

interface DraftComment extends PlanComment {
  uid: string
}

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5]
/** The question page, when `factory status` names no page. */
const QUESTION_PAGE = '.factory/plans/questions.md'

function nextZoom(current: number, dir: 'in' | 'out' | 'reset'): number {
  if (dir === 'reset') return 1
  if (dir === 'in') return ZOOM_STEPS.find((z) => z > current + 0.01) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]
  return [...ZOOM_STEPS].reverse().find((z) => z < current - 0.01) ?? ZOOM_STEPS[0]
}

function ago(ms: number): string {
  const m = Math.round((Date.now() - ms) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`
}

function formatWhen(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

let uidSeq = 1
const makeUid = (): string => `c-${uidSeq++}-${Date.now()}`

/** Sanitize rendered markdown for plan sections, allowing local file:// images only when they
 *  came from resolvePlanAssetUrl inside this project. */
function renderPlanMarkdown(text: string, assetsBaseUrl: string): string {
  const html = marked.parse(text, { async: false }) as string
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'script', 'iframe'],
    FORBID_ATTR: ['style'],
  })
  if (!assetsBaseUrl || !clean.includes('<img')) return clean
  // Rewrite any inline markdown <img> relative src values cleanly.
  const doc = new DOMParser().parseFromString(clean, 'text/html')
  for (const img of Array.from(doc.querySelectorAll('img'))) {
    const rawSrc = img.getAttribute('src') ?? ''
    const resolved = resolvePlanAssetUrl(rawSrc, assetsBaseUrl)
    if (resolved) img.setAttribute('src', resolved)
    else img.removeAttribute('src')
  }
  return doc.body.innerHTML
}

/** Keep track of the document theme so Mermaid diagrams match dark/light mode live. */
function useThemeMode(): 'dark' | 'light' {
  const [mode, setMode] = useState<'dark' | 'light'>(() =>
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  )
  useEffect(() => {
    const obs = new MutationObserver(() => {
      setMode(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
    })
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => obs.disconnect()
  }, [])
  return mode
}

/** Serialize Mermaid renders one at a time because mermaid.initialize mutates global config. */
let mermaidQueue: Promise<unknown> = Promise.resolve()
let mermaidRenderId = 1

async function renderMermaidLocal(code: string, mode: 'dark' | 'light'): Promise<string> {
  const run = async (): Promise<string> => {
    const mod = await import('mermaid')
    const mermaid = mod.default
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: mode === 'dark' ? 'dark' : 'default',
      fontFamily: 'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif',
      flowchart: { htmlLabels: true, curve: 'basis' },
    })
    const id = `harness-mmd-${mermaidRenderId++}`
    const { svg } = await mermaid.render(id, code)
    return svg
  }
  const task = mermaidQueue.then(run, run)
  mermaidQueue = task.catch(() => {})
  return task
}

export const ReviewPanel = memo(function ReviewPanel({ project }: { project: Project }): React.JSX.Element {
  const states = useStore((s) => s.states)
  const pendingPlan = useStore((s) => s.pendingPlan)
  const set = useStore((s) => s.set)
  const say = useStore((s) => s.say)
  const warn = useStore((s) => s.warn)
  const refresh = useStore((s) => s.refresh)
  const openFile = useStore((s) => s.openFile)
  const openInBrowser = useStore((s) => s.openInBrowser)
  const openQuestions = useStore((s) => s.openQuestions)
  const state = states[project.id]
  const themeMode = useThemeMode()
  // The question page has cards that only Interrogator draws, and the CLI writes it fresh when
  // it opens. So this tab never draws that file: its entry opens the real page, as the chip does.
  const questionPage = state?.questions?.page ?? QUESTION_PAGE
  const isQuestionPage = useCallback((rel: string | null | undefined): boolean =>
    !!rel && (rel === questionPage || rel === QUESTION_PAGE), [questionPage])

  const [plans, setPlans] = useState<PlanSummary[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [detail, setDetail] = useState<PlanDetail | null>(null)
  const [loadingPlan, setLoadingPlan] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(true)

  // Interactive review draft state for the currently open plan
  const [choices, setChoices] = useState<Record<string, string>>({})
  const [customActive, setCustomActive] = useState<Record<string, boolean>>({})
  const [comments, setComments] = useState<DraftComment[]>([])
  const [summaryNote, setSummaryNote] = useState('')
  const [showGeneralComposer, setShowGeneralComposer] = useState(false)
  const [submitting, setSubmitting] = useState<PlanDecision | null>(null)

  // Inline annotation composer state (keyed by section heading)
  const [annotating, setAnnotating] = useState<{ section: string; quote: string } | null>(null)
  const [editingUid, setEditingUid] = useState<string | null>(null)

  // Fullscreen modal state for diagrams and Mermaid SVGs
  const [fullscreen, setFullscreen] = useState<{
    title: string
    section: string
    kind: 'mermaid' | 'image'
    svg?: string
    src?: string
  } | null>(null)

  const hydratedKeyRef = useRef<string>('')
  const scrollRef = useRef<HTMLDivElement>(null)

  // Read through refs: a new value of either must not reload the list and lose the selection.
  const pendingRef = useRef(pendingPlan)
  pendingRef.current = pendingPlan
  const questionPageRef = useRef(isQuestionPage)
  questionPageRef.current = isQuestionPage
  const loadList = useCallback(async (): Promise<void> => {
    const r = await window.harness.plans.list(project.id)
    if (!r.ok) {
      setPlans([])
      setLoadError(r.error)
      return
    }
    setLoadError('')
    const list = r.data
    setPlans(list)
    setSelected((cur) => {
      const pending = pendingRef.current
      if (pending && list.some((p) => p.relPath === pending)) return pending
      if (cur && list.some((p) => p.relPath === cur)) return cur
      const plans = list.filter((p) => !questionPageRef.current(p.relPath))
      const waiting = plans.find((p) => p.waiting)
      return waiting?.relPath ?? plans[0]?.relPath ?? list[0]?.relPath ?? null
    })
  }, [project.id])

  // Clear pendingPlan once consumed
  useEffect(() => {
    if (!pendingPlan || !plans) return
    if (plans.some((p) => p.relPath === pendingPlan)) {
      setSelected(pendingPlan)
      set('pendingPlan', null)
    } else if (plans.length > 0) {
      set('pendingPlan', null)
    }
  }, [pendingPlan, plans, set])

  // Initial load + live reload when `.factory/plans` or `.factory/state/review.json` changes
  useEffect(() => {
    setPlans(null)
    setSelected(null)
    setDetail(null)
    hydratedKeyRef.current = ''
    void loadList()
    const off = window.harness.on('project:changed', (id: string) => {
      if (id === project.id) void loadList()
    })
    return off
  }, [project.id, loadList])

  // Read the selected plan
  const loadDetail = useCallback(async (relPath: string): Promise<void> => {
    setLoadingPlan(true)
    const r = await window.harness.plans.read(project.id, relPath)
    setLoadingPlan(false)
    if (!r.ok) {
      setLoadError(r.error)
      return
    }
    setLoadError('')
    setDetail(r.data)
  }, [project.id])

  useEffect(() => {
    if (!selected || isQuestionPage(selected)) {
      setDetail(null)
      return
    }
    void loadDetail(selected)
  }, [selected, loadDetail, isQuestionPage])

  // Also refresh active plan when plans list changes (e.g. .review.json updated or file edited)
  const selectedSummary = useMemo(() => plans?.find((p) => p.relPath === selected) ?? null, [plans, selected])
  useEffect(() => {
    if (!selected || !selectedSummary || isQuestionPage(selected)) return
    void loadDetail(selected)
  }, [selected, selectedSummary?.mtime, selectedSummary?.waiting, selectedSummary?.decision, loadDetail, isQuestionPage])

  const parsed = useMemo(() => (detail ? parsePlan(detail.content, detail.title) : null), [detail])

  // Hydrate choices & comments when opening a plan or when a fresh saved review arrives
  useEffect(() => {
    if (!detail || !parsed) return
    const hydrateKey = `${project.id}:${detail.relPath}:${detail.review?.at ?? 'none'}`
    if (hydratedKeyRef.current === hydrateKey) return
    hydratedKeyRef.current = hydrateKey

    const nextChoices: Record<string, string> = {}
    const nextCustom: Record<string, boolean> = {}
    for (const d of parsed.decisions) {
      const checked = d.options.find((o) => o.checked)
      if (checked) nextChoices[d.key] = checked.value
    }
    if (detail.review?.choices) {
      for (const [k, v] of Object.entries(detail.review.choices)) {
        nextChoices[k] = v
        const dec = parsed.decisions.find((d) => d.key === k)
        if (dec && v && !dec.options.some((o) => o.value === v)) {
          nextCustom[k] = true
        }
      }
    }
    setChoices(nextChoices)
    setCustomActive(nextCustom)
    setComments(
      (detail.review?.comments ?? []).map((c) => ({
        uid: makeUid(),
        section: c.section,
        ...(c.quote ? { quote: c.quote } : {}),
        text: c.text,
      })),
    )
    setSummaryNote('')
    setShowGeneralComposer(false)
    setAnnotating(null)
    setEditingUid(null)
  }, [project.id, detail, parsed])

  // Modal Escape key & store modal flag
  useEffect(() => {
    if (!fullscreen) return
    set('modal', true)
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setFullscreen(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      set('modal', false)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [fullscreen, set])

  const addComment = useCallback((section: string, quote: string, text: string) => {
    const cleanText = text.trim()
    if (!cleanText) return
    setComments((prev) => [
      ...prev,
      { uid: makeUid(), section, ...(quote.trim() ? { quote: quote.trim() } : {}), text: cleanText },
    ])
    setAnnotating(null)
  }, [])

  const updateComment = useCallback((uid: string, text: string) => {
    const cleanText = text.trim()
    if (!cleanText) return
    setComments((prev) => prev.map((c) => (c.uid === uid ? { ...c, text: cleanText } : c)))
    setEditingUid(null)
  }, [])

  const deleteComment = useCallback((uid: string) => {
    setComments((prev) => prev.filter((c) => c.uid !== uid))
    setEditingUid((cur) => (cur === uid ? null : cur))
  }, [])

  const selectOption = useCallback((key: string, value: string) => {
    setCustomActive((prev) => ({ ...prev, [key]: false }))
    setChoices((prev) => ({ ...prev, [key]: value }))
  }, [])

  const selectCustom = useCallback((key: string, value: string) => {
    setCustomActive((prev) => ({ ...prev, [key]: true }))
    setChoices((prev) => ({ ...prev, [key]: value }))
  }, [])

  const scrollToSection = useCallback((sectionId: string) => {
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-section-id="${CSS.escape(sectionId)}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const submit = useCallback(
    async (decision: PlanDecision) => {
      if (!detail || !parsed) return
      const activeChoices: Record<string, string> = {}
      for (const [k, v] of Object.entries(choices)) {
        if (v.trim()) activeChoices[k] = v.trim()
      }
      const cleanComments: PlanComment[] = comments.map(({ section, quote, text }) => ({
        section,
        ...(quote ? { quote } : {}),
        text,
      }))

      if (decision === 'annotated' && cleanComments.length === 0 && !summaryNote.trim() && Object.keys(activeChoices).length === 0) {
        setShowGeneralComposer(true)
        return
      }

      const feedback = formatReviewFeedback({
        title: parsed.title,
        decision,
        choices: activeChoices,
        comments: cleanComments,
        summaryNote,
      })

      setSubmitting(decision)
      const r = await window.harness.plans.submit(project.id, detail.relPath, {
        title: parsed.title,
        decision,
        choices: activeChoices,
        comments: cleanComments,
        feedback,
      })
      setSubmitting(null)
      if (!r.ok) {
        warn(r.error)
        return
      }
      const { applied, applyError, ...answer } = r.data
      setDetail((prev) => (prev ? { ...prev, review: answer } : prev))
      hydratedKeyRef.current = `${project.id}:${detail.relPath}:${answer.at}`
      if (applyError) warn(`The answers are saved, but the CLI did not put them on the tickets: ${applyError}`)
      else if (applied) say('Answers sent. The CLI put them on the tickets.')
      else say(decision === 'approved' ? 'Plan approved — agent notified' : 'Changes requested — agent notified')
      setShowGeneralComposer(false)
      await Promise.all([loadList(), refresh(project.id)])
    },
    [detail, parsed, choices, comments, summaryNote, project.id, warn, say, loadList, refresh],
  )

  const chosenCount = useMemo(() => {
    if (!parsed) return 0
    return parsed.decisions.filter((d) => Boolean(choices[d.key]?.trim())).length
  }, [parsed, choices])

  if (plans === null) return <div className="panel" />

  if (plans.length === 0) {
    return (
      <div className="panel">
        <div className="empty" style={{ marginTop: 70 }}>
          <div className="empty-glyph">
            <Icon name="review" size={20} />
          </div>
          <h3>No plans to review yet</h3>
          <p>
            Markdown plans written to <code>.factory/plans/*.md</code> appear here with interactive
            decisions, local Mermaid diagrams, architecture visuals, and inline annotations.
          </p>
          {state?.review?.url && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => void openInBrowser(state.review!.url, project.id)}
            >
              <Icon name="globe" size={12} />
              Open active external review
            </button>
          )}
        </div>
      </div>
    )
  }

  const showSidebar = plans.length > 1 ? sidebarOpen : false
  // A question round: the user answered cards and asked for no change.
  const answered = answeredQuestions(detail?.review?.feedback)
  const questionCount = detail ? questionBlockCount(detail.content) : 0
  const planStatus = detail?.waiting
    ? 'waiting'
    : detail?.review?.decision === 'approved'
      ? 'approved'
      : detail?.review?.decision === 'annotated'
        ? answered
          ? 'answered'
          : 'annotated'
        : 'draft'
  // The answer cards are counted from the stored answers and the question blocks, not from
  // the older decision reader.
  const questionStat = answered
    ? `${answered.answered}/${answered.total} answered`
    : questionCount > 0
      ? `${questionCount} question${questionCount === 1 ? '' : 's'}`
      : null

  return (
    <div className="panel rv-root">
      <div className="rv-split">
        {showSidebar && (
          <aside className="rv-side" aria-label="Plans">
            <div className="rv-side-head">
              <span className="eyebrow" style={{ margin: 0 }}>
                Plans
                <span className="count">{plans.length}</span>
              </span>
              <button
                className="iconbtn"
                title="Hide plans list"
                aria-label="Hide plans list"
                onClick={() => setSidebarOpen(false)}
              >
                <Icon name="foldl" size={13} />
              </button>
            </div>
            <div className="rv-side-list scroll">
              {plans.map((p) => {
                const status = p.waiting ? 'waiting' : p.decision === 'annotated' && p.answered ? 'answered' : p.decision ?? 'draft'
                return (
                  <button
                    key={p.relPath}
                    className="rv-plan-item"
                    aria-current={selected === p.relPath}
                    title={isQuestionPage(p.relPath) ? 'Opens the question page in Interrogator' : undefined}
                    onClick={() => (isQuestionPage(p.relPath) ? void openQuestions(project.id) : setSelected(p.relPath))}
                  >
                    <div className="rv-plan-top">
                      <span className="rv-plan-title">{p.title}</span>
                      <StatusPill status={status} compact />
                    </div>
                    <div className="rv-plan-meta mono">
                      <span>{p.name}.md</span>
                      <span>{ago(p.mtime)}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </aside>
        )}

        <div className="rv-main">
          {isQuestionPage(selected) ? (
            <div className="empty" style={{ marginTop: 70 }}>
              <div className="empty-glyph">
                <Icon name="ask" size={20} />
              </div>
              <h3>The question page</h3>
              <p>
                You answer the questions on the real question page, with its cards. The page is
                written fresh when it opens.
              </p>
              <button className="btn btn-primary btn-sm" onClick={() => void openQuestions(project.id)}>
                <Icon name="ask" size={12} />
                Open the question page
              </button>
            </div>
          ) : detail && parsed ? (
            <>
              <div className="rv-topbar">
                {plans.length > 1 && !sidebarOpen && (
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => setSidebarOpen(true)}
                    title="Show plans list"
                  >
                    <Icon name="rows" size={12} />
                    Plans ({plans.length})
                  </button>
                )}
                <span className="chip mono" title={detail.relPath}>
                  {detail.relPath}
                </span>
                <StatusPill status={planStatus} />
                <div className="spacer" />
                {state?.review?.url && detail.waiting && (
                  <button
                    className="btn btn-sm btn-ghost"
                    title="Open fallback browser view"
                    onClick={() => void openInBrowser(state.review!.url, project.id)}
                  >
                    <Icon name="external" size={12} />
                    Browser
                  </button>
                )}
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => void openFile(detail.relPath, project.id)}
                >
                  <Icon name="file" size={12} />
                  Edit source
                </button>
              </div>

              <div className="rv-scroll scroll" ref={scrollRef}>
                <div className="rv-canvas">
                  <header className="rv-hero">
                    <div className="rv-hero-top">
                      <span className="rv-eyebrow">INTERROGATOR</span>
                      <StatusPill status={planStatus} />
                    </div>
                    <h1 className="rv-title">{parsed.title}</h1>
                    <div className="rv-stats">
                      <span className="chip">{parsed.sections.length} section{parsed.sections.length === 1 ? '' : 's'}</span>
                      {questionStat ? (
                        <span className="chip">{questionStat}</span>
                      ) : parsed.decisions.length > 0 ? (
                        <span className="chip">
                          {chosenCount}/{parsed.decisions.length} decision{parsed.decisions.length === 1 ? '' : 's'}
                        </span>
                      ) : null}
                      {parsed.mermaidCount + parsed.diagramCount > 0 && (
                        <span className="chip">
                          {parsed.mermaidCount + parsed.diagramCount} diagram{parsed.mermaidCount + parsed.diagramCount === 1 ? '' : 's'}
                        </span>
                      )}
                      {comments.length > 0 && (
                        <span className="chip">
                          {comments.length} comment{comments.length === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>

                    {detail.review && (
                      <div className={`rv-submitted is-${planStatus === 'answered' ? 'answered' : detail.review.decision}`}>
                        <Icon name={detail.review.decision === 'approved' || planStatus === 'answered' ? 'check' : 'comment'} size={13} />
                        <span>
                          {detail.review.decision === 'approved'
                            ? 'Approved'
                            : planStatus === 'answered' && answered
                              ? `Answered ${answered.answered} of ${answered.total} question${answered.total === 1 ? '' : 's'}`
                              : 'Changes requested'}
                          {detail.review.at ? ` · ${formatWhen(detail.review.at)}` : ''}
                        </span>
                      </div>
                    )}

                    {parsed.intro && (
                      <div
                        className="rv-md rv-intro"
                        dangerouslySetInnerHTML={{ __html: renderPlanMarkdown(parsed.intro, detail.assetsBaseUrl) }}
                      />
                    )}

                    {parsed.sections.length > 1 && (
                      <nav className="rv-toc" aria-label="Table of contents">
                        {parsed.sections.map((sec, idx) => (
                          <button
                            key={sec.id}
                            className="rv-toc-pill"
                            onClick={() => scrollToSection(sec.id)}
                          >
                            <span className="mono dim3">{idx + 1}.</span>
                            <span>{sec.heading}</span>
                          </button>
                        ))}
                      </nav>
                    )}
                  </header>

                  {parsed.sections.map((section, idx) => (
                    <SectionCard
                      key={section.id}
                      index={idx + 1}
                      section={section}
                      assetsBaseUrl={detail.assetsBaseUrl}
                      themeMode={themeMode}
                      choices={choices}
                      customActive={customActive}
                      onSelectOption={selectOption}
                      onSelectCustom={selectCustom}
                      comments={comments.filter((c) => c.section === section.heading)}
                      annotating={annotating?.section === section.heading ? annotating : null}
                      onStartAnnotate={(quote = '') => setAnnotating({ section: section.heading, quote })}
                      onCancelAnnotate={() => setAnnotating(null)}
                      onAddComment={(quote, text) => addComment(section.heading, quote, text)}
                      editingUid={editingUid}
                      onStartEdit={setEditingUid}
                      onCancelEdit={() => setEditingUid(null)}
                      onSaveEdit={updateComment}
                      onDeleteComment={deleteComment}
                      onFullscreen={(payload) => setFullscreen({ ...payload, section: section.heading })}
                    />
                  ))}

                  {/* General comments not tied to a specific section */}
                  {comments.some((c) => !parsed.sections.some((s) => s.heading === c.section)) && (
                    <section className="rv-section">
                      <div className="rv-sec-head">
                        <h2 className="rv-sec-title">General comments</h2>
                      </div>
                      <CommentList
                        comments={comments.filter((c) => !parsed.sections.some((s) => s.heading === c.section))}
                        editingUid={editingUid}
                        onStartEdit={setEditingUid}
                        onCancelEdit={() => setEditingUid(null)}
                        onSaveEdit={updateComment}
                        onDelete={deleteComment}
                      />
                    </section>
                  )}
                </div>
              </div>

              {showGeneralComposer && (
                <div className="rv-general-note">
                  <div className="rv-general-head">
                    <span>Summary feedback for the agent</span>
                    <button className="btn-flat" onClick={() => setShowGeneralComposer(false)}>
                      Close
                    </button>
                  </div>
                  <textarea
                    className="rv-textarea"
                    rows={3}
                    placeholder="Explain what should change before approval..."
                    value={summaryNote}
                    onChange={(e) => setSummaryNote(e.target.value)}
                    autoFocus
                  />
                </div>
              )}

              <footer className="rv-footer">
                <div className="rv-footer-summary">
                  {questionStat ? (
                    <span className="rv-foot-stat">
                      <b>{questionStat}</b>
                    </span>
                  ) : parsed.decisions.length > 0 ? (
                    <span className="rv-foot-stat">
                      <b>{chosenCount}/{parsed.decisions.length}</b> decisions
                    </span>
                  ) : null}
                  <span className="rv-foot-stat">
                    <b>{comments.length}</b> comment{comments.length === 1 ? '' : 's'}
                  </span>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => setShowGeneralComposer((v) => !v)}
                  >
                    <Icon name="comment" size={12} />
                    {summaryNote.trim() ? 'Edit note' : 'Add note'}
                  </button>
                </div>
                <div className="rv-footer-actions">
                  <button
                    className="btn"
                    disabled={submitting !== null}
                    onClick={() => void submit('annotated')}
                  >
                    <Icon name="comment" size={13} />
                    {submitting === 'annotated' ? 'Sending…' : 'Request changes'}
                  </button>
                  <button
                    className="btn btn-primary"
                    disabled={submitting !== null}
                    onClick={() => void submit('approved')}
                  >
                    <Icon name="check" size={13} />
                    {submitting === 'approved' ? 'Approving…' : 'Approve'}
                  </button>
                </div>
              </footer>
            </>
          ) : loadError ? (
            <div className="empty" style={{ marginTop: 70 }}>
              <div className="empty-glyph">
                <Icon name="warn" size={20} />
              </div>
              <h3>Could not read plan</h3>
              <p>{loadError}</p>
            </div>
          ) : loadingPlan ? (
            <div className="empty" style={{ marginTop: 70 }}>
              <div className="empty-glyph">
                <Icon name="review" size={20} />
              </div>
              <h3>Loading plan…</h3>
            </div>
          ) : null}
        </div>
      </div>

      {fullscreen && (
        <DiagramModal
          item={fullscreen}
          onClose={() => setFullscreen(null)}
          onAnnotate={() => {
            const sec = fullscreen.section
            const quote = `Diagram: ${fullscreen.title}`
            setFullscreen(null)
            setAnnotating({ section: sec, quote })
          }}
        />
      )}
    </div>
  )
})

function StatusPill({
  status,
  compact = false,
}: {
  status: 'waiting' | 'approved' | 'answered' | 'annotated' | 'draft'
  compact?: boolean
}): React.JSX.Element {
  const label =
    status === 'waiting'
      ? compact
        ? 'Waiting'
        : 'Waiting for review'
      : status === 'approved'
        ? 'Approved'
        : status === 'answered'
          ? 'Answered'
          : status === 'annotated'
          ? compact
            ? 'Changes'
            : 'Changes requested'
          : 'Unreviewed'
  return (
    <span className={`rv-pill is-${status}`}>
      {status === 'waiting' && <span className="dot dot-wait" />}
      {label}
    </span>
  )
}

function SectionCard({
  index,
  section,
  assetsBaseUrl,
  themeMode,
  choices,
  customActive,
  onSelectOption,
  onSelectCustom,
  comments,
  annotating,
  onStartAnnotate,
  onCancelAnnotate,
  onAddComment,
  editingUid,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDeleteComment,
  onFullscreen,
}: {
  index: number
  section: PlanSection
  assetsBaseUrl: string
  themeMode: 'dark' | 'light'
  choices: Record<string, string>
  customActive: Record<string, boolean>
  onSelectOption: (key: string, value: string) => void
  onSelectCustom: (key: string, value: string) => void
  comments: DraftComment[]
  annotating: { section: string; quote: string } | null
  onStartAnnotate: (quote?: string) => void
  onCancelAnnotate: () => void
  onAddComment: (quote: string, text: string) => void
  editingUid: string | null
  onStartEdit: (uid: string) => void
  onCancelEdit: () => void
  onSaveEdit: (uid: string, text: string) => void
  onDeleteComment: (uid: string) => void
  onFullscreen: (payload: { title: string; kind: 'mermaid' | 'image'; svg?: string; src?: string }) => void
}): React.JSX.Element {
  const cardRef = useRef<HTMLElement>(null)
  const [selectionQuote, setSelectionQuote] = useState('')

  const captureSelection = (): void => {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed || !cardRef.current) {
      setSelectionQuote('')
      return
    }
    const text = sel.toString().trim()
    if (text.length >= 3 && cardRef.current.contains(sel.anchorNode)) {
      setSelectionQuote(text.slice(0, 280))
    } else {
      setSelectionQuote('')
    }
  }

  return (
    <section
      ref={cardRef}
      className="rv-section"
      data-section-id={section.id}
      onMouseUp={captureSelection}
    >
      <div className="rv-sec-head">
        <span className="rv-sec-num mono">{String(index).padStart(2, '0')}</span>
        <h2 className="rv-sec-title">{section.heading}</h2>
        <div className="spacer" />
        {selectionQuote && (
          <button
            className="btn btn-sm btn-primary"
            onClick={() => {
              onStartAnnotate(selectionQuote)
              setSelectionQuote('')
              window.getSelection()?.removeAllRanges()
            }}
          >
            <Icon name="comment" size={11} />
            Comment on selection
          </button>
        )}
        {comments.length > 0 && (
          <span className="rv-comment-badge" title={`${comments.length} comment(s)`}>
            <Icon name="comment" size={11} />
            {comments.length}
          </span>
        )}
        <button
          className="btn btn-sm btn-ghost rv-annotate-btn"
          onClick={() => onStartAnnotate('')}
          title={`Annotate ${section.heading}`}
        >
          <Icon name="comment" size={12} />
          Annotate
        </button>
      </div>

      <div className="rv-sec-body">
        {section.blocks.map((block) => (
          <PlanBlockView
            key={block.id}
            block={block}
            assetsBaseUrl={assetsBaseUrl}
            themeMode={themeMode}
            choices={choices}
            customActive={customActive}
            onSelectOption={onSelectOption}
            onSelectCustom={onSelectCustom}
            onAnnotate={(quote) => onStartAnnotate(quote)}
            onFullscreen={onFullscreen}
          />
        ))}
      </div>

      {annotating && (
        <CommentComposer
          initialQuote={annotating.quote}
          section={section.heading}
          onSubmit={onAddComment}
          onCancel={onCancelAnnotate}
        />
      )}

      {comments.length > 0 && (
        <CommentList
          comments={comments}
          editingUid={editingUid}
          onStartEdit={onStartEdit}
          onCancelEdit={onCancelEdit}
          onSaveEdit={onSaveEdit}
          onDelete={onDeleteComment}
        />
      )}
    </section>
  )
}

function PlanBlockView({
  block,
  assetsBaseUrl,
  themeMode,
  choices,
  customActive,
  onSelectOption,
  onSelectCustom,
  onAnnotate,
  onFullscreen,
}: {
  block: PlanBlock
  assetsBaseUrl: string
  themeMode: 'dark' | 'light'
  choices: Record<string, string>
  customActive: Record<string, boolean>
  onSelectOption: (key: string, value: string) => void
  onSelectCustom: (key: string, value: string) => void
  onAnnotate: (quote: string) => void
  onFullscreen: (payload: { title: string; kind: 'mermaid' | 'image'; svg?: string; src?: string }) => void
}): React.JSX.Element {
  if (block.kind === 'markdown') {
    return <MarkdownBlock text={block.text} assetsBaseUrl={assetsBaseUrl} />
  }
  if (block.kind === 'mermaid') {
    return (
      <MermaidBlock
        code={block.code}
        caption={block.caption}
        themeMode={themeMode}
        onAnnotate={() => onAnnotate(`Mermaid diagram${block.caption ? `: ${block.caption}` : ''}`)}
        onFullscreen={(svg) =>
          onFullscreen({ title: block.caption || 'Mermaid diagram', kind: 'mermaid', svg })
        }
      />
    )
  }
  if (block.kind === 'diagram') {
    return (
      <DiagramBlock
        alt={block.alt}
        src={block.src}
        caption={block.caption}
        assetsBaseUrl={assetsBaseUrl}
        onAnnotate={() => onAnnotate(`Diagram: ${block.alt || block.src}`)}
        onFullscreen={(url) =>
          onFullscreen({ title: block.caption || block.alt || block.src, kind: 'image', src: url })
        }
      />
    )
  }
  return (
    <DecisionBlock
      decisionKey={block.key}
      prompt={block.prompt}
      options={block.options}
      value={choices[block.key] ?? ''}
      isCustom={Boolean(customActive[block.key])}
      onSelectOption={(val) => onSelectOption(block.key, val)}
      onSelectCustom={(val) => onSelectCustom(block.key, val)}
    />
  )
}

function MarkdownBlock({ text, assetsBaseUrl }: { text: string; assetsBaseUrl: string }): React.JSX.Element {
  const html = useMemo(() => renderPlanMarkdown(text, assetsBaseUrl), [text, assetsBaseUrl])
  return <div className="rv-md" dangerouslySetInnerHTML={{ __html: html }} />
}

function DecisionBlock({
  decisionKey,
  prompt,
  options,
  value,
  isCustom,
  onSelectOption,
  onSelectCustom,
}: {
  decisionKey: string
  prompt: string
  options: DecisionOption[]
  value: string
  isCustom: boolean
  onSelectOption: (val: string) => void
  onSelectCustom: (val: string) => void
}): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null)
  const [customText, setCustomText] = useState(() => (isCustom ? value : ''))

  useEffect(() => {
    if (isCustom) setCustomText(value)
  }, [isCustom, value])

  return (
    <div className="rv-decision" data-decision-key={decisionKey}>
      <div className="rv-dec-head">
        <span className="rv-dec-key mono">{decisionKey}</span>
        <span className="rv-dec-prompt">{prompt}</span>
        {value.trim() && (
          <span className="rv-dec-chosen">
            <Icon name="check" size={11} />
            Chosen
          </span>
        )}
      </div>
      <div className="rv-dec-options" role="radiogroup" aria-label={prompt}>
        {options.map((opt) => {
          const active = !isCustom && value === opt.value
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              className="rv-opt"
              data-selected={active || undefined}
              onClick={() => onSelectOption(opt.value)}
            >
              <span className="rv-opt-radio" aria-hidden="true" />
              <span className="rv-opt-body">
                <span className="rv-opt-title">
                  <span>{opt.label}</span>
                  {opt.recommended && <span className="rv-opt-rec">Recommended</span>}
                </span>
                {opt.description && <span className="rv-opt-desc">{opt.description}</span>}
              </span>
            </button>
          )
        })}

        <div
          className="rv-opt rv-opt-custom"
          data-selected={isCustom || undefined}
          onClick={() => {
            if (!isCustom) onSelectCustom(customText)
            inputRef.current?.focus()
          }}
        >
          <span className="rv-opt-radio" aria-hidden="true" />
          <div className="rv-opt-body">
            <span className="rv-opt-title">Something else (write your own)</span>
            <input
              ref={inputRef}
              type="text"
              className="rv-custom-input"
              placeholder="Write your preferred option..."
              aria-label={`Custom answer for ${decisionKey}`}
              value={customText}
              onFocus={() => {
                if (!isCustom) onSelectCustom(customText)
              }}
              onChange={(e) => {
                const next = e.target.value
                setCustomText(next)
                onSelectCustom(next)
              }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

function MermaidBlock({
  code,
  caption,
  themeMode,
  onAnnotate,
  onFullscreen,
}: {
  code: string
  caption?: string
  themeMode: 'dark' | 'light'
  onAnnotate: () => void
  onFullscreen: (svg: string) => void
}): React.JSX.Element {
  const [svg, setSvg] = useState('')
  const [error, setError] = useState('')
  const [zoom, setZoom] = useState(1)
  const [showSource, setShowSource] = useState(false)

  useEffect(() => {
    let live = true
    setError('')
    void renderMermaidLocal(code, themeMode)
      .then((rendered) => {
        if (live) setSvg(rendered)
      })
      .catch((err: unknown) => {
        if (live) {
          setSvg('')
          setError(err instanceof Error ? err.message : String(err))
        }
      })
    return () => {
      live = false
    }
  }, [code, themeMode])

  return (
    <div className="rv-diagram">
      <div className="rv-diag-bar">
        <span className="rv-diag-label">
          <Icon name="branch" size={12} />
          <span>{caption || 'Mermaid diagram'}</span>
        </span>
        <div className="spacer" />
        {svg && !showSource && (
          <div className="br-zoom">
            <button className="iconbtn" title="Zoom out" aria-label="Zoom out" onClick={() => setZoom((z) => nextZoom(z, 'out'))}>
              <Icon name="minus" size={13} />
            </button>
            <button className="br-zoom-pct" title="Reset zoom" onClick={() => setZoom(1)}>
              {Math.round(zoom * 100)}%
            </button>
            <button className="iconbtn" title="Zoom in" aria-label="Zoom in" onClick={() => setZoom((z) => nextZoom(z, 'in'))}>
              <Icon name="plus" size={13} />
            </button>
          </div>
        )}
        <button
          className="btn btn-sm btn-ghost"
          aria-pressed={showSource}
          onClick={() => setShowSource((s) => !s)}
        >
          {showSource ? 'Diagram' : 'Source'}
        </button>
        {svg && (
          <button
            className="iconbtn"
            title="Fullscreen"
            aria-label="Fullscreen diagram"
            onClick={() => onFullscreen(svg)}
          >
            <Icon name="expand" size={13} />
          </button>
        )}
        <button className="btn btn-sm btn-ghost" onClick={onAnnotate}>
          <Icon name="comment" size={12} />
          Comment
        </button>
      </div>

      {error ? (
        <div className="rv-diag-error">
          <div className="rv-diag-err-head">
            <Icon name="warn" size={13} />
            <span>Mermaid syntax error — showing raw source</span>
          </div>
          <div className="rv-diag-err-msg mono">{error}</div>
          <pre className="rv-pre">
            <code>{code}</code>
          </pre>
        </div>
      ) : showSource ? (
        <pre className="rv-pre" style={{ margin: 0, borderRadius: 0, border: 0 }}>
          <code>{code}</code>
        </pre>
      ) : svg ? (
        <div className="rv-diag-stage scroll" onClick={() => onAnnotate()} title="Click to comment on this diagram">
          <div
            className="rv-mermaid-svg"
            style={{ zoom }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
      ) : (
        <div className="rv-diag-loading dim3">Rendering diagram…</div>
      )}
    </div>
  )
}

function DiagramBlock({
  alt,
  src,
  caption,
  assetsBaseUrl,
  onAnnotate,
  onFullscreen,
}: {
  alt: string
  src: string
  caption?: string
  assetsBaseUrl: string
  onAnnotate: () => void
  onFullscreen: (url: string) => void
}): React.JSX.Element {
  const url = useMemo(() => resolvePlanAssetUrl(src, assetsBaseUrl), [src, assetsBaseUrl])
  const [zoom, setZoom] = useState(1)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [url])

  return (
    <div className="rv-diagram">
      <div className="rv-diag-bar">
        <span className="rv-diag-label">
          <Icon name="art" size={12} />
          <span>{caption || alt || src}</span>
        </span>
        <div className="spacer" />
        {url && !failed && (
          <>
            <div className="br-zoom">
              <button className="iconbtn" title="Zoom out" aria-label="Zoom out" onClick={() => setZoom((z) => nextZoom(z, 'out'))}>
                <Icon name="minus" size={13} />
              </button>
              <button className="br-zoom-pct" title="Reset zoom" onClick={() => setZoom(1)}>
                {Math.round(zoom * 100)}%
              </button>
              <button className="iconbtn" title="Zoom in" aria-label="Zoom in" onClick={() => setZoom((z) => nextZoom(z, 'in'))}>
                <Icon name="plus" size={13} />
              </button>
            </div>
            <button
              className="iconbtn"
              title="Fullscreen"
              aria-label="Fullscreen diagram"
              onClick={() => onFullscreen(url)}
            >
              <Icon name="expand" size={13} />
            </button>
          </>
        )}
        <button className="btn btn-sm btn-ghost" onClick={onAnnotate}>
          <Icon name="comment" size={12} />
          Comment
        </button>
      </div>

      {!url || failed ? (
        <div className="rv-diag-error">
          <div className="rv-diag-err-head">
            <Icon name="warn" size={13} />
            <span>Diagram image not found: {src}</span>
          </div>
        </div>
      ) : (
        <div className="rv-diag-stage scroll" onClick={onAnnotate} title="Click to comment on this diagram">
          <img
            src={url}
            alt={alt}
            className="rv-diag-img"
            style={{ zoom }}
            onError={() => setFailed(true)}
          />
        </div>
      )}
    </div>
  )
}

function DiagramModal({
  item,
  onClose,
  onAnnotate,
}: {
  item: { title: string; section: string; kind: 'mermaid' | 'image'; svg?: string; src?: string }
  onClose: () => void
  onAnnotate: () => void
}): React.JSX.Element {
  const [zoom, setZoom] = useState(1)
  return (
    <div className="veil rv-modal-veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="rv-modal" role="dialog" aria-label={item.title}>
        <div className="rv-modal-head">
          <b className="rv-modal-title">{item.title}</b>
          <div className="spacer" />
          <div className="br-zoom">
            <button className="iconbtn" title="Zoom out" onClick={() => setZoom((z) => nextZoom(z, 'out'))}>
              <Icon name="minus" size={14} />
            </button>
            <button className="br-zoom-pct" title="Reset zoom" onClick={() => setZoom(1)}>
              {Math.round(zoom * 100)}%
            </button>
            <button className="iconbtn" title="Zoom in" onClick={() => setZoom((z) => nextZoom(z, 'in'))}>
              <Icon name="plus" size={14} />
            </button>
          </div>
          <button className="btn btn-sm" onClick={onAnnotate}>
            <Icon name="comment" size={12} />
            Comment
          </button>
          <button className="iconbtn" title="Close" aria-label="Close" onClick={onClose}>
            <Icon name="x" size={15} />
          </button>
        </div>
        <div className="rv-modal-body scroll">
          {item.kind === 'mermaid' && item.svg ? (
            <div className="rv-mermaid-svg" style={{ zoom }} dangerouslySetInnerHTML={{ __html: item.svg }} />
          ) : item.src ? (
            <img src={item.src} alt={item.title} className="rv-diag-img" style={{ zoom }} />
          ) : null}
        </div>
      </div>
    </div>
  )
}

function CommentComposer({
  initialQuote,
  section,
  onSubmit,
  onCancel,
}: {
  initialQuote: string
  section: string
  onSubmit: (quote: string, text: string) => void
  onCancel: () => void
}): React.JSX.Element {
  const [quote, setQuote] = useState(initialQuote)
  const [text, setText] = useState('')

  useEffect(() => {
    setQuote(initialQuote)
  }, [initialQuote])

  const submitNow = (): void => {
    if (!text.trim()) return
    onSubmit(quote, text)
    setText('')
  }

  return (
    <div className="rv-composer">
      {quote && (
        <div className="rv-quote-preview">
          <span>“{quote}”</span>
          <button className="iconbtn" title="Remove quote" aria-label="Remove quote" onClick={() => setQuote('')}>
            <Icon name="x" size={11} />
          </button>
        </div>
      )}
      <textarea
        className="rv-textarea"
        rows={3}
        placeholder={`Add a comment on "${section}"...`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault()
            submitNow()
          } else if (e.key === 'Escape') {
            e.stopPropagation()
            onCancel()
          }
        }}
        autoFocus
      />
      <div className="rv-comp-actions">
        <span className="dim3" style={{ fontSize: 11 }}>
          ⌘↵ to add
        </span>
        <div className="spacer" />
        <button className="btn btn-sm btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn btn-sm btn-primary" disabled={!text.trim()} onClick={submitNow}>
          Add comment
        </button>
      </div>
    </div>
  )
}

function CommentList({
  comments,
  editingUid,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
}: {
  comments: DraftComment[]
  editingUid: string | null
  onStartEdit: (uid: string) => void
  onCancelEdit: () => void
  onSaveEdit: (uid: string, text: string) => void
  onDelete: (uid: string) => void
}): React.JSX.Element {
  return (
    <div className="rv-comments">
      {comments.map((c) => (
        <CommentRow
          key={c.uid}
          comment={c}
          editing={editingUid === c.uid}
          onStartEdit={() => onStartEdit(c.uid)}
          onCancelEdit={onCancelEdit}
          onSave={(text) => onSaveEdit(c.uid, text)}
          onDelete={() => onDelete(c.uid)}
        />
      ))}
    </div>
  )
}

function CommentRow({
  comment,
  editing,
  onStartEdit,
  onCancelEdit,
  onSave,
  onDelete,
}: {
  comment: DraftComment
  editing: boolean
  onStartEdit: () => void
  onCancelEdit: () => void
  onSave: (text: string) => void
  onDelete: () => void
}): React.JSX.Element {
  const [draft, setDraft] = useState(comment.text)
  useEffect(() => {
    setDraft(comment.text)
  }, [comment.text, editing])

  if (editing) {
    return (
      <div className="rv-comment">
        {comment.quote && <div className="rv-comment-quote">“{comment.quote}”</div>}
        <textarea
          className="rv-textarea"
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault()
              onSave(draft)
            } else if (e.key === 'Escape') {
              e.stopPropagation()
              onCancelEdit()
            }
          }}
          autoFocus
        />
        <div className="rv-comp-actions">
          <div className="spacer" />
          <button className="btn btn-sm btn-ghost" onClick={onCancelEdit}>
            Cancel
          </button>
          <button className="btn btn-sm btn-primary" disabled={!draft.trim()} onClick={() => onSave(draft)}>
            Save
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="rv-comment">
      <div className="rv-comment-body">
        {comment.quote && <div className="rv-comment-quote">“{comment.quote}”</div>}
        <div className="rv-comment-text">{comment.text}</div>
      </div>
      <div className="rv-comment-tools">
        <button className="iconbtn" title="Edit comment" aria-label="Edit comment" onClick={onStartEdit}>
          <Icon name="edit" size={12} />
        </button>
        <button className="iconbtn" title="Delete comment" aria-label="Delete comment" onClick={onDelete}>
          <Icon name="trash" size={12} />
        </button>
      </div>
    </div>
  )
}
