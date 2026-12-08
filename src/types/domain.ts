export type UserRole = 'owner' | 'friend' | 'guest'

export interface AccountUser {
  id: string
  username: string
  role: UserRole
  createdAt?: string
  updatedAt?: string
}

export interface ApiTokenRecord {
  id: string
  name: string
  username: string
  tokenPrefix: string
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string | null
  expired?: boolean
}

export type IngredientRole = 'main' | 'sub' | 'seasoning'

export type AisleCategory =
  | '蔬果区'
  | '肉禽蛋'
  | '水产区'
  | '豆制品冷藏'
  | '粮油调味'
  | '酒水零食其他'
  | (string & {})

export interface IngredientDictEntry {
  standardName: string
  aliases: string[]
  category: AisleCategory
  defaultUnit: string
  defaultShelfDays: number
  isDefaultStaple: boolean
}

/**
 * 按“碗”组织的备菜分组：需要提前切配或兑成碗汁的食材
 */
export interface IngredientBowl {
  id: string
  name: string
  items: string[]
}

export interface RecipeIngredient {
  rawName: string
  standardName: string
  category: AisleCategory
  amount: number | null
  unit: string
  amountText?: string
  role: IngredientRole
}

export const STEP_HEAT_OPTIONS = [
  '大火',
  '中火',
  '小火',
  '中小火',
  '大火转小火',
  '大火转中火',
  '中火转小火',
  '关火',
] as const

export type StepHeat = (typeof STEP_HEAT_OPTIONS)[number] | (string & {})

export interface RecipeStep {
  stepNo: number
  text: string
  /** 对应步骤的火候标注（选填） */
  heat?: StepHeat
  imageFileId?: string
  timerSeconds?: number
  inlineIngredients?: string[]
}

export interface Recipe {
  id: string
  title: string
  /** 用户自行上传的菜谱图片；未上传时为空，界面不显示任何图标 */
  coverImage?: string
  isPublicDemo: boolean
  isSignature: boolean
  /** 是否为未完成暂存的草稿菜谱（仅填菜名即可暂存，不进入点菜池/冰箱配菜） */
  isDraft?: boolean
  baseServings?: number
  cookMinutes?: number
  tags: string[]
  /** 需要用碗/盘提前备好的食材组 */
  ingredientBowls: IngredientBowl[]
  /** 不用碗装的瓶瓶罐罐/直放调料（如：蚝油、柱侯酱 1勺、料酒等，开火前摆在灶台顺手处即可） */
  condiments?: string[]
  /** 后台自动派生的归一化索引（供搜索同义词、买菜清单与冰箱配菜使用） */
  ingredients: RecipeIngredient[]
  steps: RecipeStep[]
  /** 菜谱备注（兼容早期缓存字段 pinnedTip） */
  note?: string
  pinnedTip?: string
  updatedAt: string
}

export type MealSlot = '早餐' | '午餐' | '晚餐' | '宵夜' | '家宴聚餐'

export type EventStatus = 'open' | 'locked' | 'done'

export interface OrderedDish {
  recipeId: string
  /** 中式合餐单菜制作份数（默认 1 份，可调为 2 份双倍等） */
  portions?: number
  /** 兼容早期缓存的 servings 字段 */
  servings?: number
  orderedBy: string
  note?: string
}

export interface MealEvent {
  id: string
  eventType: 'daily' | 'gathering'
  title: string
  mealDate: string
  mealSlot: MealSlot
  /** 用餐人数（选填备忘，不强行放大单菜配方） */
  headcount?: number
  orderedDishes: OrderedDish[]
  status: EventStatus
  createdAt?: string
}

export type StorageZone = '冷藏' | '冷冻' | '常温'

export interface FridgeItem {
  id: string
  standardName: string
  category: AisleCategory
  /** 轻量存放温区 */
  zone?: StorageZone
  /** 一键标记「临期优先吃」 */
  urgent?: boolean
  /** 选填轻量备注（如：半颗、已切块、2盒） */
  note?: string
  /** 兼容旧版数量与到期日字段（非必填） */
  quantity?: number
  unit?: string
  expireDate?: string
}

export interface ShoppingItem {
  id: string
  standardName: string
  category: AisleCategory
  totalAmount: number | null
  unit: string
  displayAmount: string
  sources: string[]
  isStaple: boolean
  /** 手动添加或主动从常备料移入待买的条目（重新汇总菜单时保留） */
  isManual?: boolean
  /** 非食材日用杂项（如纸巾/保鲜膜/冰块），一键入库冰箱时自动略过 */
  nonStockable?: boolean
  inFridgeHint?: string
  checked: boolean
}
