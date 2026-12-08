import { createHashRouter, Navigate } from 'react-router'
import RegistrationPage from '../pages/RegistrationPage'
import LeaderboardPage from '../pages/LeaderboardPage'

// Tablet opens #/ , TV opens #/leaderboard
export const router = createHashRouter([
  { path: '/', element: <RegistrationPage /> },
  { path: '/leaderboard', element: <LeaderboardPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
])
