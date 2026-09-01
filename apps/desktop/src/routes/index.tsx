import type { RouteObject } from 'react-router-dom'
import App from '../App'
import { ProtectedRoute } from '../features/auth/ProtectedRoute'

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <App />,
    children: [
      {
        element: <ProtectedRoute />,
        children: [
          {
            index: true,
            lazy: () => import('../pages/Dashboard').then((m) => ({ Component: m.default })),
          },
          {
            path: 'topics',
            lazy: () => import('../pages/Topics').then((m) => ({ Component: m.default })),
          },
          {
            path: 'topics/:topicId',
            lazy: () => import('../pages/TopicDetail').then((m) => ({ Component: m.default })),
          },
          {
            path: 'review',
            lazy: () => import('../pages/ReviewCenter').then((m) => ({ Component: m.default })),
          },
          {
            path: 'study/:topicId',
            lazy: () => import('../pages/Study').then((m) => ({ Component: m.default })),
          },
          {
            path: 'study/mixed',
            lazy: () => import('../pages/MixedReview').then((m) => ({ Component: m.default })),
          },
          {
            path: 'study/weak',
            lazy: () => import('../pages/WeakCards').then((m) => ({ Component: m.default })),
          },
          {
            path: 'study/due',
            lazy: () => import('../pages/DueCards').then((m) => ({ Component: m.default })),
          },
          {
            path: 'settings',
            lazy: () => import('../pages/Settings').then((m) => ({ Component: m.default })),
          },
          {
            path: 'qr-sync',
            lazy: () => import('../pages/QRSync').then((m) => ({ Component: m.default })),
          },
          {
            path: 'pricing',
            lazy: () => import('../pages/Pricing').then((m) => ({ Component: m.default })),
          },
          {
            path: 'success',
            lazy: () => import('../pages/Success').then((m) => ({ Component: m.default })),
          },
          {
            path: 'overlay',
            lazy: () => import('../pages/Overlay').then((m) => ({ Component: m.default })),
          },
          {
            path: '*',
            lazy: () => import('../pages/NotFound').then((m) => ({ Component: m.default })),
          },
        ],
      },
      {
        path: '*',
        lazy: () => import('../pages/NotFound').then((m) => ({ Component: m.default })),
      },
    ],
  },
  {
    path: '/login',
    lazy: () => import('../pages/Login').then((m) => ({ Component: m.default })),
  },
  {
    path: '*',
    lazy: () => import('../pages/NotFound').then((m) => ({ Component: m.default })),
  },
]
