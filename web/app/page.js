'use client'

import { useState } from 'react'
import evidenceRows from './evidence.json'
import stats from './stats.json'
import insights from './insights.json'
import AppShell from '../components/AppShell.js'
import OverviewView from '../components/views/OverviewView.js'
import InsightsView from '../components/views/InsightsView.js'
import SegmentsView from '../components/views/SegmentsView.js'
import OpportunitiesView, {Journey} from '../components/Research.js'
import EvidenceView from '../components/views/EvidenceView.js'
import LiveAnalyseView from '../components/views/LiveAnalyseView.js'
import MethodView from '../components/views/MethodView.js'

export default function Page() {
  const [pageId, setPageId] = useState('overview')

  let body = null
  if (pageId === 'overview') body = <OverviewView stats={stats} insights={insights} />
  else if (pageId === 'insights') body = <InsightsView insights={insights} />
  else if (pageId === 'journey') body = <Journey />
  else if (pageId === 'segments') body = <SegmentsView insights={insights} />
  else if (pageId === 'opportunities') body = <OpportunitiesView insights={insights} />
  else if (pageId === 'evidence')
    body = <EvidenceView evidenceRows={evidenceRows} insights={insights} stats={stats} />
  else if (pageId === 'live') body = <LiveAnalyseView />
  else body = <MethodView stats={stats} insights={insights} />

  return (
    <AppShell pageId={pageId} onNavigate={setPageId}>
      {body}
    </AppShell>
  )
}
