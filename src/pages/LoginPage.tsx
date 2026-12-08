import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, KeyRound, ShieldAlert } from 'lucide-react'
import ToastHost from '@/components/ToastHost'
import { useAuthStore } from '@/stores/authStore'
import { useKitchenStore } from '@/stores/kitchenStore'
import { toast } from '@/stores/toastStore'

interface LocationState {
  from?: string
}

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const authenticated = useAuthStore(s => s.authenticated)
  const initialized = useAuthStore(s => s.initialized)
  const initAuth = useAuthStore(s => s.initAuth)
  const login = useAuthStore(s => s.login)
  const loginByToken = useAuthStore(s => s.loginByToken)
  const refreshFromCloud = useKitchenStore(s => s.refreshFromCloud)

  const [mode, setMode] = useState<'password' | 'token'>('password')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showToken, setShowToken] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const usernameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const tokenRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!initialized) {
      void initAuth()
    }
  }, [initAuth, initialized])

  const rawFrom = (location.state as LocationState | null)?.from || '/'
  const redirectTarget =
    rawFrom.startsWith('/login') || !rawFrom.startsWith('/') ? '/' : rawFrom

  if (authenticated) {
    return <Navigate to={redirectTarget} replace />
  }

  const switchMode = (nextMode: 'password' | 'token') => {
    setMode(nextMode)
    setErrorMsg('')
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return
    setErrorMsg('')

    if (mode === 'password') {
      if (!username.trim()) {
        setErrorMsg('请输入登录账号')
        usernameRef.current?.focus()
        return
      }
      if (!password) {
        setErrorMsg('请输入登录密码')
        passwordRef.current?.focus()
        return
      }

      setSubmitting(true)
      try {
        const res = await login(username.trim(), password)
        if (!res.ok) {
          setErrorMsg(res.message || '账号或密码不正确')
          passwordRef.current?.focus()
          return
        }
        await refreshFromCloud()
        toast('已登录并同步厨房数据', 'success')
        navigate(redirectTarget, { replace: true })
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (!accessToken.trim()) {
      setErrorMsg('请输入访问令牌')
      tokenRef.current?.focus()
      return
    }

    setSubmitting(true)
    try {
      const res = await loginByToken(accessToken.trim())
      if (!res.ok) {
        setErrorMsg(res.message || '访问令牌无效或已过期')
        tokenRef.current?.focus()
        return
      }
      await refreshFromCloud()
      toast('令牌验证通过，已同步厨房数据', 'success')
      navigate(redirectTarget, { replace: true })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink px-4 pt-10 pb-12 sm:pt-16 safe-top">
      <ToastHost />

      <main className="w-full max-w-[23.5rem] mx-auto">
        <header className="mb-6">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="" width={34} height={34} className="w-8 h-8 rounded-lg" />
            <h1 className="font-display text-[2.125rem] leading-none text-rim m-0">李娃厨房</h1>
          </div>
          <p className="text-sm text-ink-muted mt-2 mb-0">
            登录账号进入私房菜本、饭局与买菜清单
          </p>
        </header>

        <section className="bg-surface border-[1.5px] border-line border-t-4 border-t-rim rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-5">
            <h2 id="login-heading" className="text-lg font-bold text-ink m-0">
              {mode === 'password' ? '账号登录' : '访问令牌登录'}
            </h2>
            <button
              type="button"
              onClick={() => switchMode(mode === 'password' ? 'token' : 'password')}
              className="text-xs font-semibold text-rim hover:underline cursor-pointer min-h-0 py-1 px-1"
            >
              {mode === 'password' ? '使用令牌登录' : '返回密码登录'}
            </button>
          </div>

          <form
            method="post"
            action="/api/kitchen-sync"
            aria-labelledby="login-heading"
            onSubmit={e => void handleSubmit(e)}
            className="flex flex-col gap-4"
          >
            {mode === 'password' ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="login-username" className="text-sm font-semibold text-ink">
                    账号
                  </label>
                  <input
                    ref={usernameRef}
                    id="login-username"
                    name="username"
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value)
                      if (errorMsg) setErrorMsg('')
                    }}
                    autoComplete="username"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="next"
                    required
                    aria-invalid={Boolean(errorMsg) || undefined}
                    aria-describedby={errorMsg ? 'login-error' : undefined}
                    className="field !text-base"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="login-password" className="text-sm font-semibold text-ink">
                      密码
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowPassword(v => !v)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? '隐藏密码' : '显示密码'}
                      aria-describedby="login-pw-reveal-note"
                      className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-rim cursor-pointer min-h-0 py-0.5 px-1"
                    >
                      {showPassword ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>隐藏</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>显示</span>
                        </>
                      )}
                    </button>
                    <span id="login-pw-reveal-note" className="sr-only">
                      切换后将在屏幕上明文显示密码
                    </span>
                  </div>
                  <input
                    ref={passwordRef}
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      if (errorMsg) setErrorMsg('')
                    }}
                    autoComplete="current-password"
                    enterKeyHint="done"
                    required
                    aria-invalid={Boolean(errorMsg) || undefined}
                    aria-describedby={errorMsg ? 'login-error' : undefined}
                    className="field !text-base"
                  />
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-access-token" className="text-sm font-semibold text-ink">
                    访问令牌
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowToken(v => !v)}
                    aria-pressed={showToken}
                    aria-label={showToken ? '隐藏令牌' : '显示令牌'}
                    className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-rim cursor-pointer min-h-0 py-0.5 px-1"
                  >
                    {showToken ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>隐藏</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>显示</span>
                      </>
                    )}
                  </button>
                </div>
                <input
                  ref={tokenRef}
                  id="login-access-token"
                  name="accessToken"
                  type={showToken ? 'text' : 'password'}
                  value={accessToken}
                  onChange={(e) => {
                    setAccessToken(e.target.value)
                    if (errorMsg) setErrorMsg('')
                  }}
                  placeholder="lkt_…"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="done"
                  required
                  aria-invalid={Boolean(errorMsg) || undefined}
                  aria-describedby={errorMsg ? 'login-error' : 'login-token-hint'}
                  className="field font-mono !text-base"
                />
                <span id="login-token-hint" className="text-xs text-ink-muted">
                  粘贴在「管理 → 访问令牌」中签发的令牌。
                </span>
              </div>
            )}

            {errorMsg && (
              <div
                id="login-error"
                role="alert"
                className="flex items-start gap-2 rounded-lg bg-chili-tint text-chili px-3 py-2.5 text-sm font-medium"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary w-full mt-1"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? '正在登录…' : '登录厨房'}</span>
            </button>
          </form>
        </section>

        <p className="text-xs text-ink-muted leading-relaxed mt-5 mb-0">
          受邀好友点菜无需登录，直接打开群里分享的饭局点菜链接即可。
        </p>
      </main>
    </div>
  )
}
