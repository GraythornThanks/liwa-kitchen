import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { repository } from '@/adapters/repository'
import CookModePage from '@/pages/CookModePage'
import EventMatchPage from '@/pages/EventMatchPage'
import EventsPage from '@/pages/EventsPage'
import InvitePage from '@/pages/InvitePage'
import KitchenPage from '@/pages/KitchenPage'
import ManagePage from '@/pages/ManagePage'
import RecipeDetailPage from '@/pages/RecipeDetailPage'
import RecipeEditPage from '@/pages/RecipeEditPage'
import RecipesPage from '@/pages/RecipesPage'
import TagsManagePage from '@/pages/TagsManagePage'
import { useAuthStore } from '@/stores/authStore'
import { useKitchenStore } from '@/stores/kitchenStore'
import { useTimerStore } from '@/stores/timerStore'
import { toast } from '@/stores/toastStore'

function AppBootstrap() {
  const location = useLocation()
  const navigate = useNavigate()
  const initAuth = useAuthStore(s => s.initAuth)
  const ensureInitialized = useKitchenStore(s => s.ensureInitialized)
  const initTimers = useTimerStore(s => s.initTimers)

  useEffect(() => {
    const unsub = repository.onError(msg => toast(msg, 'error'))
    void initTimers()

    const isInviteRoute = location.pathname.startsWith('/invite')
    if (!isInviteRoute) {
      void (async () => {
        await initAuth()
        await ensureInitialized()
      })()
    }
    return unsub
  }, [initAuth, ensureInitialized, initTimers, location.pathname])

  // Android hardware back button handling in Capacitor APK
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let handle: { remove: () => Promise<void> } | null = null
    void CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack && window.location.pathname !== '/') {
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
      <Route path="/" element={<RecipesPage />} />
      <Route path="/recipes/new" element={<RecipeEditPage />} />
      <Route path="/recipes/:id" element={<RecipeDetailPage />} />
      <Route path="/recipes/:id/edit" element={<RecipeEditPage />} />
      <Route path="/recipes/:id/cook" element={<CookModePage />} />
      <Route path="/tags" element={<TagsManagePage />} />
      <Route path="/events" element={<EventsPage />} />
      <Route path="/events/match" element={<EventMatchPage />} />
      <Route path="/invite" element={<InvitePage />} />
      <Route path="/kitchen" element={<KitchenPage />} />
      <Route path="/manage" element={<ManagePage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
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
