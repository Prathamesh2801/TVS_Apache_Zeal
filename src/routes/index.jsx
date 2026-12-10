import { createHashRouter, Navigate } from 'react-router'
import RegistrationPage from '../pages/RegistrationPage'
import LeaderboardPage from '../pages/LeaderboardPage'
import { loadTermsPage } from '../services/terms'

// Tablet opens #/ , TV opens #/leaderboard; #/terms is the T&C reader linked from the form.
// The reader (pdf.js is large) is its own chunk, preloaded by the form. Route `lazy` (not React.lazy
// + Suspense) keeps the form on screen until it's ready, so the switch never flashes a blank screen.
export const router = createHashRouter([
  { path: '/', element: <RegistrationPage /> },
  { path: '/terms', lazy: async () => ({ Component: (await loadTermsPage()).default }) },
  { path: '/leaderboard', element: <LeaderboardPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
])
