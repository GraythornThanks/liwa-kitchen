import type { AisleCategory, IngredientDictEntry, StorageZone } from '@/types/domain'

export const INGREDIENT_DICT: IngredientDictEntry[] = [
  // ==================== 蔬果区（蔬菜 / 菌菇 / 水果） ====================
  { standardName: '番茄', aliases: ['西红柿', '洋柿子', '小番茄', '圣女果'], category: '蔬果区', defaultUnit: '个', defaultShelfDays: 5, isDefaultStaple: false },
  { standardName: '马铃薯', aliases: ['土豆', '洋芋', '黄心土豆'], category: '蔬果区', defaultUnit: '个', defaultShelfDays: 14, isDefaultStaple: false },
  { standardName: '白萝卜', aliases: ['萝卜', '清甜白萝卜', '胡萝卜'], category: '蔬果区', defaultUnit: '根', defaultShelfDays: 10, isDefaultStaple: false },
  { standardName: '西兰花', aliases: ['青花菜', '绿花菜', '花菜'], category: '蔬果区', defaultUnit: '朵', defaultShelfDays: 4, isDefaultStaple: false },
  {
    standardName: '青椒',
    aliases: [
      '尖椒', '菜椒', '柿子椒', '辣椒', '小米辣', '小米椒', '线椒', '薄皮椒', '薄皮辣椒', '薄皮青椒',
      '螺丝椒', '青辣椒', '红辣椒', '青红椒', '青红辣椒', '彩椒', '红黄橙彩椒', '红椒', '绿椒',
      '鸡肠椒', '泡椒', '红泡椒', '野山椒',
    ],
    category: '蔬果区',
    defaultUnit: '个',
    defaultShelfDays: 5,
    isDefaultStaple: false,
  },
  { standardName: '洋葱', aliases: ['圆葱', '紫皮洋葱'], category: '蔬果区', defaultUnit: '个', defaultShelfDays: 14, isDefaultStaple: false },
  {
    standardName: '青菜',
    aliases: [
      '白菜', '大白菜', '娃娃菜', '包菜', '生菜', '菜心', '空心菜', '油麦菜', '红菜苔', '时蔬',
      '芥兰', '豆芽', '绿豆芽', '黄豆芽', '韭黄', '韭菜', '韭菜花', '芹菜', '香芹', '香菜',
      '蒜苗', '青蒜', '蒜薹', '紫苏', '紫苏叶', '九层塔', '罗勒', '罗勒叶', '香椿',
    ],
    category: '蔬果区',
    defaultUnit: '把',
    defaultShelfDays: 4,
    isDefaultStaple: false,
  },
  {
    standardName: '瓜茄根茎',
    aliases: [
      '茄子', '秋葵', '芦笋', '青芦笋', '苦瓜', '冬瓜', '丝瓜', '白玉丝瓜', '肉丝瓜', '西葫芦', '黄瓜',
      '莴笋', '莲藕', '藕', '粉藕', '山药', '百合', '笋', '竹笋', '冬笋', '玉米', '玉米粒', '青豆', '荷兰豆',
    ],
    category: '蔬果区',
    defaultUnit: '个',
    defaultShelfDays: 5,
    isDefaultStaple: false,
  },
  {
    standardName: '菌菇',
    aliases: ['香菇', '杏鲍菇', '金针菇', '虫草花', '羊肚菌', '平菇', '口蘑'],
    category: '蔬果区',
    defaultUnit: '把',
    defaultShelfDays: 4,
    isDefaultStaple: false,
  },
  {
    standardName: '水果',
    aliases: ['菠萝', '柠檬', '苹果', '百香果'],
    category: '蔬果区',
    defaultUnit: '个',
    defaultShelfDays: 7,
    isDefaultStaple: false,
  },

  // ==================== 肉禽蛋 ====================
  { standardName: '鸡蛋', aliases: ['土鸡蛋', '鲜鸡蛋', '咸蛋黄', '皮蛋'], category: '肉禽蛋', defaultUnit: '个', defaultShelfDays: 21, isDefaultStaple: false },
  {
    standardName: '鸡肉',
    aliases: ['鸡', '文昌鸡', '乌鸡', '鸡腿', '去骨鸡腿', '鸡中翅', '鸡翅', '鸡翅中', '凤爪', '鸡爪', '鸽子'],
    category: '肉禽蛋',
    defaultUnit: 'g',
    defaultShelfDays: 2,
    isDefaultStaple: false,
  },
  { standardName: '鸭肉', aliases: ['鸭', '麻鸭', '新鲜鸭肉'], category: '肉禽蛋', defaultUnit: 'g', defaultShelfDays: 2, isDefaultStaple: false },
  {
    standardName: '猪肉',
    aliases: [
      '猪梅花肉', '梅花肉', '梅头肉', '猪瘦肉', '瘦肉', '猪里脊', '里脊', '五花肉', '猪五花', '带皮五花肉', '肥肉',
      '猪肉末', '肉末', '肉沫', '肉丝', '猪肋排', '排骨', '大骨', '猪蹄', '猪手', '猪肚',
      '腊肠', '广式腊肠', '腊肉', '广式腊肉',
    ],
    category: '肉禽蛋',
    defaultUnit: 'g',
    defaultShelfDays: 2,
    isDefaultStaple: false,
  },
  {
    standardName: '牛肉',
    aliases: ['牛腩', '牛肋条', '坑腩', '牛腩肉', '牛腱子', '牛腱', '肥牛卷', '肥牛', '牛肉卷', '牛肉末', '牛柳'],
    category: '肉禽蛋',
    defaultUnit: 'g',
    defaultShelfDays: 3,
    isDefaultStaple: false,
  },
  {
    standardName: '羊肉',
    aliases: ['羊排', '羊肋排', '羊腿肉', '羊里脊'],
    category: '肉禽蛋',
    defaultUnit: 'g',
    defaultShelfDays: 3,
    isDefaultStaple: false,
  },

  // ==================== 水产区 ====================
  {
    standardName: '鱼',
    aliases: ['鲜鱼', '鲫鱼', '鲜鲫鱼', '鲈鱼', '带鱼', '脆皖鱼', '脆皖', '脆鲩鱼肉', '脆鲩鱼', '脆鲩', '大鱼头', '鱼头', '鳙鱼头', '胖头鱼', '花鲢', '鲮鱼'],
    category: '水产区',
    defaultUnit: '条',
    defaultShelfDays: 1,
    isDefaultStaple: false,
  },
  {
    standardName: '虾',
    aliases: ['虾仁', '黑虎虾仁', '基围虾仁', '鲜虾', '鲜大虾', '大虾', '基围虾', '青虾仁', '黑虎虾', '明虾', '虾米'],
    category: '水产区',
    defaultUnit: 'g',
    defaultShelfDays: 2,
    isDefaultStaple: false,
  },
  {
    standardName: '海鲜贝蛙',
    aliases: ['螃蟹', '膏蟹', '松叶蟹', '蟹肉', '鱿鱼', '花甲', '钉螺', '牛蛙'],
    category: '水产区',
    defaultUnit: 'g',
    defaultShelfDays: 1,
    isDefaultStaple: false,
  },

  // ==================== 豆制品冷藏 ====================
  {
    standardName: '豆腐',
    aliases: ['嫩豆腐', '内酯豆腐', '水豆腐', '老豆腐', '南豆腐', '油豆腐', '千张', '豆皮', '腐竹', '香干', '牛皮香干'],
    category: '豆制品冷藏',
    defaultUnit: '盒',
    defaultShelfDays: 3,
    isDefaultStaple: false,
  },
  {
    standardName: '腌菜泡菜',
    aliases: ['辣白菜', '酸菜', '泡椒酸菜', '酸豆角'],
    category: '豆制品冷藏',
    defaultUnit: 'g',
    defaultShelfDays: 14,
    isDefaultStaple: false,
  },

  // ==================== 酒水零食其他 ====================
  {
    standardName: '酒水坚果',
    aliases: ['可乐', '百事可乐', '可口可乐', '啤酒', '红酒', '腰果', '花生', '花生米', '肉松', '薯条', '黄油'],
    category: '酒水零食其他',
    defaultUnit: '份',
    defaultShelfDays: 90,
    isDefaultStaple: false,
  },

  // ==================== 粮油调味（主食干货 · 参与主料配菜） ====================
  {
    standardName: '主食干货',
    aliases: [
      '米饭', '隔夜米饭', '大米', '泰国香米', '五常大米', '野米',
      '米粉', '新竹米粉', '河粉', '乌冬面', '方便面', '粉丝',
      '紫菜', '干紫菜', '头水紫菜', '梅干菜', '梅菜', '干香菇', '木耳', '黑木耳', '绿豆',
      '枸杞', '红枣', '黄芪', '当归', '党参', '话梅',
    ],
    category: '粮油调味',
    defaultUnit: 'g',
    defaultShelfDays: 180,
    isDefaultStaple: false,
  },

  // ==================== 粮油调味（葱姜蒜香料酱料粉料 · 调味角色不阻碍主料配菜） ====================
  { standardName: '小葱', aliases: ['葱', '香葱', '葱花', '大葱', '红葱头', '毛葱'], category: '蔬果区', defaultUnit: '根', defaultShelfDays: 5, isDefaultStaple: true },
  { standardName: '生姜', aliases: ['姜', '姜片', '姜丝', '姜末', '沙姜', '泡姜', '良姜'], category: '蔬果区', defaultUnit: '片', defaultShelfDays: 14, isDefaultStaple: true },
  { standardName: '大蒜', aliases: ['蒜', '蒜末', '蒜蓉', '蒜瓣', '蒜子', '拍蒜'], category: '蔬果区', defaultUnit: '瓣', defaultShelfDays: 21, isDefaultStaple: true },
  { standardName: '食用油', aliases: ['油', '植物油', '菜籽油', '花生油', '猪油', '熟油', '辣椒油', '花椒油', '藤椒油'], category: '粮油调味', defaultUnit: '勺', defaultShelfDays: 365, isDefaultStaple: true },
  { standardName: '食盐', aliases: ['盐', '细盐', '椒盐', '椒盐粉'], category: '粮油调味', defaultUnit: 'g', defaultShelfDays: 365, isDefaultStaple: true },
  { standardName: '白砂糖', aliases: ['白糖', '糖', '冰糖'], category: '粮油调味', defaultUnit: 'g', defaultShelfDays: 365, isDefaultStaple: true },
  { standardName: '鸡粉', aliases: ['鸡精', '味精', '味粉', '松鲜鲜', '鸡汁', '牛肉粉'], category: '粮油调味', defaultUnit: '勺', defaultShelfDays: 365, isDefaultStaple: true },
  { standardName: '生抽', aliases: ['酱油', '味极鲜', '蒸鱼豉油', '鱼露', '辣鲜露'], category: '粮油调味', defaultUnit: '勺', defaultShelfDays: 365, isDefaultStaple: true },
  { standardName: '老抽', aliases: ['红烧酱油'], category: '粮油调味', defaultUnit: '勺', defaultShelfDays: 365, isDefaultStaple: true },
  { standardName: '蚝油', aliases: ['耗油', '鲜味蚝油'], category: '粮油调味', defaultUnit: '勺', defaultShelfDays: 180, isDefaultStaple: true },
  { standardName: '料酒', aliases: ['黄酒', '广东米酒', '花雕酒', '花雕', '米酒', '白酒', '二锅头'], category: '粮油调味', defaultUnit: '勺', defaultShelfDays: 365, isDefaultStaple: true },
  { standardName: '香醋', aliases: ['陈醋', '白醋', '米醋', '白米醋', '醋'], category: '粮油调味', defaultUnit: '勺', defaultShelfDays: 365, isDefaultStaple: true },
  { standardName: '香油', aliases: ['芝麻油', '麻油'], category: '粮油调味', defaultUnit: '勺', defaultShelfDays: 365, isDefaultStaple: true },
  {
    standardName: '复合酱料',
    aliases: [
      '柱侯酱', '柱候酱', '叉烧酱', '李锦记叉烧酱', '豆瓣酱', '郫县豆瓣酱', '红油豆瓣酱',
      '黄豆酱', '海天黄豆酱', '豆酱', '甜面酱', '海鲜酱', 'XO酱', 'xo酱', '虾酱',
      '腐乳', '南乳', '南腐乳', '红腐乳', '白腐乳', '南乳汁', '腐乳汁', '豆豉',
      '番茄酱', '泰式甜辣酱', '甜辣酱', '泰式酱', '花生酱', '黑胡椒酱', '香辣酱', '香辣酱红油', '干锅酱', '干锅酱红油',
      '老干妈', '剁椒', '火锅底料', '麻辣清油火锅底料', '桥头火锅底料', '咖喱粉', '咖喱',
    ],
    category: '粮油调味',
    defaultUnit: '勺',
    defaultShelfDays: 180,
    isDefaultStaple: true,
  },
  {
    standardName: '香辛干料',
    aliases: [
      '白胡椒粉', '胡椒粉', '黑胡椒粉', '黑胡椒碎', '黑胡椒', '白胡椒粒',
      '干辣椒', '辣椒干', '辣椒粉', '辣椒面', '粗辣椒面', '细辣椒面',
      '花椒', '鲜青花椒', '青花椒', '红花椒', '红袍花椒', '花椒粒', '花椒粉',
      '八角', '香叶', '桂皮', '白芷', '草果', '草果皮', '毛砂仁', '砂仁', '白蔻', '丁香', '甘草', '山柰',
      '十三香', '五香粉', '香辛粉', '孜然', '孜然粉', '孜然粒', '野苏子粉', '熟芝麻', '芝麻', '白芝麻',
    ],
    category: '粮油调味',
    defaultUnit: 'g',
    defaultShelfDays: 365,
    isDefaultStaple: true,
  },
  {
    standardName: '淀粉面粉',
    aliases: [
      '淀粉', '生粉', '玉米淀粉', '水淀粉',
      '面粉', '中筋面粉', '低筋面粉', '粘面粉', '糯米粉', '澄面', '脆炸粉', '炸粉',
      '小苏打', '苏打粉', '泡打粉', '食用碱', '清水', '水', '开水',
    ],
    category: '粮油调味',
    defaultUnit: '勺',
    defaultShelfDays: 365,
    isDefaultStaple: true,
  },
]

