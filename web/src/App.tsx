import { Fragment, lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useMatch } from 'react-router'

import { LOADING } from '@climb/core'
import { DELETION, LOGIN, PRIVACY, TERMS } from '@/api/client'
import { Broke } from '@/components/Broke'
import { NavMenu } from '@/components/NavMenu'
import { KnowledgeProvider } from '@/knowledge/KnowledgeProvider'
import { cn } from '@/lib/utils'
import { AuthorLayout } from '@/components/AuthorLayout'
import { AuthorGenerationPage } from '@/pages/AuthorGenerationPage'
import { AuthorPage } from '@/pages/AuthorPage'
import { AuthorProductPage } from '@/pages/AuthorProductPage'
import { AuthorSpendPage } from '@/pages/AuthorSpendPage'
import { BoardPage } from '@/pages/BoardPage'
import { CardsPage } from '@/pages/CardsPage'
import { FillPage } from '@/pages/FillPage'
import { GuidePage } from '@/pages/GuidePage'
import { JudgePage } from '@/pages/JudgePage'
import { KnowledgePage } from '@/pages/KnowledgePage'
import { LoginPage } from '@/pages/LoginPage'
import { ModulePage } from '@/pages/ModulePage'
import { SubtopicPage } from '@/pages/SubtopicPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { AITaskPage } from '@/pages/AITaskPage'
import { AITasksPage } from '@/pages/AITasksPage'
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

function App() {
  // the statement and the editor sit side by side, which a reading column is
  // too narrow for. The problem's page holds them
  const sitting = useMatch('/problems/:problemId') !== null
  const cold = useMatch('/cold/:sittingId') !== null
  const wide = sitting || cold
  // the author pages hold the navigation's column beside the reading column
  const author = useMatch({ path: '/author', end: false }) !== null
  const width = wide ? 'max-w-wide' : author ? 'max-w-author' : 'max-w-reading'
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
      {!open && <NavMenu width={width} />}
      <main className={cn('mx-auto p-gutter', width)}>
        <Broke>
          <Suspense fallback={<p className="text-meta text-muted-foreground">{LOADING}</p>}>
            <Routes>
              {/* the board is where every sitting starts: the user picks the
                technique, never a problem id */}
              <Route index element={<BoardPage />} />
              <Route path="problems" element={<ProblemsPage />} />
              <Route path="judge" element={<JudgePage />} />
              <Route path="fill" element={<FillPage />} />
              <Route path="cards" element={<CardsPage />} />
              <Route path="cards/:slug" element={<CardPage />} />
              <Route path="cards/:slug/recall" element={<DrawnRecallPage />} />
              <Route path="cards/:slug/recall/:template" element={<RecallPage />} />
              <Route path="techniques/:technique" element={<TechniquePage />} />
              {/* the path names the problem, and `?technique=` names where the
                pick came from: Phase 11 opens the same page from a ladder */}
              <Route path="problems/:problemId" element={<ProblemPage />} />
              <Route path="cold/:sittingId" element={<ColdPage />} />
              <Route path="ai-tasks" element={<AITasksPage />} />
              <Route path="ai-tasks/:taskId" element={<AITaskPage />} />
              <Route path="knowledge" element={<KnowledgePage />} />
              <Route path="knowledge/queue" element={<QueuePage />} />
              <Route path="knowledge/modules/:module" element={<ModulePage />} />
              <Route path="knowledge/modules/:module/:sub" element={<SubtopicPage />} />
              <Route path="knowledge/lessons" element={<LessonsPage />} />
              <Route path="knowledge/lessons/:module/:lesson" element={<LessonPage />} />
              <Route path="knowledge/certifications" element={<CertificationsPage />} />
              <Route path="knowledge/exam" element={<ExamPage />} />
              <Route path="start" element={<GuidePage />} />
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
      </main>
    </Session>
  )
}

export default App
