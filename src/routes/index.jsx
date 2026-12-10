import { lazy, Suspense } from 'react'
import { createHashRouter, Navigate } from 'react-router'
import RegistrationPage from '../pages/RegistrationPage'
import LeaderboardPage from '../pages/LeaderboardPage'

// pdf.js is large: loaded only when the T&C are opened
const TermsPage = lazy(() => import('../pages/TermsPage'))

// Tablet opens #/ , TV opens #/leaderboard; #/terms is the T&C reader linked from the form
export const router = createHashRouter([
  { path: '/', element: <RegistrationPage /> },
  { path: '/terms', element: <Suspense><TermsPage /></Suspense> },
  { path: '/leaderboard', element: <LeaderboardPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
])
