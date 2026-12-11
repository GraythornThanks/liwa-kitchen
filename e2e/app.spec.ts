import { expect, test, type Page } from '@playwright/test'

const API_URL_RE = /\/api\/(auth|space|recipes|events|invite)/

function createMockCloudState() {
  return {
    role: 'owner',
    inviteToken: 'inv-e2e-test',
    ownerClaimCode: 'own-950a89',
    friendTaboos: ['小明：海鲜过敏'],
    tags: ['🐷 猪肉', '🐮 牛肉', '🐔 鸡肉', '🥬 素菜'],
    recipes: [
      {
        id: 'r-la-jiao-chao-rou',
        title: '农家辣椒炒肉',
        isPublicDemo: false,
        isSignature: false,
        tags: ['🐷 猪肉'],
        ingredientBowls: [
          { id: 'b1', name: '碗 1', items: ['五花肉 切薄片'] },
          { id: 'b2', name: '碗 2', items: ['螺丝椒 拍松滚刀切'] },
          { id: 'b3', name: '碗 3', items: ['大蒜 拍碎', '豆豉'] },
          { id: 'b4', name: '调料', items: ['食盐', '白糖', '鸡粉', '生抽', '蚝油', '老抽'] },
        ],
        ingredients: [
          { rawName: '五花肉 切薄片', standardName: '五花肉', category: '肉禽蛋', amount: null, unit: '', amountText: '适量', role: 'main' },
          { rawName: '螺丝椒 拍松滚刀切', standardName: '螺丝椒', category: '蔬果区', amount: null, unit: '', amountText: '适量', role: 'main' },
          { rawName: '食盐', standardName: '食盐', category: '粮油调味', amount: null, unit: '', amountText: '适量', role: 'seasoning' },
          { rawName: '鸡粉', standardName: '鸡粉', category: '粮油调味', amount: null, unit: '', amountText: '适量', role: 'seasoning' },
          { rawName: '生抽', standardName: '生抽', category: '粮油调味', amount: null, unit: '', amountText: '适量', role: 'seasoning' },
          { rawName: '蚝油', standardName: '蚝油', category: '粮油调味', amount: null, unit: '', amountText: '适量', role: 'seasoning' },
          { rawName: '老抽', standardName: '老抽', category: '粮油调味', amount: null, unit: '', amountText: '适量', role: 'seasoning' },
        ],
        steps: [
          { stepNo: 1, heat: '中火', text: '起锅下五花肉煸炒 2 分钟出油脂至边缘微焦。', timerSeconds: 120 },
          { stepNo: 2, heat: '大火', text: '下螺丝椒煸出虎皮，再下拍蒜豆豉调味出锅。' },
        ],
        updatedAt: '2026-12-07',
      },
    ],
    events: [
      {
        id: 'evt-weekend',
        eventType: 'gathering',
        title: '周末小聚',
        mealDate: '2026-12-12',
        mealSlot: '晚餐',
        headcount: 4,
        status: 'open',
        orderedDishes: [
          { recipeId: 'r-la-jiao-chao-rou', portions: 1, orderedBy: '主理人' },
        ],
      },
    ],
    activeEventId: 'evt-weekend',
    fridgeItems: null as Array<Record<string, unknown>> | null,
    shoppingItems: null as Array<Record<string, unknown>> | null,
    pantryStaples: null as string[] | null,
    quickMiscItems: null as string[] | null,
    quickFridgePicks: null as Record<string, string[]> | null,
    aisleCategories: null as string[] | null,
    ingredientZoneMap: null as Record<string, string> | null,
  }
}