/**
 * 录入页一键点选追加的常用“免装碗·瓶瓶罐罐”调料快捷词
 */
export const QUICK_BOTTLE_CONDIMENTS: string[] = [
  '生抽',
  '老抽',
  '蚝油',
  '料酒',
  '陈醋',
  '柱侯酱',
  '豆瓣酱',
  '黄豆酱',
  '叉烧酱',
  '腐乳',
  '食盐',
  '白糖',
  '冰糖',
  '白胡椒粉',
  '香油',
]

const lookupMap = new Map<string, IngredientDictEntry>()
const substringRules: Array<{ kw: string; entry: IngredientDictEntry }> = []

for (const entry of INGREDIENT_DICT) {
  lookupMap.set(entry.standardName, entry)
  substringRules.push({ kw: entry.standardName, entry })
  for (const alias of entry.aliases) {
    lookupMap.set(alias, entry)
    substringRules.push({ kw: alias, entry })
  }
}

// 子串回退按关键词长度降序匹配，避免「鸡粉/油豆腐/鸡肠椒/花生油」误命中短词「鸡/油/花生」
substringRules.sort((a, b) => b.kw.length - a.kw.length)

export function normalizeIngredient(rawName: string): {
  standardName: string
  category: AisleCategory
  isDefaultStaple: boolean
  defaultShelfDays: number
} {
  const cleaned = rawName.trim()
  const exact = lookupMap.get(cleaned)
  if (exact) {
    return {
      standardName: cleaned,
      category: exact.category,
      isDefaultStaple: exact.isDefaultStaple,
      defaultShelfDays: exact.defaultShelfDays,
    }
  }

  for (const { kw, entry } of substringRules) {
    if (cleaned.includes(kw)) {
      return {
        standardName: cleaned,
        category: entry.category,
        isDefaultStaple: entry.isDefaultStaple,
        defaultShelfDays: entry.defaultShelfDays,
      }
    }
  }

  return {
    standardName: cleaned,
    category: '蔬果区',
    isDefaultStaple: false,
    defaultShelfDays: 5,
  }
}

