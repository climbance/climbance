import { Fragment, lazy, Suspense, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useMatch } from 'react-router'

import { LOADING } from '@climb/core'
import { LOGIN, PRIVACY, TERMS } from '@/api/client'
import { Broke } from '@/components/Broke'
import { NavMenu } from '@/components/NavMenu'
import { SyncStatus } from '@/components/SyncStatus'
import { PageFrame } from '@/components/PageFrame'
import { KnowledgeProvider } from '@/knowledge/KnowledgeProvider'
import { AI_ENGINEERING, useHome } from '@/lib/features'
import { LAB_PATH } from '@/lib/navSections'
import { PracticeContext } from '@/lib/practice'
import { AuthorLayout } from '@/components/AuthorLayout'
import { AuthorGenerationPage } from '@/pages/AuthorGenerationPage'
import { AuthorPage } from '@/pages/AuthorPage'
import { AuthorProductPage } from '@/pages/AuthorProductPage'
import { AuthorSpendPage } from '@/pages/AuthorSpendPage'
import { BoardPage } from '@/pages/BoardPage'
import { CardsPage } from '@/pages/CardsPage'
import { KnowledgePage } from '@/pages/KnowledgePage'
import { LoginPage } from '@/pages/LoginPage'
import { ModulePage } from '@/pages/ModulePage'
import { LessonLanding, SubtopicPage } from '@/pages/SubtopicPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { ProblemPage } from '@/pages/ProblemPage'
import { ProblemsPage } from '@/pages/ProblemsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { TechniquePage } from '@/pages/TechniquePage'

// loaded when first opened: the editor and the markdown with its math are most
// of the bundle, and the board needs neither
const CardPage = lazy(() => import('@/pages/CardPage').then((m) => ({ default: m.CardPage })))
// lazy, as the card is: a lesson the queue offers reads through the Markdown renderer
const QueuePage = lazy(() => import('@/pages/QueuePage').then((m) => ({ default: m.QueuePage })))
const ExamPage = lazy(() => import('@/pages/ExamPage').then((m) => ({ default: m.ExamPage })))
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
const HomePage = lazy(() => import('@/lab/HomePage').then((m) => ({ default: m.HomePage })))
const LabPage = lazy(() => import('@/lab/LabPage').then((m) => ({ default: m.LabPage })))
const PrivacyPage = lazy(() =>
  import('@/pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })),
)
const TermsPage = lazy(() => import('@/pages/TermsPage').then((m) => ({ default: m.TermsPage })))

function App() {
  const sitting = useMatch('/algorithms/problems/:problemSlug') !== null
  const recall = useMatch('/algorithms/cards/:slug/recall/*') !== null
  const lab = useMatch(`${LAB_PATH}/:labId`) !== null
  // a sitting and the lab fill the window under their own toolbar:
  // `web-app/pages/shell/`
  const workspace = sitting || recall || lab
  // nothing in the menu is reachable before signing in, and the three pages
  // open without a session
  const signingIn = useMatch(LOGIN) !== null
  const readingPolicy = useMatch(PRIVACY) !== null
  const readingTerms = useMatch(TERMS) !== null
  const open = signingIn || readingPolicy || readingTerms
  // a test's or a queue's question screen: the page frame without its navigation
  const [practice, setPractice] = useState(false)

  // the copy is kept for a session alone: the three pages open without one
  const Session = open ? Fragment : KnowledgeProvider

  return (
    <PracticeContext.Provider value={setPractice}>
    <Session>
      {workspace || practice ? null : !open && <NavMenu />}
      {!open && !workspace && <SyncStatus />}
      <Frame workspace={workspace} bare={signingIn} practice={practice}>
        <Broke>
          <Suspense fallback={<p className="text-meta text-muted-foreground">{LOADING}</p>}>
            <Routes>
              <Route path="algorithms">
                <Route index element={<BoardPage />} />
                <Route path="/algorithms/problems" element={<ProblemsPage />} />
                <Route path="/algorithms/cards" element={<CardsPage />} />
              </Route>
              <Route path="algorithms/cards/:slug" element={<CardPage />} />
              <Route path="algorithms/cards/:slug/recall" element={<DrawnRecallPage />} />
              <Route path="algorithms/cards/:slug/recall/:template" element={<RecallPage />} />
              <Route path="algorithms/techniques/:technique" element={<TechniquePage />} />
              <Route path="algorithms/problems/:problemSlug" element={<ProblemPage />} />
              <Route index element={<HomeRedirect />} />
              <Route>
                <Route path="knowledge" element={<KnowledgePage />} />
                <Route path="knowledge/:module" element={<ModulePage />} />
                <Route path="knowledge/:module/study" element={<QueuePage />} />
                <Route path="knowledge/:module/:sub" element={<SubtopicPage />} />
              </Route>
              <Route path="knowledge/queue" element={<QueuePage />} />
              <Route path="knowledge/:module/lessons/:lesson" element={<LessonLanding />} />
              <Route path="knowledge/:module/exam" element={<ExamPage />} />
              <Route path="ai-engineering" element={<HomePage />} />
              <Route path="ai-engineering/lab" element={<Navigate to={AI_ENGINEERING} replace />} />
              <Route path="ai-engineering/lab/:labId" element={<LabPage />} />
              <Route path="start" element={<HomeRedirect />} />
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
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </Broke>
      </Frame>
    </Session>
    </PracticeContext.Provider>
  )
}

// waits for the account on a browser's first load alone: `useHome`
function HomeRedirect() {
  const home = useHome()
  if (home === null) return <p className="text-meta text-muted-foreground">{LOADING}</p>
  return <Navigate to={home} replace />
}

// All sitting routes share the full-height editor workspace.
function Frame({
  workspace,
  bare,
  practice,
  children,
}: {
  workspace: boolean
  bare: boolean
  practice: boolean
  children: ReactNode
}) {
  // the login fills the window with its own two columns: `web-app/pages/login/`
  if (bare) return <>{children}</>
  if (workspace)
    return (
      <main className="flex flex-col lg:h-dvh *:flex *:min-h-0 *:flex-1 *:flex-col">
        {children}
      </main>
    )
  return <PageFrame practice={practice}>{children}</PageFrame>
}

export default App
