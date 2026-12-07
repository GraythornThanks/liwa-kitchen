import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { BookOpen, CalendarHeart, Settings, ShoppingBasket } from 'lucide-react'
import { useKitchenStore } from '@/stores/kitchenStore'
import GlobalTimerBar from './GlobalTimerBar'
import ToastHost from './ToastHost'

interface AppShellProps {
  children: ReactNode
  hideNav?: boolean
  currentRecipeId?: string
}

const NAV_ITEMS = [
  { to: '/', label: '菜本', icon: BookOpen },
  { to: '/events', label: '饭局', icon: CalendarHeart },
  { to: '/kitchen', label: '清单', icon: ShoppingBasket },
  { to: '/manage', label: '管理', icon: Settings },
]

export default function AppShell({ children, hideNav = false, currentRecipeId }: AppShellProps) {
  const location = useLocation()
  const activeEvent = useKitchenStore(s => s.getActiveEvent())
  const shoppingCount = useKitchenStore(
    s => s.shoppingItems.filter(i => !i.isStaple && !i.checked).length,
  )
  const orderedCount = activeEvent?.orderedDishes.length || 0

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col lg:flex-row">
      <ToastHost />

      {/* Desktop / wide tablet left navigation rail */}
      {!hideNav && (
        <aside className="hidden lg:flex lg:flex-col lg:w-56 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh bg-surface border-r border-border-warm px-4 py-5 justify-between">
          <div>
            <div className="flex items-center gap-2.5 px-2 pb-6">
              <img src="/icon.svg" alt="李娃厨房" className="w-9 h-9 rounded-xl shadow-sm" />
              <div>
                <div className="text-base font-bold tracking-tight text-ink">李娃厨房</div>
                <div className="text-xs text-ink-muted">私房菜本与聚餐点菜</div>
              </div>
            </div>

            <nav aria-label="主导航" className="flex flex-col gap-1.5">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
                const isActive =
                  to === '/' ? location.pathname === '/' : location.pathname.startsWith(to)
                const badge =
                  to === '/events'
                    ? orderedCount
                    : to === '/kitchen'
                      ? shoppingCount
                      : 0
                return (
                  <NavLink
                    key={to}
                    to={to}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-hearth-tint text-hearth'
                        : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4.5 h-4.5" aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                    {badge > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold tabular-nums bg-hearth text-white">
                        {badge}
                      </span>
                    )}
                  </NavLink>
                )
              })}
            </nav>
          </div>

          <div className="px-3 py-2.5 rounded-xl bg-surface-subtle text-xs text-ink-muted">
            PWA · Android 同步版
          </div>
        </aside>
      )}

      {/* Main content area */}
      <main
        className={`flex-1 min-w-0 w-full ${
          hideNav ? '' : 'pb-24 lg:pb-8'
        }`}
      >
        <div className="w-full max-w-6xl mx-auto px-3 sm:px-5 pt-3 safe-top">
          <GlobalTimerBar currentRecipeId={currentRecipeId} />
          {children}
        </div>
      </main>

      {/* Mobile bottom tab bar */}
      {!hideNav && (
        <nav
          aria-label="底部导航"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface/95 backdrop-blur-md border-t border-border-warm safe-bottom-bar"
        >
          <div className="grid grid-cols-4 max-w-lg mx-auto">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const isActive =
                to === '/' ? location.pathname === '/' : location.pathname.startsWith(to)
              const badge =
                to === '/events'
                  ? orderedCount
                  : to === '/kitchen'
                    ? shoppingCount
                    : 0
              return (
                <NavLink
                  key={to}
                  to={to}
                  className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-semibold transition-colors ${
                    isActive ? 'text-hearth' : 'text-ink-muted'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                    {badge > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-hearth text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </div>
                  <span>{label}</span>
                </NavLink>
              )
            })}
          </div>
        </nav>
      )}
    </div>
  )
}