export const DEFAULT_PANTRY_STAPLES: string[] = INGREDIENT_DICT
  .filter(item => item.isDefaultStaple)
  .map(item => item.standardName)

export const AISLE_ORDER: AisleCategory[] = [
  '蔬果区',
  '肉禽蛋',
  '水产区',
  '豆制品冷藏',
  '粮油调味',
  '酒水零食其他',
]

export const QUICK_SHOPPING_MISC: string[] = [
  '水',
  '纸',
  '牛奶',
  '时蔬',
]

export const QUICK_FRIDGE_PICKS: Record<StorageZone, string[]> = {
  冷藏: ['鸡蛋', '番茄', '豆腐', '西兰花', '青椒', '白萝卜', '鲫鱼', '金针菇', '小葱'],
  冷冻: ['肥牛卷', '牛腩', '鸡中翅', '猪梅花肉', '五花肉', '虾仁', '水饺'],
  常温: ['土豆', '洋葱', '紫菜', '可乐', '大蒜', '生姜'],
}

const FROZEN_DEFAULTS = new Set([
  '肥牛卷',
  '牛腩',
  '鸡中翅',
  '猪梅花肉',
  '五花肉',
  '虾仁',
  '水饺',
  '丸子',
])

const ROOM_TEMP_VEG = new Set(['马铃薯', '洋葱', '大蒜', '生姜'])