async function attachCloudMock(page: Page, startAuthenticated = true) {
  const state = createMockCloudState()
  let isAuthed = startAuthenticated
  const validToken = 'lks_e2e_mock_session_token'

  if (startAuthenticated) {
    await page.addInitScript((tok) => {
      localStorage.setItem('liwa_auth_token_v1', JSON.stringify(tok))
      localStorage.setItem(
        'liwa_auth_user_v1',
        JSON.stringify({ id: 'usr-admin', username: 'admin', role: 'owner' }),
      )
      localStorage.setItem('liwa_user_role_v1', JSON.stringify('owner'))
    }, validToken)
  }

  await page.route(API_URL_RE, async (route) => {
    const req = route.request()
    const method = req.method()
    const url = new URL(req.url())
    const path = url.pathname.replace(/^.*\/api/, '')
    const body = (req.postDataJSON() || {}) as Record<string, unknown>

    if (method === 'POST' && path === '/auth/login') {
      if (body.username === 'admin' && body.password === '108155') {
        isAuthed = true
        await route.fulfill({
          json: {
            ok: true,
            authenticated: true,
            token: validToken,
            user: { id: 'usr-admin', username: 'admin', role: 'owner' },
            ...state,
          },
        })
      } else {
        await route.fulfill({
          status: 401,
          json: { ok: false, message: '账号或密码不正确' },
        })
      }
      return
    }

    if (method === 'GET' && path === '/auth/session') {
      if (!isAuthed) {
        await route.fulfill({
          json: { ok: true, authenticated: false, role: 'guest' },
        })
        return
      }
      await route.fulfill({
        json: {
          ok: true,
          authenticated: true,
          role: 'owner',
          user: { id: 'usr-admin', username: 'admin', role: 'owner' },
          inviteToken: state.inviteToken,
          friendTaboos: state.friendTaboos,
        },
      })
      return
    }

    if (method === 'GET' && path === '/space/snapshot') {
      if (!isAuthed) {
        await route.fulfill({
          status: 401,
          json: { ok: false, code: 'UNAUTHORIZED', role: 'guest' },
        })
        return
      }
      await route.fulfill({
        json: {
          ok: true,
          authenticated: true,
          user: { id: 'usr-admin', username: 'admin', role: 'owner' },
          ...state,
        },
      })
      return
    }

    if (method === 'PUT' && path.startsWith('/recipes/')) {
      const r = body as (typeof state.recipes)[number]
      const idx = state.recipes.findIndex(item => item.id === r.id)
      if (idx >= 0) state.recipes[idx] = r
      else state.recipes.unshift(r)
      await route.fulfill({ json: { ok: true } })
      return
    }

    if (method === 'PUT' && (path === '/events' || path === '/events/active')) {
      if (Array.isArray(body.events)) state.events = body.events as typeof state.events
      if (typeof body.activeEventId === 'string') state.activeEventId = body.activeEventId
      await route.fulfill({ json: { ok: true } })
      return
    }

    if (method === 'PATCH' && path === '/space/meta') {
      if (Array.isArray(body.tags)) state.tags = body.tags as string[]
      if (Array.isArray(body.friendTaboos)) state.friendTaboos = body.friendTaboos as string[]
      if (Array.isArray(body.fridgeItems)) state.fridgeItems = body.fridgeItems as Array<Record<string, unknown>>
      if (Array.isArray(body.shoppingItems)) state.shoppingItems = body.shoppingItems as Array<Record<string, unknown>>
      if (Array.isArray(body.pantryStaples)) state.pantryStaples = body.pantryStaples as string[]
      if (Array.isArray(body.quickMiscItems)) state.quickMiscItems = body.quickMiscItems as string[]
      if (body.quickFridgePicks) state.quickFridgePicks = body.quickFridgePicks as Record<string, string[]>
      if (Array.isArray(body.aisleCategories)) state.aisleCategories = body.aisleCategories as string[]
      if (body.ingredientZoneMap) state.ingredientZoneMap = body.ingredientZoneMap as Record<string, string>
      await route.fulfill({ json: { ok: true } })
      return
    }

    if (method === 'GET' && path === '/invite') {
      if (url.searchParams.get('token') !== state.inviteToken) {
        await route.fulfill({ json: { ok: false, message: '该聚餐邀约链接已过期' } })
        return
      }
      await route.fulfill({
        json: {
          ok: true,
          role: 'friend',
          inviteToken: state.inviteToken,
          event: state.events[0],
          events: state.events,
          recipes: state.recipes,
          tags: state.tags,
          friendTaboos: state.friendTaboos,
        },
      })
      return
    }

    if (method === 'POST' && path === '/invite/orders') {
      const evt = state.events[0]
      if (body.op === 'orderOrSecond' && typeof body.recipeId === 'string') {
        const idx = evt.orderedDishes.findIndex(d => d.recipeId === body.recipeId)
        const diner = String(body.orderedBy || '好友')
        if (idx < 0) {
          evt.orderedDishes.push({ recipeId: body.recipeId, portions: 1, orderedBy: diner })
        } else {
          evt.orderedDishes[idx].orderedBy = `${evt.orderedDishes[idx].orderedBy}、${diner}`
        }
      }
      await route.fulfill({ json: { ok: true, event: evt } })
      return
    }

    if (method === 'GET' && path === '/auth/users') {
      await route.fulfill({ json: { ok: true, users: [{ id: 'usr-admin', username: 'admin', role: 'owner' }] } })
      return
    }

    if (method === 'GET' && path === '/auth/tokens') {
      await route.fulfill({ json: { ok: true, apiTokens: [] } })
      return
    }

    await route.fulfill({ json: { ok: true } })
  })
  return state
}

