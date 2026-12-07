import { deriveIngredientsFromBowls } from '@/core/parser'
import type { FridgeItem, IngredientBowl, Recipe } from '@/types/domain'

export const INITIAL_RECIPE_TAGS: string[] = [
  '🐷 猪肉',
  '🐮 牛肉',
  '🐔 鸡肉',
  '🦆 鸭肉',
  '🐑 羊肉',
  '🐟 鱼',
  '🦐 虾',
  '🦀 蟹',
  '🍥 贝螺',
  '🐸 牛蛙',
  '🥬 素菜',
  '🍟 炸物',
  '🥣 汤羹',
  '🍚 主食',
  '🥫 酱料',
]

export const INGREDIENT_EMOJI_PALETTE: string[] = [
  '🐷', '🐮', '🐔', '🦆', '🐑', '🐟', '🦐', '🦀', '🍥', '🐸',
  '🥬', '🍟', '🥣', '🍚', '🥫', '🥚', '🧈', '🥦', '🍅', '🥔',
  '🥕', '🍆', '🌶️', '🍄', '🌽', '🧅', '🧄', '🍜',
]

function makeDemoRecipe(
  base: Omit<Recipe, 'ingredients'> & { ingredientBowls: IngredientBowl[] },
): Recipe {
  return {
    ...base,
    ingredients: deriveIngredientsFromBowls(base.ingredientBowls),
  }
}