const NON_STOCKABLE_KEYWORDS = [
  '纸巾',
  '餐巾纸',
  '抽纸',
  '厨房纸',
  '湿巾',
  '保鲜膜',
  '保鲜袋',
  '垃圾袋',
  '洗洁精',
  '锡纸',
  '烘焙纸',
  '牙签',
  '竹签',
  '一次性',
  '冰块',
  '木炭',
]

const DRINK_SNACK_KEYWORDS = [
  '可乐',
  '快乐水',
  '雪碧',
  '汽水',
  '气泡水',
  '啤酒',
  '红酒',
  '果酒',
  '果汁',
  '奶茶',
  '酸奶',
  '牛奶',
  '矿泉水',
  '饮料',
  '零食',
  '薯片',
]

const FRUIT_KEYWORDS = [
  '水果',
  '西瓜',
  '草莓',
  '苹果',
  '橙子',
  '砂糖橘',
  '葡萄',
  '蓝莓',
  '香蕉',
  '柠檬',
]

export function isNonStockableMisc(name: string): boolean {
  const clean = name.trim()
  if (clean === '纸') return true
  return NON_STOCKABLE_KEYWORDS.some(kw => clean.includes(kw))
}

export function inferDefaultStorageZone(
  standardName: string,
  category: AisleCategory,
): StorageZone {
  if (FROZEN_DEFAULTS.has(standardName) || standardName.includes('冻')) {
    return '冷冻'
  }
  if (
    category === '粮油调味'
    || category === '酒水零食其他'
    || ROOM_TEMP_VEG.has(standardName)
  ) {
    return '常温'
  }
  return '冷藏'
}

export function classifyShoppingMisc(rawName: string): {
  standardName: string
  category: AisleCategory
  nonStockable: boolean
} {
  const cleaned = rawName.trim()
  if (isNonStockableMisc(cleaned)) {
    return {
      standardName: cleaned,
      category: '酒水零食其他',
      nonStockable: true,
    }
  }
  if (cleaned === '水' || DRINK_SNACK_KEYWORDS.some(kw => cleaned.includes(kw))) {
    return {
      standardName: cleaned,
      category: '酒水零食其他',
      nonStockable: false,
    }
  }
  if (FRUIT_KEYWORDS.some(kw => cleaned.includes(kw))) {
    return {
      standardName: cleaned,
      category: '蔬果区',
      nonStockable: false,
    }
  }
  const norm = normalizeIngredient(cleaned)
  return {
    standardName: norm.standardName,
    category: norm.category,
    nonStockable: false,
  }
}
