'use client'

const STEPS = [
  {
    id: 'collect',
    title: 'Collect',
    detail: 'Public feedback from Play, App Store, Reddit, YouTube',
    count: '8,769',
  },
  {
    id: 'clean',
    title: 'Clean & screen',
    detail: 'Remove noise, keep on-topic shared-expense posts',
    count: '5,160 → 923',
  },
  {
    id: 'review',
    title: 'Hand-review',
    detail: 'Curated coded sample published in the explorer',
    count: '74',
  },
  {
    id: 'pilot',
    title: 'Live AI pilot',
    detail: 'Approved candidates structured with free-tier Groq AI',
    count: '10 (6 clear + 4 incomplete)',
  },
  {
    id: 'synthesise',
    title: 'Synthesise',
    detail: 'Themes grouped; opportunities scored only when evidence is complete',
    count: '12 themes · 1 scored idea',
  },
  {
    id: 'check',
    title: 'Check the AI',
    detail: 'Blind golden set for human labels — accuracy still pending',
    count: '20 set aside',
  },
  {
    id: 'publish',
    title: 'Publish',
    detail: 'Explorer + Evidence Log. Private raw files stay offline.',
    count: 'This site',
  },
]

export default function WorkflowDiagram() {
  return (
    <section className="card workflow-card" aria-labelledby="workflow-heading">
      <h2 id="workflow-heading" className="title-section">
        Discovery Engine workflow
      </h2>
      <p className="meta-line workflow-note">
        End-to-end path from public comments to published insights. Counts describe this project’s research funnel —
        not Google Pay settlement rates.
      </p>

      <div className="workflow-figure">
        <svg
          className="workflow-svg"
          viewBox="0 0 900 168"
          role="img"
          aria-label="AI Discovery Engine workflow in seven steps: collect, clean and screen, hand-review, live AI pilot, synthesise, check the AI, publish"
        >
          <defs>
            <marker id="wf-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="var(--color-primary)" />
            </marker>
          </defs>

          <line
            x1="48"
            y1="48"
            x2="852"
            y2="48"
            stroke="var(--color-border)"
            strokeWidth="2"
            markerEnd="url(#wf-arrow)"
          />

          {STEPS.map((step, i) => {
            const x = 48 + i * 134
            const shortTitle =
              step.title === 'Clean & screen' ? 'Clean' : step.title === 'Check the AI' ? 'Check AI' : step.title
            const shortCount = step.count.split('·')[0].trim().replace(' (6 clear + 4 incomplete)', '')
            return (
              <g key={step.id} transform={`translate(${x}, 48)`}>
                <circle r="20" fill="var(--color-surface)" stroke="var(--color-primary)" strokeWidth="2.5" />
                <circle r="14" fill="var(--color-primary)" />
                <text
                  y="4"
                  textAnchor="middle"
                  fill="var(--color-on-primary)"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="var(--font)"
                >
                  {i + 1}
                </text>
                <text
                  y="46"
                  textAnchor="middle"
                  fill="var(--color-text)"
                  fontSize="11.5"
                  fontWeight="500"
                  fontFamily="var(--font)"
                >
                  {shortTitle}
                </text>
                <text
                  y="62"
                  textAnchor="middle"
                  fill="var(--color-text-secondary)"
                  fontSize="10"
                  fontFamily="var(--font)"
                >
                  {shortCount}
                </text>
              </g>
            )
          })}

          <rect x="250" y="128" width="400" height="32" rx="8" fill="var(--color-surface)" stroke="var(--color-border)" />
          <text
            x="450"
            y="148"
            textAnchor="middle"
            fontSize="11"
            fill="var(--color-text-secondary)"
            fontFamily="var(--font)"
          >
            Bulk research AI stays private · this site explores published results
          </text>
        </svg>
      </div>

      <ol className="workflow-flow">
        {STEPS.map((step, i) => (
          <li key={step.id} className="workflow-step">
            <div className="workflow-node">
              <span className="workflow-index" aria-hidden>
                {i + 1}
              </span>
              <div className="workflow-copy">
                <strong className="workflow-title">{step.title}</strong>
                <span className="workflow-detail">{step.detail}</span>
                <span className="workflow-count">{step.count}</span>
              </div>
            </div>
            {i < STEPS.length - 1 ? (
              <div className="workflow-arrow" aria-hidden>
                <span className="material-symbols-outlined">south</span>
              </div>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  )
}
