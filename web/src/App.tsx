import { Fragment, lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useMatch, useParams } from 'react-router'

import { AI_ENGINEERING_MENU, LOADING, knowledgeModuleSegment } from '@climb/core'
import { DELETION, LOGIN, PRIVACY, TERMS } from '@/api/client'
import { Broke } from '@/components/Broke'
import { NavMenu } from '@/components/NavMenu'
import { PageFrame } from '@/components/PageFrame'
import { KnowledgeProvider } from '@/knowledge/KnowledgeProvider'
import { AuthorLayout } from '@/components/AuthorLayout'
import { AuthorGenerationPage } from '@/pages/AuthorGenerationPage'
import { AuthorPage } from '@/pages/AuthorPage'
import { AuthorProductPage } from '@/pages/AuthorProductPage'
import { AuthorSpendPage } from '@/pages/AuthorSpendPage'
import { BoardPage, TechniquesPage } from '@/pages/BoardPage'
import { CardsPage } from '@/pages/CardsPage'
import { FillPage } from '@/pages/FillPage'
import { JudgePage } from '@/pages/JudgePage'
import { KnowledgePage } from '@/pages/KnowledgePage'
import { LoginPage } from '@/pages/LoginPage'
import { ModulePage } from '@/pages/ModulePage'
import { SubtopicPage } from '@/pages/SubtopicPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { AITaskPage } from '@/pages/AITaskPage'
import { AIEngineeringPage, AIDrillsPage, AITasksPage } from '@/pages/AITasksPage'
import { ColdPage } from '@/pages/ColdPage'
import { ProblemPage } from '@/pages/ProblemPage'
import { ProblemsPage } from '@/pages/ProblemsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { TechniquePage } from '@/pages/TechniquePage'

