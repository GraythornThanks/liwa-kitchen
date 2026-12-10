import { useEffect } from 'react'
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { repository } from '@/adapters/repository'
import ToastHost from '@/components/ToastHost'
import CookModePage from '@/pages/CookModePage'
import EventMatchPage from '@/pages/EventMatchPage'
import EventsPage from '@/pages/EventsPage'
import InvitePage from '@/pages/InvitePage'
import KitchenPage from '@/pages/KitchenPage'
import LoginPage from '@/pages/LoginPage'
import ManagePage from '@/pages/ManagePage'
import RecipeDetailPage from '@/pages/RecipeDetailPage'
import RecipeEditPage from '@/pages/RecipeEditPage'
import RecipesPage from '@/pages/RecipesPage'
import TagsManagePage from '@/pages/TagsManagePage'
import { useAuthStore } from '@/stores/authStore'
import { useKitchenStore } from '@/stores/kitchenStore'
import { useTimerStore } from '@/stores/timerStore'
import { toast } from '@/stores/toastStore'

function RequireAuth() {
  const location = useLocation()
  const initialized = useAuthStore(s => s.initialized)
  const authenticated = useAuthStore(s => s.authenticated)
  const initAuth = useAuthStore(s => s.initAuth)
  const ensureInitialized = useKitchenStore(s => s.ensureInitialized)
  const resetSessionState = useKitchenStore(s => s.resetSessionState)

  useEffect(() => {
    void (async () => {
      const ok = initialized ? authenticated : await initAuth()
      if (ok) {
        await ensureInitialized()
      } else {
        resetSessionState()
      }
    })()
  }, [authenticated, ensureInitialized, initAuth, initialized, resetSessionState])

  if (!initialized) {
    return (
      <div className="min-h-dvh bg-canvas text-ink flex flex-col items-center justify-center px-4">
        <ToastHost />
        <p className="font-display text-[2rem] leading-none text-rim m-0">李娃厨房</p>
        <p className="text-sm text-ink-muted mt-2 mb-0" role="status" aria-live="polite">
          正在验证登录状态…
        </p>
      </div>
    )
  }

  if (!authenticated) {
    const from = `${location.pathname}${location.search}`
    return <Navigate to="/login" state={{ from }} replace />
  }

  return <Outlet />
}

function AppBootstrap() {
  const navigate = useNavigate()
  const initTimers = useTimerStore(s => s.initTimers)

  useEffect(() => {
    const unsub = repository.onError(msg => toast(msg, 'error'))
    void initTimers()
    return unsub
  }, [initTimers])

  // Sync cloud options & data whenever returning to Web tab or Android app foreground
  useEffect(() => {
    const syncIfStale = () => {
      if (!useAuthStore.getState().authenticated) return
      const { syncing, lastSyncedAt, refreshFromCloud } = useKitchenStore.getState()
      if (syncing || Date.now() - lastSyncedAt < 5000) return
      void refreshFromCloud()
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncIfStale()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    let appStateHandle: { remove: () => Promise<void> } | null = null
    if (Capacitor.isNativePlatform()) {
      void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) syncIfStale()
      }).then((h) => {
        appStateHandle = h
      })
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      void appStateHandle?.remove()
    }
  }, [])

  // Android hardware back button handling in Capacitor APK
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let handle: { remove: () => Promise<void> } | null = null
    void CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (
        canGoBack
        && window.location.pathname !== '/'
        && window.location.pathname !== '/login'
      ) {
        navigate(-1)
      } else {
        void CapacitorApp.exitApp()
      }
    }).then((h) => {
      handle = h
    })
    return () => {
      void handle?.remove()
    }
  }, [navigate])

  return (
    <Routes>
      {/* Sole public route: friend dish-ordering invite link */}
      <Route path="/invite" element={<InvitePage />} />

      {/* Account & token sign-in */}
      <Route path="/login" element={<LoginPage />} />

      {/* All app pages require authentication */}
      <Route element={<RequireAuth />}>
        <Route path="/" element={<RecipesPage />} />
        <Route path="/recipes/new" element={<RecipeEditPage />} />
        <Route path="/recipes/:id" element={<RecipeDetailPage />} />
        <Route path="/recipes/:id/edit" element={<RecipeEditPage />} />
        <Route path="/recipes/:id/cook" element={<CookModePage />} />
        <Route path="/tags" element={<TagsManagePage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/match" element={<EventMatchPage />} />
        <Route path="/kitchen" element={<KitchenPage />} />
        <Route path="/manage" element={<ManagePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppBootstrap />
    </BrowserRouter>
  )
}