export const DEMO_RECIPES: Recipe[] = [
  makeDemoRecipe({
    id: 'demo-zhuhou-brisket',
    title: '广式柱侯酱焖牛腩萝卜',
    isPublicDemo: true,
    isSignature: true,
    tags: ['🐮 牛肉', '🥣 汤羹'],
    note: '柱侯酱和蚝油下锅小火炒出酱香再冲开水，酱味最浓郁。',
    ingredientBowls: [
      {
        id: 'b-zb-1',
        name: '主料',
        items: ['牛腩 600g切大块', '生姜 5片'],
      },
      {
        id: 'b-zb-2',
        name: '配菜与香料',
        items: ['白萝卜 1根去皮切滚刀块', '蒜子 6瓣', '八角 1颗 + 香叶 2片'],
      },
      {
        id: 'b-zb-3',
        name: '调料',
        items: ['柱侯酱 2大勺', '蚝油 1勺', '生抽 1勺', '老抽 半勺', '料酒 1圈', '冰糖 4颗'],
      },
    ],
    steps: [
      {
        stepNo: 1,
        text: '牛腩与姜片冷水下锅，淋入料酒煮沸 5 分钟撇净浮沫，捞出温水洗净沥干。',
        heat: '大火',
        timerSeconds: 300,
      },
      {
        stepNo: 2,
        text: '热锅下蒜子与香料炒香，倒入牛腩大火煸炒至微焦，加入柱侯酱、蚝油、生抽、老抽炒出酱香。',
        heat: '大火',
        timerSeconds: 180,
      },
      {
        stepNo: 3,
        text: '冲入没过牛腩的开水并丢入冰糖，转砂锅或高压锅慢炖 45 分钟至牛腩软烂。',
        heat: '大火转小火',
        timerSeconds: 2700,
      },
      {
        stepNo: 4,
        text: '加入白萝卜块继续焖煮 15 分钟吸饱汤汁即可出锅。',
        heat: '小火',
        timerSeconds: 900,
      },
    ],
    updatedAt: '2026-11-25',
  }),
  makeDemoRecipe({
    id: 'demo-crucian-tofu-soup',
    title: '奶白鲫鱼豆腐汤',
    isPublicDemo: true,
    isSignature: true,
    tags: ['🐟 鱼', '🧈 豆腐', '🥣 汤羹'],
    note: '鱼一定要擦干水分煎透，且必须冲入滚烫开水才能瞬间撞出浓白奶汤！',
    ingredientBowls: [
      {
        id: 'b-ct-1',
        name: '主料',
        items: ['鲫鱼 1条（去黑膜洗净彻底擦干）', '生姜 5片'],
      },
      {
        id: 'b-ct-2',
        name: '配菜',
        items: ['嫩豆腐 1盒切块', '小葱 2根切葱花'],
      },
      {
        id: 'b-ct-3',
        name: '调料',
        items: ['食盐 适量', '白胡椒粉 少许'],
      },
    ],
    steps: [
      {
        stepNo: 1,
        text: '热锅凉油撒少许盐防粘，下姜片和擦干的鲫鱼，中小火两面各煎 3 分钟至微黄。',
        timerSeconds: 360,
      },
      {
        stepNo: 2,
        text: '一次性冲入足量滚烫开水没过鱼身，大火滚煮 8 分钟至汤色浓白。',
        timerSeconds: 480,
      },
      {
        stepNo: 3,
        text: '下入嫩豆腐块，转中小火继续炖煮 5 分钟。',
        timerSeconds: 300,
      },
      {
        stepNo: 4,
        text: '出锅前调入食盐、白胡椒粉，撒上葱花即可盛出。',
      },
    ],
    updatedAt: '2026-11-25',
  }),
  makeDemoRecipe({
    id: 'demo-tomato-egg',
    title: '浓郁沙汁番茄炒蛋',
    isPublicDemo: true,
    isSignature: true,
    tags: ['🍅 番茄', '🥚 蛋'],
    note: '番茄划十字烫去皮更容易炒出浓郁红沙汁，出锅前撒一把葱花提香。',
    ingredientBowls: [
      {
        id: 'b-te-1',
        name: '蛋液碗',
        items: ['鸡蛋 3个（加一小撮盐打散）'],
      },
      {
        id: 'b-te-2',
        name: '配菜',
        items: ['番茄 2个去皮切滚刀块', '小葱 2根切葱花'],
      },
      {
        id: 'b-te-3',
        name: '调料',
        items: ['白糖 1小勺', '食盐 适量'],
      },
    ],
    steps: [
      {
        stepNo: 1,
        text: '鸡蛋打散，西红柿去皮切块，葱切葱花备好。',
      },
      {
        stepNo: 2,
        text: '热锅宽油烧热，倒入蛋液快速滑炒至凝固蓬松，立刻盛出备用。',
        timerSeconds: 45,
      },
      {
        stepNo: 3,
        text: '锅留底油下西红柿块中火翻炒 3 分钟压出浓稠沙汁，加白糖与食盐调味。',
        timerSeconds: 180,
      },
      {
        stepNo: 4,
        text: '倒回炒好的鸡蛋翻拌吸满汤汁，撒入葱花出锅。',
      },
    ],
    updatedAt: '2026-11-25',
  }),
  makeDemoRecipe({
    id: 'demo-beef-tofu-pot',
    title: '鲜香滑嫩肥牛豆腐煲',
    isPublicDemo: true,
    isSignature: false,
    tags: ['🐮 牛肉', '🧈 豆腐', '🍅 番茄'],
    note: '肥牛提前焯水变色即捞出，最后铺在豆腐上焖 1 分钟最嫩不柴。',
    ingredientBowls: [
      {
        id: 'b-bt-1',
        name: '主料',
        items: ['肥牛卷 250g', '料酒 1勺'],
      },
      {
        id: 'b-bt-2',
        name: '配菜',
        items: ['西红柿 2个切丁', '嫩豆腐 1盒切块', '金针菇 1小把'],
      },
      {
        id: 'b-bt-3',
        name: '碗汁',
        items: ['生抽 2勺', '蚝油 1勺', '白糖 半勺', '清水 半碗'],
      },
    ],
    steps: [
      {
        stepNo: 1,
        text: '水开加料酒，下肥牛卷烫 20 秒刚变色立刻捞出沥干。',
        timerSeconds: 20,
      },
      {
        stepNo: 2,
        text: '砂锅少油炒出西红柿红汁，下豆腐块、金针菇与碗汁中火焖煮 5 分钟。',
        timerSeconds: 300,
      },
      {
        stepNo: 3,
        text: '铺入焯好的肥牛卷浸润汤汁再煮 1 分钟撒葱花关火。',
        timerSeconds: 60,
      },
    ],
    updatedAt: '2026-11-25',
  }),
  makeDemoRecipe({
    id: 'demo-cola-wings',
    title: '聚餐必点可乐鸡翅',
    isPublicDemo: true,
    isSignature: true,
    tags: ['🐔 鸡禽'],
    note: '不用额外放糖！最后大火收汁时汤汁冒密集大泡立刻关火最亮泽。',
    ingredientBowls: [
      {
        id: 'b-cw-1',
        name: '主料',
        items: ['鸡中翅 8个（两面划刀）', '生姜 4片'],
      },
      {
        id: 'b-cw-2',
        name: '调料',
        items: ['料酒 1勺', '生抽 2勺', '老抽 半勺', '可乐 330ml（整罐）'],
      },
    ],
    steps: [
      {
        stepNo: 1,
        text: '鸡翅与姜片冷水下锅，淋入料酒，水开焯煮 3 分钟撇去浮沫捞出沥干。',
        timerSeconds: 180,
      },
      {
        stepNo: 2,
        text: '少油中小火将鸡翅两面煎至金黄微焦，逼出油脂。',
        timerSeconds: 240,
      },
      {
        stepNo: 3,
        text: '淋入生抽、老抽翻炒上色，倒入可乐没过鸡翅，盖盖中小火焖煮 12 分钟。',
        timerSeconds: 720,
      },
      {
        stepNo: 4,
        text: '开盖转大火收浓汤汁，均匀裹在鸡翅表面即可装盘。',
        timerSeconds: 120,
      },
    ],
    updatedAt: '2026-11-25',
  }),
  makeDemoRecipe({
    id: 'demo-garlic-broccoli',
    title: '翡翠蒜蓉蚝油西兰花',
    isPublicDemo: true,
    isSignature: false,
    tags: ['🥦 蔬菜'],
    ingredientBowls: [
      {
        id: 'b-gb-1',
        name: '主配料',
        items: ['西兰花 1朵剪小块', '大蒜 5瓣切末'],
      },
      {
        id: 'b-gb-2',
        name: '调料',
        items: ['蚝油 1勺', '生抽 1勺', '食盐 一撮'],
      },
    ],
    steps: [
      {
        stepNo: 1,
        text: '西兰花洗净；水开加几滴油和一撮盐，焯水 1 分钟捞出保持翠绿。',
        timerSeconds: 60,
      },
      {
        stepNo: 2,
        text: '小火炒香蒜末，加入蚝油与生抽炒香，下西兰花大火翻匀 30 秒出锅。',
        timerSeconds: 30,
      },
    ],
    updatedAt: '2026-11-25',
  }),
  makeDemoRecipe({
    id: 'demo-sour-potato',
    title: '脆爽炝锅酸辣土豆丝',
    isPublicDemo: true,
    isSignature: false,
    tags: ['🥔 土豆', '🌶️ 辣椒'],
    ingredientBowls: [
      {
        id: 'b-sp-1',
        name: '主配料',
        items: ['土豆 2个切细丝洗净淀粉', '青椒 1个切丝', '大蒜 3瓣拍散'],
      },
      {
        id: 'b-sp-2',
        name: '调料',
        items: ['香醋 2勺', '食盐 适量'],
      },
    ],
    steps: [
      {
        stepNo: 1,
        text: '土豆丝淘洗两遍沥干水分，与青椒丝、蒜末备好。',
      },
      {
        stepNo: 2,
        text: '热锅大火爆香蒜末，先沿锅边淋入香醋激出酸香，下土豆丝与青椒丝猛火快炒 2 分钟加盐出锅。',
        timerSeconds: 120,
      },
    ],
    updatedAt: '2026-11-25',
  }),
  makeDemoRecipe({
    id: 'demo-ricecooker-charsiu',
    title: '电饭煲懒人蜜汁叉烧',
    isPublicDemo: true,
    isSignature: true,
    tags: ['🐷 猪肉'],
    ingredientBowls: [
      {
        id: 'b-rc-1',
        name: '腌肉材料',
        items: ['梅花肉 500g切厚大片', '生姜 4片', '叉烧酱 3大勺', '生抽 1勺', '料酒 1勺'],
      },
    ],
    steps: [
      {
        stepNo: 1,
        text: '梅花肉加叉烧酱、生抽与料酒抓匀，冷藏腌制 30 分钟以上。',
        timerSeconds: 1800,
      },
      {
        stepNo: 2,
        text: '电饭煲底部铺姜片防粘，连肉带腌料倒入，按下标准煮饭键焖煮 35 分钟切片装盘。',
        timerSeconds: 2100,
      },
    ],
    updatedAt: '2026-11-25',
  }),
  makeDemoRecipe({
    id: 'demo-seaweed-soup',
    title: '五分钟鲜掉眉紫菜蛋花汤',
    isPublicDemo: true,
    isSignature: false,
    tags: ['🥚 蛋', '🥣 汤羹'],
    ingredientBowls: [
      {
        id: 'b-ss-1',
        name: '汤碗底料',
        items: ['头水紫菜 10g撕碎', '小葱 1根切花', '食盐 适量', '香油 半勺'],
      },
      {
        id: 'b-ss-2',
        name: '蛋液',
        items: ['鸡蛋 2个打散'],
      },
    ],
    steps: [
      {
        stepNo: 1,
        text: '水沸关小火淋入蛋液形成蛋花，连汤冲入放好紫菜调料的汤碗即成。',
        timerSeconds: 60,
      },
    ],
    updatedAt: '2026-11-25',
  }),
]

export const DEMO_FRIDGE_ITEMS: FridgeItem[] = [
  { id: 'f-1', standardName: '番茄', category: '蔬果区', zone: '冷藏', urgent: true, quantity: 3, unit: '个', expireDate: '2026-11-26' },
  { id: 'f-2', standardName: '鸡蛋', category: '肉禽蛋', zone: '冷藏', urgent: false, quantity: 6, unit: '个', expireDate: '2026-12-08' },
  { id: 'f-3', standardName: '土豆', category: '蔬果区', zone: '常温', urgent: false, quantity: 2, unit: '个', expireDate: '2026-12-05' },
]