// loaded when first opened: the editor and the markdown with its math are most
// of the bundle, and the board needs neither
const CardPage = lazy(() => import('@/pages/CardPage').then((m) => ({ default: m.CardPage })))
// lazy, as the card is: a lesson the queue offers reads through the Markdown renderer
const QueuePage = lazy(() => import('@/pages/QueuePage').then((m) => ({ default: m.QueuePage })))
const LessonsPage = lazy(() =>
  import('@/pages/LessonsPage').then((m) => ({ default: m.LessonsPage })),
)
const LessonPage = lazy(() => import('@/pages/LessonPage').then((m) => ({ default: m.LessonPage })))
const ExamPage = lazy(() => import('@/pages/ExamPage').then((m) => ({ default: m.ExamPage })))
const CertificationsPage = lazy(() =>
  import('@/pages/CertificationsPage').then((m) => ({ default: m.CertificationsPage })),
)
const RecallPage = lazy(() => import('@/pages/RecallPage').then((m) => ({ default: m.RecallPage })))
const DrawnRecallPage = lazy(() =>
  import('@/pages/RecallPage').then((m) => ({ default: m.DrawnRecallPage })),
)
// lazy, as the queue is: each row draws the queue's answered question
const AuthorQuestionsPage = lazy(() =>
  import('@/pages/AuthorQuestionsPage').then((m) => ({ default: m.AuthorQuestionsPage })),
)
const AuthorCardsPage = lazy(() =>
  import('@/pages/AuthorCardsPage').then((m) => ({ default: m.AuthorCardsPage })),
)
const AuthorProblemsPage = lazy(() =>
  import('@/pages/AuthorProblemsPage').then((m) => ({ default: m.AuthorProblemsPage })),
)
const AuthorLessonsPage = lazy(() =>
  import('@/pages/AuthorLessonsPage').then((m) => ({ default: m.AuthorLessonsPage })),
)
const PrivacyPage = lazy(() =>
  import('@/pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })),
)
const TermsPage = lazy(() => import('@/pages/TermsPage').then((m) => ({ default: m.TermsPage })))
const DeletionPage = lazy(() =>
  import('@/pages/DeletionPage').then((m) => ({ default: m.DeletionPage })),
)
// the ternary folds in a production build, so the gallery and every example it
// renders leave the bundle
const GalleryPage = import.meta.env.DEV
  ? lazy(() => import('@/pages/GalleryPage').then((m) => ({ default: m.GalleryPage })))
  : null

function LegacyKnowledgeRoute() {
  const { search, hash } = useLocation()
  const { module = '', sub } = useParams()
  const path = `/knowledge/${encodeURIComponent(knowledgeModuleSegment(module))}`
  const to = sub ? `${path}/${encodeURIComponent(sub)}` : path
  return <Navigate replace to={{ pathname: to, search, hash }} />
}

function App() {
  const sitting = useMatch('/algorithms/problems/:problemId') !== null
  const cold = useMatch('/algorithms/cold/:sittingId') !== null
  const aiTask = useMatch('/ai-engineering/tasks/:taskId') !== null
  const recall = useMatch('/algorithms/cards/:slug/recall/*') !== null
  // a sitting fills the window under its own toolbar: `web-app/pages/shell/`
  const workspace = sitting || cold || aiTask || recall
  // nothing in the menu is reachable before signing in, and the three pages
  // open without a session
  const signingIn = useMatch(LOGIN) !== null
  const readingPolicy = useMatch(PRIVACY) !== null
  const readingTerms = useMatch(TERMS) !== null
  const readingDeletion = useMatch(DELETION) !== null
  const open = signingIn || readingPolicy || readingTerms || readingDeletion

  // the copy is kept for a session alone: the four pages open without one
  const Session = open ? Fragment : KnowledgeProvider

  return (
    <Session>
      {workspace ? null : !open && <NavMenu />}
      <Frame workspace={workspace}>
        <Broke>
          <Suspense fallback={<p className="text-meta text-muted-foreground">{LOADING}</p>}>
            <Routes>
              <Route path="algorithms">
                <Route index element={<BoardPage />} />
                <Route path="/algorithms/techniques" element={<TechniquesPage />} />
                <Route path="/algorithms/problems" element={<ProblemsPage />} />
                <Route path="/algorithms/cards" element={<CardsPage />} />
              </Route>
              <Route path="algorithms/drills/judge" element={<JudgePage />} />
              <Route path="algorithms/drills/fill" element={<FillPage />} />
              <Route path="algorithms/cards/:slug" element={<CardPage />} />
              <Route path="algorithms/cards/:slug/recall" element={<DrawnRecallPage />} />
              <Route path="algorithms/cards/:slug/recall/:template" element={<RecallPage />} />
              <Route path="algorithms/techniques/:technique" element={<TechniquePage />} />
              <Route path="algorithms/problems/:problemId" element={<ProblemPage />} />
              <Route path="algorithms/cold/:sittingId" element={<ColdPage />} />
              <Route index element={<Navigate to={AI_ENGINEERING_MENU[0].href} replace />} />
              <Route path="ai-engineering">
                <Route index element={<AIEngineeringPage />} />
                <Route path="/ai-engineering/tasks" element={<AITasksPage />} />
                <Route path="/ai-engineering/drills" element={<AIDrillsPage />} />
              </Route>
              <Route path="ai-engineering/drills/study" element={<QueuePage aiDrills />} />
              <Route path="ai-engineering/tasks/:taskId" element={<AITaskPage />} />
              <Route>
                <Route path="knowledge" element={<KnowledgePage />} />
                <Route path="knowledge/:module" element={<ModulePage />} />
                <Route path="knowledge/:module/:sub" element={<SubtopicPage />} />
              </Route>
              <Route path="knowledge/modules/:module" element={<LegacyKnowledgeRoute />} />
              <Route path="knowledge/modules/:module/:sub" element={<LegacyKnowledgeRoute />} />
              <Route path="knowledge/queue" element={<QueuePage />} />
              <Route path="knowledge/lessons" element={<LessonsPage />} />
              <Route path="knowledge/lessons/:module/:lesson" element={<LessonPage />} />
              <Route path="knowledge/certifications" element={<CertificationsPage />} />
              <Route path="knowledge/exam" element={<ExamPage />} />
              <Route path="start" element={<Navigate to={AI_ENGINEERING_MENU[0].href} replace />} />
              <Route path="settings" element={<SettingsPage />} />
              {/* one layout, so the navigation's column stays mounted between author pages */}
              <Route element={<AuthorLayout />}>
                <Route path="author" element={<AuthorPage />} />
                <Route path="author/product" element={<AuthorProductPage />} />
                <Route path="author/generation" element={<AuthorGenerationPage />} />
                <Route path="author/spend" element={<AuthorSpendPage />} />
                <Route path="author/workflow" element={<Navigate to="/author" replace />} />
                <Route path="author/questions" element={<AuthorQuestionsPage />} />
                <Route path="author/lessons" element={<AuthorLessonsPage />} />
                <Route path="author/cards" element={<AuthorCardsPage />} />
                <Route path="author/problems" element={<AuthorProblemsPage />} />
              </Route>
              <Route path={LOGIN} element={<LoginPage />} />
              <Route path={PRIVACY} element={<PrivacyPage />} />
              <Route path={TERMS} element={<TermsPage />} />
              <Route path={DELETION} element={<DeletionPage />} />
              {GalleryPage && <Route path="gallery" element={<GalleryPage />} />}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </Broke>
      </Frame>
    </Session>
  )
}

// All sitting routes share the full-height editor workspace.
function Frame({
  workspace,
  children,
}: {
  workspace: boolean
  children: ReactNode
}) {
  if (workspace)
    return (
      <main className="flex flex-col lg:h-dvh *:flex *:min-h-0 *:flex-1 *:flex-col">
        {children}
      </main>
    )
  return <PageFrame>{children}</PageFrame>
}

export default App