test.describe('李娃私厨 React PWA 全链路与多视口验收', () => {
  test('核心闭环：分碗菜谱查看 -> 行内计时 -> 跟做常亮模式 -> 新建菜谱按需展开火候与分组预设', async ({
    page,
  }) => {
    await attachCloudMock(page)
    await page.goto('/')

    await expect(page.getByText('农家辣椒炒肉')).toBeVisible()
    await expect(page.getByRole('img', { name: '3 碗备菜' })).toBeVisible()
    await expect(page.getByText(/^2 步/)).toBeVisible()

    // 进入详情页验证「用料（3 碗）」、无量调料与行内计时
    await page.getByText('农家辣椒炒肉').click()
    await expect(page.getByText('用料（3 碗）')).toBeVisible()
    await expect(page.getByText('碗 1', { exact: true })).toBeVisible()
    await expect(page.getByText('调料', { exact: true })).toBeVisible()

    await page.locator('.time-chip', { hasText: '2分钟' }).click()
    await expect(page.getByText(/农家辣椒炒肉 第 1 步/)).toBeVisible()

    // 进入跟做模式，核对备菜碗并切换单卡视图
    await page.getByRole('button', { name: '开始跟做' }).click()
    await expect(page.getByRole('heading', { name: /备齐 0\/4，共 3 碗/ })).toBeVisible()
    await page.getByRole('button', { name: '单卡翻页视图' }).click()
    await expect(page.getByText('/ 2')).toBeVisible()

    // 返回并新建菜谱，验证下三角展开预设与火焰/时钟按需展开
    await page.goto('/recipes/new')
    await expect(page.getByText('用料（1 碗）')).toBeVisible()
    await expect(page.getByRole('button', { name: '腌肉', exact: true })).toHaveCount(0)
    await page.locator('.batch-preset-toggle').first().click()
    await page.getByRole('button', { name: '腌肉', exact: true }).click()

    await page.getByPlaceholder('菜谱名称').fill('湘味小炒鸡')
    await page.getByPlaceholder('用料').first().fill('文昌鸡 半只 剁小块')

    await expect(page.getByRole('button', { name: '大火转小火', exact: true })).toHaveCount(0)
    await page.locator('.step-heat-toggle').first().click()
    await page.getByRole('button', { name: '大火', exact: true }).click()
    await page.getByPlaceholder('第 1 步做法').fill('热锅宽油大火煎炒鸡块 3 分钟出香。')

    await page.getByRole('button', { name: '完成' }).click()
    await expect(page.getByRole('heading', { name: '湘味小炒鸡' })).toBeVisible()
  })

  test('聚餐 -> 好友受邀网页点菜 -> 购物清单与冰箱配菜闭环', async ({ page }) => {
    await attachCloudMock(page)
    await page.goto('/events')

    await expect(page.getByRole('heading', { name: '周末小聚' })).toBeVisible()
    await page.getByRole('button', { name: '生成买菜清单' }).click()
    await expect(page).toHaveURL(/\/kitchen/)
    await expect(page.getByText('五花肉')).toBeVisible()
    await expect(page.getByText('螺丝椒')).toBeVisible()

    // 分组标题右侧：铅笔打开买菜分区编辑，垃圾桶一键清空该分区的待买项
    await page.getByRole('button', { name: '编辑买菜分区 蔬果区' }).click()
    const aisleDialog = page.getByRole('dialog', { name: '买菜分区' })
    await expect(aisleDialog).toBeVisible()
    await aisleDialog.locator('button[aria-label="关闭弹窗"]').click()
    await page.getByRole('button', { name: '清空分区 蔬果区 的待买项' }).click()
    await expect(page.getByText('螺丝椒')).toHaveCount(0)
    await expect(page.getByText('五花肉')).toBeVisible()

    // 清单 Tab：验证下拉按钮展开常买项、编辑添加并同步云端、且无「恢复默认」按钮
    await expect(page.getByRole('button', { name: '+ 牛奶' })).toHaveCount(0)
    await page.getByRole('button', { name: '展开常买选项' }).click()
    await expect(page.getByRole('button', { name: '+ 牛奶' })).toBeVisible()
    await page.getByRole('region', { name: '常买的东西' }).getByRole('button', { name: '编辑', exact: true }).click()
    await expect(page.getByRole('button', { name: /恢复默认/ })).toHaveCount(0)
    await page.getByPlaceholder('新增常买的东西').fill('大葱')
    await page.getByRole('region', { name: '常买的东西' }).getByRole('button', { name: '添加', exact: true }).click()
    await expect(page.getByRole('button', { name: '+ 大葱' })).toBeVisible()
    await page.keyboard.press('Escape')

    // 验证「家里的调料」两层货架：本次菜谱用到的调料自动展开在「这次要用」（桌面端货架在右侧工具栏）
    const shelf = page.locator('aside').filter({ hasText: '家里的调料' })
    await expect(shelf.getByRole('button', { name: '家里的调料' })).toHaveAttribute('aria-expanded', 'true')
    await expect(shelf.getByText('这次要用')).toBeVisible()
    await expect(shelf.getByRole('button', { name: '补买 生抽' })).toBeVisible()
    // 「其他」默认折叠（香醋不在本次菜谱里，只应出现在「其他」层），点开后标签只写调料名（无「补买」前缀）
    await expect(shelf.getByRole('button', { name: '补买 香醋' })).toHaveCount(0)
    await shelf.getByRole('button', { name: /其他/ }).click()
    await expect(shelf.getByRole('button', { name: '补买 香醋' })).toBeVisible()
    // 点一下加入待买、再点一下撤回
    await shelf.getByRole('button', { name: '补买 生抽' }).click()
    await expect(shelf.getByRole('button', { name: '撤回 生抽' })).toBeVisible()
    await shelf.getByRole('button', { name: '撤回 生抽' }).click()
    // 编辑改为标题栏铅笔图标进入增删模式
    await shelf.getByRole('button', { name: '增删家里调料' }).click()
    await shelf.getByPlaceholder('调料名，如：花椒').fill('花椒')
    await page.getByRole('button', { name: '添加', exact: true }).last().click()
    await expect(shelf.getByLabel('移除调料 花椒')).toBeVisible()
    await shelf.getByRole('button', { name: '完成增删调料' }).click()

    // 切到冰箱 Tab 验证下拉按钮展开常用项、快捷入库且无「恢复默认」
    await page.getByRole('button', { name: /冰箱/ }).click()
    await expect(page.getByRole('button', { name: '+ 鸡蛋' })).toHaveCount(0)
    await page.getByRole('button', { name: '展开冷藏常用食材' }).click()
    await page.getByRole('button', { name: '+ 鸡蛋' }).click()
    await expect(page.getByText('✓ 鸡蛋')).toBeVisible()
    await page.getByRole('button', { name: '编辑' }).click()
    await expect(page.getByRole('button', { name: /恢复默认/ })).toHaveCount(0)
    await page.keyboard.press('Escape')

    // 模拟换设备：清空本地清单/冰箱缓存并刷新，验证两项均从云端恢复
    await page.evaluate(() => {
      localStorage.removeItem('liwa_shopping_v1')
      localStorage.removeItem('liwa_fridge_v1')
    })
    await page.reload()
    await expect(page.getByText('五花肉')).toBeVisible()
    await page.getByRole('button', { name: /冰箱/ }).click()
    await expect(page.getByText('鸡蛋', { exact: true })).toBeVisible()

    // 模拟好友打开微信群点菜网页链接
    await page.goto('/invite?eventId=evt-weekend&token=inv-e2e-test')
    await page.getByPlaceholder('你的昵称').fill('阿强')
    await page.getByRole('button', { name: '开始点菜' }).click()
    await expect(page.getByRole('heading', { name: '周末小聚' })).toBeVisible()
    await page.getByRole('button', { name: '+1 附议' }).click()
    await expect(page.getByText('已点：主理人、阿强')).toBeVisible()
  })

  for (const vp of [
    { name: '小屏手机', width: 320, height: 568 },
    { name: '主流手机', width: 390, height: 844 },
    { name: '平板横屏', width: 1024, height: 768 },
  ]) {
    test(`响应式无横向溢出检查：${vp.name} (${vp.width}×${vp.height})`, async ({ page }) => {
      await attachCloudMock(page)
      await page.setViewportSize({ width: vp.width, height: vp.height })
      for (const route of ['/', '/events', '/kitchen', '/manage', '/recipes/r-la-jiao-chao-rou']) {
        await page.goto(route)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        )
        expect(overflow, `${vp.name} on ${route} has horizontal overflow`).toBeLessThanOrEqual(2)
      }
    })
  }
})
