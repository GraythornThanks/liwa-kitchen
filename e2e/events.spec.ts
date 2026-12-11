import { expect, test, type Page } from '@playwright/test'

const API_URL_RE = /\/api\/(auth|space|recipes|events|invite)/

function createMockCloudState() {
  return {
    role: 'owner',
    inviteToken: 'inv-e2e-test',
    ownerClaimCode: 'own-950a89',
    friendTaboos: ['小明：海鲜过敏'],
    tags: ['🐷 猪肉', '🐟 水产'],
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
          { id: 'b3', name: '调料', items: ['大蒜 拍碎', '豆豉', '生抽', '蚝油'] },
        ],
        ingredients: [
          { rawName: '五花肉 切薄片', standardName: '五花肉', category: '肉禽蛋', amount: null, unit: '', amountText: '适量', role: 'main' },
          { rawName: '螺丝椒 拍松滚刀切', standardName: '螺丝椒', category: '蔬果区', amount: null, unit: '', amountText: '适量', role: 'main' },
        ],
        steps: [
          { stepNo: 1, heat: '中火', text: '起锅下五花肉煸炒 2 分钟出油脂至边缘微焦。' },
        ],
        updatedAt: '2026-12-07',
      },
      {
        id: 'r-qing-zheng-lu-yu',
        title: '清蒸鲈鱼',
        isPublicDemo: false,
        isSignature: false,
        tags: ['🐟 水产'],
        ingredientBowls: [
          { id: 'b1', name: '碗 1', items: ['鲈鱼 一条'] },
        ],
        ingredients: [
          { rawName: '鲈鱼 一条', standardName: '鲈鱼', category: '水产区', amount: null, unit: '', amountText: '1 条', role: 'main' },
        ],
        steps: [
          { stepNo: 1, heat: '大火', text: '水开后上锅蒸 8 分钟。' },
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
          { recipeId: 'r-qing-zheng-lu-yu', portions: 1, orderedBy: '主理人' },
        ],
      },
      {
        id: 'evt-archived',
        eventType: 'gathering',
        title: '老友重逢',
        mealDate: '2026-11-28',
        mealSlot: '晚餐',
        headcount: 6,
        status: 'done',
        orderedDishes: [
          { recipeId: 'r-la-jiao-chao-rou', portions: 2, orderedBy: '主理人' },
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

type CloudState = ReturnType<typeof createMockCloudState>

async function attachCloudMock(page: Page) {
  const state = createMockCloudState()
  const calls = { pullAll: 0, pushEvents: 0 }
  const validToken = 'lks_e2e_mock_session_token'

  await page.addInitScript((tok) => {
    localStorage.setItem('liwa_auth_token_v1', JSON.stringify(tok))
    localStorage.setItem(
      'liwa_auth_user_v1',
      JSON.stringify({ id: 'usr-admin', username: 'admin', role: 'owner' }),
    )
    localStorage.setItem('liwa_user_role_v1', JSON.stringify('owner'))
  }, validToken)

  await page.route(API_URL_RE, async (route) => {
    const req = route.request()
    const method = req.method()
    const url = new URL(req.url())
    const path = url.pathname.replace(/^.*\/api/, '')
    const body = (req.postDataJSON() || {}) as Record<string, unknown>

    if (method === 'GET' && path === '/auth/session') {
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
      calls.pullAll += 1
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
    if (method === 'PUT' && (path === '/events' || path === '/events/active')) {
      calls.pushEvents += 1
      if (Array.isArray(body.events)) state.events = body.events as CloudState['events']
      if (typeof body.activeEventId === 'string') state.activeEventId = body.activeEventId
      await route.fulfill({ json: { ok: true } })
      return
    }
    if (method === 'PATCH' && path === '/space/meta') {
      await route.fulfill({ json: { ok: true } })
      return
    }
    await route.fulfill({ json: { ok: true } })
  })
  return { state, calls }
}

async function gotoEvents(page: Page) {
  await page.goto('/events')
  await expect(page.getByRole('heading', { name: '聚餐', level: 1 })).toBeVisible()
}

// 页面里还有隐藏 dialog 中的 span[aria-live]，toast 容器是唯一 div
function toastHost(page: Page) {
  return page.locator('div[aria-live="polite"]')
}

test.describe('/events 聚餐页功能验收', () => {
  test('页面加载：活动聚餐信息、菜单列表与忌口提示', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    // 头部与状态徽章
    await expect(page.getByRole('heading', { name: '周末小聚', level: 2 })).toBeVisible()
    await expect(page.getByText('点菜中', { exact: true })).toBeVisible()

    // 元信息：日期 / 人数 / 已点
    const meta = page.getByRole('heading', { name: '周末小聚', level: 2 }).locator('xpath=ancestor::header')
    await expect(meta.getByText(/12月12日/)).toBeVisible()
    await expect(meta.getByText('晚餐')).toBeVisible()
    await expect(meta.getByText('4 人')).toBeVisible()
    await expect(meta.getByText('2 道')).toBeVisible()

    // 菜单列表：菜名 + 点菜人
    await expect(page.getByRole('button', { name: '农家辣椒炒肉', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '清蒸鲈鱼', exact: true })).toBeVisible()
    await expect(page.getByText('主理人 点的')).toHaveCount(2)

    // 忌口提示：清蒸鲈鱼命中「小明：海鲜过敏」（水产区）
    const tabooAlert = page.getByRole('alert')
    await expect(tabooAlert.getByText('1 道菜碰到了朋友的忌口')).toBeVisible()
    await expect(tabooAlert.getByText('清蒸鲈鱼')).toBeVisible()
    await expect(tabooAlert.getByText(/海鲜过敏/)).toBeVisible()
    // 农家辣椒炒肉不应被误报
    await expect(tabooAlert.getByText('农家辣椒炒肉')).toHaveCount(0)
    // 菜名行内忌口标签只标在鲈鱼上
    await expect(page.getByText('忌口', { exact: true })).toHaveCount(1)
  })

  test('份数调整：加减与下限禁用', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    const line = page.locator('li', { hasText: '农家辣椒炒肉' })
    await expect(line.getByText('×1')).toBeVisible()
    // 1 份时「减少」禁用
    await expect(line.getByRole('button', { name: '减少份数' })).toBeDisabled()

    await line.getByRole('button', { name: '增加份数' }).click()
    await expect(line.getByText('×2')).toBeVisible()
    await line.getByRole('button', { name: '增加份数' }).click()
    await expect(line.getByText('×3')).toBeVisible()

    await line.getByRole('button', { name: '减少份数' }).click()
    await line.getByRole('button', { name: '减少份数' }).click()
    await expect(line.getByText('×1')).toBeVisible()
    await expect(line.getByRole('button', { name: '减少份数' })).toBeDisabled()
  })

  test('备注编辑：加备注弹窗保存后展示点菜人与备注', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    const line = page.locator('li', { hasText: '农家辣椒炒肉' })
    await line.getByRole('button', { name: '加备注' }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: '点菜备注' })).toBeVisible()
    await dialog.getByRole('textbox', { name: '点菜人' }).fill('阿芳')
    await dialog.getByRole('textbox', { name: '备注' }).fill('少辣')
    await dialog.getByRole('button', { name: '保存备注' }).click()

    await expect(dialog).not.toBeVisible()
    await expect(line.getByText('阿芳 点的')).toBeVisible()
    await expect(line.getByText('“少辣”')).toBeVisible()
    await expect(line.getByRole('button', { name: '改备注' })).toBeVisible()
  })

  test('移出菜单：删除指定菜并更新计数', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    await page.getByRole('button', { name: '移出菜单：清蒸鲈鱼' }).click()
    await expect(page.getByRole('button', { name: '清蒸鲈鱼', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '农家辣椒炒肉', exact: true })).toBeVisible()

    const meta = page.getByRole('heading', { name: '周末小聚', level: 2 }).locator('xpath=ancestor::header')
    await expect(meta.getByText('1 道')).toBeVisible()
    // 忌口提示随之消失
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('复制点菜链接：写入剪贴板并提示成功', async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await attachCloudMock(page)
    await gotoEvents(page)

    await page.getByRole('button', { name: '复制点菜链接' }).click()
    await expect(toastHost(page)).toContainText('点菜链接已复制')

    const clip = await page.evaluate(() => navigator.clipboard.readText())
    expect(clip).toBe('http://127.0.0.1:4174/invite?eventId=evt-weekend&token=inv-e2e-test')
  })

  test('复制邀请文案：包含标题、已点菜与链接', async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await attachCloudMock(page)
    await gotoEvents(page)

    await page.getByRole('button', { name: '复制邀请文案' }).click()
    await expect(toastHost(page)).toContainText('邀请文案和链接已复制')

    const clip = await page.evaluate(() => navigator.clipboard.readText())
    expect(clip).toContain('邀你点菜｜周末小聚（2026-12-12）')
    expect(clip).toContain('1. 农家辣椒炒肉 - 主理人')
    expect(clip).toContain('2. 清蒸鲈鱼 - 主理人')
    expect(clip).toContain('http://127.0.0.1:4174/invite?eventId=evt-weekend&token=inv-e2e-test')
  })

  test('去选菜：跳转到 /events/match', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    await page.getByRole('button', { name: '去选菜' }).click()
    await expect(page).toHaveURL(/\/events\/match/)
  })

  test('生成买菜清单：按本场聚餐聚合并跳转厨房页', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    await page.getByRole('button', { name: '生成买菜清单' }).click()
    await expect(page).toHaveURL(/\/kitchen/)
    await expect(page.getByText('五花肉').first()).toBeVisible()
    await expect(page.getByText('螺丝椒').first()).toBeVisible()
  })

  test('生成买菜清单：空菜单时提示且不跳转', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    // 先清空菜单
    await page.getByRole('button', { name: '移出菜单：清蒸鲈鱼' }).click()
    await page.getByRole('button', { name: '移出菜单：农家辣椒炒肉' }).click()
    await expect(page.getByText('菜单还是空的')).toBeVisible()

    await page.getByRole('button', { name: '生成买菜清单' }).click()
    await expect(toastHost(page)).toContainText('先给聚餐点几道菜')
    await expect(page).not.toHaveURL(/\/kitchen/)
  })

  test('新建聚餐：空标题校验、人数边界与创建成功', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    // 空标题校验
    await page.getByRole('button', { name: '新聚餐', exact: true }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: '新聚餐' })).toBeVisible()
    await dialog.getByRole('button', { name: '新建聚餐' }).click()
    await expect(toastHost(page)).toContainText('给聚餐起个名字')
    await expect(dialog).toBeVisible()

    // 人数默认 4，可加到 5、减到下限 1
    const guestsBox = dialog.locator('span[aria-live="polite"].w-8')
    await expect(guestsBox).toHaveText('4')
    await dialog.getByRole('button', { name: '多一个人' }).click()
    await expect(guestsBox).toHaveText('5')
    for (let i = 0; i < 6; i += 1) await dialog.getByRole('button', { name: '少一个人' }).click()
    await expect(guestsBox).toHaveText('1')

    // 填写标题并创建
    await dialog.getByRole('textbox', { name: '聚餐名称' }).fill('老友火锅夜')
    await dialog.getByRole('button', { name: '新建聚餐' }).click()
    await expect(dialog).not.toBeVisible()
    await expect(toastHost(page)).toContainText('聚餐已新建')

    // 新聚餐成为当前活动聚餐，显示切换 chips
    await expect(page.getByRole('heading', { name: '老友火锅夜', level: 2 })).toBeVisible()
    await expect(page.getByText('菜单还是空的')).toBeVisible()
    const chipGroup = page.getByRole('group', { name: '切换聚餐' })
    await expect(chipGroup.getByRole('button', { name: /老友火锅夜/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(chipGroup.getByRole('button', { name: /周末小聚/ })).toHaveAttribute('aria-pressed', 'false')
    await expect(chipGroup.getByRole('button', { name: /老友重逢/ })).toHaveCount(0) // 已归档不进 chips
  })

  test('切换聚餐：chips 点击后主卡片随之切换', async ({ page }) => {
    const { state } = await attachCloudMock(page)
    // 预置第二个进行中的聚餐
    state.events.unshift({
      id: 'evt-hotpot',
      eventType: 'gathering',
      title: '老友火锅夜',
      mealDate: '2026-12-13',
      mealSlot: '午餐',
      headcount: 2,
      status: 'open',
      orderedDishes: [],
    })

    await gotoEvents(page)
    // activeEventId 仍指向周末小聚，但 chips 已列出两场进行中聚餐
    await expect(page.getByRole('heading', { name: '周末小聚', level: 2 })).toBeVisible()

    const chipGroup = page.getByRole('group', { name: '切换聚餐' })
    await expect(chipGroup.getByRole('button', { name: /周末小聚/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(chipGroup.getByRole('button', { name: /老友火锅夜/ })).toHaveAttribute('aria-pressed', 'false')

    // 点击另一个聚餐的 chip，主卡片随之切换
    await chipGroup.getByRole('button', { name: /老友火锅夜/ }).click()
    await expect(page.getByRole('heading', { name: '老友火锅夜', level: 2 })).toBeVisible()
    await expect(page.getByText('菜单还是空的')).toBeVisible()
    await expect(chipGroup.getByRole('button', { name: /老友火锅夜/ })).toHaveAttribute('aria-pressed', 'true')

    // 再切回有菜的周末小聚
    await chipGroup.getByRole('button', { name: /周末小聚/ }).click()
    await expect(page.getByRole('button', { name: '清蒸鲈鱼', exact: true })).toBeVisible()
  })

  test('截单与重新开放：锁定态禁用编辑，可恢复', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    await page.getByRole('button', { name: '截单' }).click()
    await expect(page.getByText('已截单', { exact: true })).toBeVisible()

    const line = page.locator('li', { hasText: '农家辣椒炒肉' })
    await expect(line.getByRole('button', { name: '增加份数' })).toBeDisabled()
    await expect(line.getByRole('button', { name: '加备注' })).toHaveCount(0)
    await expect(line.getByRole('button', { name: /移出菜单/ })).toHaveCount(0)

    await expect(page.getByRole('button', { name: '去选菜' })).toBeDisabled()
    await expect(page.getByRole('button', { name: '重新开放点菜' })).toBeVisible()

    await page.getByRole('button', { name: '重新开放点菜' }).click()
    await expect(page.getByText('点菜中', { exact: true })).toBeVisible()
    await expect(line.getByRole('button', { name: '增加份数' })).toBeEnabled()
    await expect(page.getByRole('button', { name: '去选菜' })).toBeEnabled()
  })

  test('归档：进入「办过的聚餐」列表且不可编辑', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    await page.getByRole('button', { name: '归档' }).click()
    await expect(page.getByText('已归档', { exact: true })).toBeVisible()

    // 操作按钮收敛：只剩删除
    await expect(page.getByRole('button', { name: '截单' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '归档' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '删除聚餐' })).toBeVisible()

    // 归档列表出现当前聚餐
    const archive = page.getByRole('region', { name: '办过的聚餐' })
    await expect(archive.getByText('周末小聚')).toBeVisible()
    await expect(archive.getByText(/12月12日/)).toBeVisible()
    await expect(archive.getByRole('button', { name: '再办一次' })).toHaveCount(2)

    // 已归档菜谱行不可编辑
    const line = page.locator('li', { hasText: '农家辣椒炒肉' })
    await expect(line.getByRole('button', { name: '加备注' })).toHaveCount(0)
  })

  test('再办一次：复刻归档聚餐为新的进行中聚餐', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    const archive = page.getByRole('region', { name: '办过的聚餐' })
    await archive.getByRole('button', { name: '再办一次' }).click()

    await expect(toastHost(page)).toContainText('已按这桌菜新建聚餐')
    await expect(page.getByRole('heading', { name: '老友重逢（复刻）', level: 2 })).toBeVisible()
    await expect(page.getByText('点菜中', { exact: true })).toBeVisible()

    const line = page.locator('li', { hasText: '农家辣椒炒肉' })
    await expect(line.getByText('×2')).toBeVisible()
    await expect(page.getByText('1 道', { exact: true })).toBeVisible()
  })

  test('删除聚餐：确认弹窗可取消，确认后回落到其余聚餐', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    // 打开确认弹窗后取消
    await page.getByRole('button', { name: '删除聚餐' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: '删除这场聚餐？' })).toBeVisible()
    await dialog.getByRole('button', { name: '取消' }).click()
    await expect(dialog).not.toBeVisible()
    await expect(page.getByRole('heading', { name: '周末小聚', level: 2 })).toBeVisible()

    // 确认删除当前聚餐，回落到下一个聚餐（已归档的「老友重逢」）
    await page.getByRole('button', { name: '删除聚餐' }).click()
    await dialog.getByRole('button', { name: '删除聚餐' }).click()
    await expect(toastHost(page)).toContainText('聚餐已删除')
    await expect(page.getByRole('heading', { name: '老友重逢', level: 2 })).toBeVisible()
  })

  test('删除全部聚餐后显示空状态引导', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    // 删除当前活动聚餐（周末小聚）
    await page.getByRole('button', { name: '删除聚餐' }).click()
    await page.getByRole('dialog').getByRole('button', { name: '删除聚餐' }).click()
    await expect(page.getByRole('heading', { name: '老友重逢', level: 2 })).toBeVisible()

    // 删除最后一个聚餐 → 空状态
    await page.getByRole('button', { name: '删除聚餐' }).click()
    await page.getByRole('dialog').getByRole('button', { name: '删除聚餐' }).click()
    await expect(page.getByText('还没有聚餐')).toBeVisible()
    await expect(page.getByText('建一场周末小聚，把链接发到群里，大家一起点菜。')).toBeVisible()
    await expect(page.getByRole('button', { name: '新聚餐', exact: true })).toBeVisible()
  })

  test('刷新按钮：重新拉取云端并提示', async ({ page }) => {
    const { calls } = await attachCloudMock(page)
    await gotoEvents(page)
    const before = calls.pullAll

    await page.getByRole('button', { name: '刷新聚餐' }).click()
    await expect(toastHost(page)).toContainText('已拉取朋友们的最新点菜')
    expect(calls.pullAll).toBeGreaterThan(before)
  })

  test('新建聚餐日期选择：禁用过去日期且选完日期不误关外层弹窗', async ({ page }) => {
    await attachCloudMock(page)
    await gotoEvents(page)

    await page.getByRole('button', { name: '新聚餐', exact: true }).first().click()
    const createDialog = page.getByRole('dialog', { name: '新聚餐' })
    await expect(createDialog).toBeVisible()

    // 打开嵌套日历弹窗
    await createDialog.locator('.date-trigger').click()
    const dateDialog = page.getByRole('dialog', { name: '哪天吃' })
    await expect(dateDialog).toBeVisible()

    // 当前月「上个月」按钮应禁用；若今天不是 1 号，1 号应禁用
    await expect(dateDialog.getByRole('button', { name: '上个月' })).toBeDisabled()
    const todayDay = new Date().getDate()
    if (todayDay > 1) {
      await expect(dateDialog.getByRole('button', { name: '1', exact: true })).toBeDisabled()
    }

    // 点选「本周末」后日历关闭，外层「新聚餐」弹窗保持打开
    await dateDialog.getByRole('button', { name: '本周末' }).click()
    await expect(dateDialog).not.toBeVisible()
    await expect(createDialog).toBeVisible()
  })
})
