export const metadata = {
  title: 'AI Evidence Log · Shared expense discovery',
  description:
    'Plain-language write-up of sources, method, coverage, and limits for shared-expense discovery research. Not an official Google product.',
  robots: { index: false, follow: false },
}

export default function AiEvidenceLogPage() {
  return (
    <main style={{ maxWidth: '44rem', margin: '0 auto', padding: '2rem 1.25rem 3rem' }}>
      <p className="caption">Shared expense discovery · Research prototype · not an official Google product</p>
      <h1 className="title-page">AI Evidence Log</h1>
      <p className="body">
        A short handoff for mentors and PMs. Safe to share: no private raw files, passwords, or human label sheets.
      </p>
      <p>
        <a href="/">← Back to Discovery Engine</a>
      </p>

      <section className="card">
        <h2 className="title-section">1. What this is</h2>
        <p className="body">
          How we found public feedback about splitting / settling expenses, how AI helped label it, what we checked, and
          what we still do not know. Numbers come only from published research outputs — nothing invented.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">2. Where feedback came from</h2>
        <ul>
          <li>Collected comments: <strong>8,769</strong></li>
          <li>After cleanup: <strong>5,160</strong></li>
          <li>Looked on-topic (keyword screen): <strong>923</strong></li>
          <li>Hand-reviewed sample on the site: <strong>74</strong></li>
          <li>Approved for the small live AI pilot: <strong>10</strong></li>
          <li>
            Live AI usable: <strong>6</strong> · Incomplete AI: <strong>4</strong> · Test examples published:{' '}
            <strong>0</strong>
          </li>
          <li>
            Still waiting in the queue: <strong>913</strong> (not run through live AI)
          </li>
        </ul>
        <p className="meta-line">
          Sources include Google Play, App Store, Reddit, and YouTube. These counts describe our research funnel — not
          Google Pay’s real settlement success rate.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">3. How the AI is set up</h2>
        <ul>
          <li>Output format: structured JSON (version 2)</li>
          <li>Model used in the pilot: openai/gpt-oss-120b via Groq (free tier)</li>
          <li>
            “Try live AI” on the site: one anonymised comment at a time; the API key stays on the server; free-tier
            limits apply
          </li>
          <li>Bulk research runs only on the researcher’s machine — not in this public app</li>
        </ul>
        <p className="meta-line">
          Quotes must appear in the original text. If the AI invents a quote, that result is held back for review.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">4. What samples mean</h2>
        <ul>
          <li>Hand-reviewed 74: curated examples published in the explorer</li>
          <li>Live pilot 10: candidates we explicitly approved for AI (kept separate from private research files)</li>
          <li>Check set of 20: used only to judge AI quality — not mixed into the insight charts</li>
        </ul>
        <p className="warn">
          Do not treat the 74 hand-reviewed examples or the 10-pilot as “all feedback we ever processed.”
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">5. What we synthesised</h2>
        <ul>
          <li>Theme clusters: <strong>12</strong></li>
          <li>
            Opportunity ideas scored / not scored yet: <strong>1</strong> / <strong>11</strong>
          </li>
          <li>
            Top scored idea: Timing (O009), priority score <strong>63.75</strong>
          </li>
        </ul>
        <p className="meta-line">
          An idea only gets a score when every scoring factor has evidence. Scores say what to investigate next — they
          do not promise revenue or conversion lift.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">6. Checking the AI (golden set)</h2>
        <ul>
          <li>
            Human labels locked: <strong>0</strong> (still open)
          </li>
          <li>
            AI answers ready to compare: <strong>19</strong> / 20 (hidden until labels lock)
          </li>
          <li>
            Missing AI answer: A0 (format / quote checks failed after retries)
          </li>
          <li>
            Agreement and accuracy numbers: <strong>pending</strong>
          </li>
          <li>
            Quote-check rate: <strong>pending</strong>
          </li>
        </ul>
        <p className="warn">
          We do not invent evaluation scores. Those numbers appear only after independent human labelling is finished.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">7. Fixes and disagreements</h2>
        <p className="body">
          Engineering fixes so far: holding back invented quotes, treating blank fields as “unknown,” and spacing calls
          so we stay within free-tier limits.
        </p>
        <p className="meta-line">
          Case-by-case researcher overrides of AI answers on the check set: none yet — waiting on locked human labels.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">8. What we leave out</h2>
        <ul>
          <li>Unknown settlement timing is left out of “paid in ~7 days” percentages</li>
          <li>Competitor feedback is kept separate from Google Pay mentions where labelled</li>
          <li>Private databases, raw CSVs, and human label files are not published</li>
          <li>No paid API spend — free credits only</li>
        </ul>
      </section>

      <section className="card">
        <h2 className="title-section">9. Limits to keep in mind</h2>
        <ul>
          <li>The live pilot is a first look — not representative of all 923 on-topic candidates</li>
          <li>Public comments rarely include exact start and settle times</li>
          <li>AI quality metrics stay incomplete until blind labels are finished</li>
          <li>Heavy multi-user live AI would need a shared rate-limit store before production scale</li>
        </ul>
      </section>

      <p className="caption">
        Coursework handoff · Discovery Engine: <a href="/">application home</a>
      </p>
    </main>
  )
}
