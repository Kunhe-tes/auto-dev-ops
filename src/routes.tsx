import { lazy } from 'react'
export const pageRoutes = [
  { path: '/', Component: lazy(() => import('./pages/Dashboard')) },
  { path: '/development/new', Component: lazy(() => import('./pages/New')) },
  { path: '/development/:taskId/review', Component: lazy(() => import('./pages/Review')) },
  { path: '/development/:taskId', Component: lazy(() => import('./pages/Studio')) },
  { path: '/mock-preview/:taskId', Component: lazy(() => import('./pages/Preview')) },
]
