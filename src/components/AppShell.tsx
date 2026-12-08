import type { ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { BookOpen, CalendarHeart, LogOut, Settings, ShoppingBasket } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useKitchenStore } from '@/stores/kitchenStore'
import { toast } from '@/stores/toastStore'
import GlobalTimerBar from './GlobalTimerBar'
import ToastHost from './ToastHost'

interface AppShellProps {
  children: ReactNode
  hideNav?: boolean
  currentRecipeId?: string
  /** 'cook' paints the whole screen in the cobalt cook-mode theme */
  theme?: 'default' | 'cook'
  /** Narrow reading width for detail-style pages */
  narrow?: boolean
}

const NAV_ITEMS = [
  { to: '/', label: '菜本', icon: BookOpen },
  { to: '/events', label: '饭局', icon: CalendarHeart },
  { to: '/kitchen', label: '清单', icon: ShoppingBasket },
  { to: '/manage', label: '管理', icon: Settings },
]

export default function AppShell({
  children,
  hideNav = false,
  currentRecipeId,
  theme = 'default',
  narrow = false,
}: AppShellProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const currentUser = useAuthStore(s => s.user)
  const logout = useAuthStore(s => s.logout)
  const activeEvent = useKitchenStore(s => s.getActiveEvent())
  const shoppingCount = useKitchenStore(
    s => s.shoppingItems.filter(i => !i.isStaple && !i.checked).length,
  )
  const orderedCount = activeEvent?.orderedDishes.length || 0

  const isActive = (to: string) =>
    to === '/' ? location.pathname === '/' : location.pathname.startsWith(to)
  const badgeFor = (to: string) =>
    to === '/events' ? orderedCount : to === '/kitchen' ? shoppingCount : 0

  return (
    <div
      className={`min-h-dvh bg-canvas text-ink flex flex-col lg:flex-row ${
        theme === 'cook' ? 'cook-theme' : ''
      }`}
    >
      <ToastHost />

      {/* Desktop navigation rail */}
      {!hideNav && (
        <aside className="hidden lg:flex lg:flex-col lg:w-52 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh px-4 py-6 justify-between border-r border-line">
          <div>
            <NavLink to="/" className="block px-2 pb-8">
              <span className="font-display text-[1.75rem] leading-none text-rim block">李娃厨房</span>
              <span className="text-xs text-ink-muted mt-1.5 block">私房菜本，饭局点菜</span>
            </NavLink>

            <nav aria-label="主导航" className="flex flex-col gap-1">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
                const active = isActive(to)
                const badge = badgeFor(to)
                return (
                  <NavLink
                    key={to}
                    to={to}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center justify-between pl-3 pr-2.5 py-2.5 rounded-full text-[0.9375rem] font-semibold transition-colors ${
                      active
                        ? 'bg-rim text-white'
                        : 'text-ink-muted hover:bg-surface hover:text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                    {badge > 0 && (
                      <span
                        className={`min-w-6 px-1.5 py-0.5 rounded-full text-xs font-bold tabular-nums text-center ${
                          active ? 'bg-white text-rim' : 'bg-chili text-white'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </NavLink>
                )
              })}
            </nav>
          </div>

          {currentUser && (
            <div className="pt-4 border-t border-line flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <div className="text-xs text-ink-muted">当前账号</div>
                <div className="text-sm font-bold text-ink truncate">{currentUser.username}</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await logout()
                  toast('已退出登录')
                  navigate('/login', { replace: true })
                }}
                aria-label="退出登录"
                title="退出登录"
                className="icon-btn shrink-0 text-ink-muted hover:text-chili"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </aside>
      )}

      <main className={`flex-1 min-w-0 w-full ${hideNav ? '' : 'pb-24 lg:pb-10'}`}>
        <div
          className={`w-full mx-auto px-4 sm:px-6 lg:px-8 pt-3 safe-top ${
            narrow ? 'max-w-3xl' : 'max-w-6xl'
          }`}
        >
          <GlobalTimerBar currentRecipeId={currentRecipeId} />
          {children}
        </div>
      </main>

      {/* Mobile bottom tab bar */}
      {!hideNav && (
        <nav
          aria-label="底部导航"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface border-t border-line safe-bottom-bar"
        >
          <div className="grid grid-cols-4 max-w-lg mx-auto">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = isActive(to)
              const badge = badgeFor(to)
              return (
                <NavLink
                  key={to}
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 pt-2 pb-1 text-xs font-semibold transition-colors ${
                    active ? 'text-rim' : 'text-ink-muted'
                  }`}
                >
                  {/* Active tab wears a cobalt rim */}
                  <span
                    aria-hidden="true"
                    className={`absolute top-0 h-[3px] w-8 rounded-b-full transition-colors ${
                      active ? 'bg-rim' : 'bg-transparent'
                    }`}
                  />
                  <span className="relative">
                    <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
                    {badge > 0 && (
                      <span className="absolute -top-1.5 -right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-chili text-white text-[10px] font-bold tabular-nums flex items-center justify-center ring-2 ring-surface">
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </span>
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
