import { INITIAL_RECIPE_TAGS } from '@/core/seed/demoRecipes'
import type { Recipe } from '@/types/domain'
import { BEEF } from './beef'
import { CHICKEN } from './chicken'
import { CRAB } from './crab'
import { DUCK } from './duck'
import { FISH } from './fish'
import { FRIED } from './fried'
import { FROG } from './frog'
import { LAMB } from './lamb'
import { PORK } from './pork'
import { RICE_NOODLES } from './rice-noodles'
import { SHELLFISH } from './shellfish'
import { SHRIMP } from './shrimp'
import { SOUP } from './soup'
import { VEGGIE } from './veggie'

/** 按 15 份分类笔记整理后的全部结构化正式菜谱 */
export const RECIPES: Recipe[] = [
  ...PORK,
  ...BEEF,
  ...CHICKEN,
  ...DUCK,
  ...LAMB,
  ...FISH,
  ...SHRIMP,
  ...CRAB,
  ...SHELLFISH,
  ...FROG,
  ...VEGGIE,
  ...FRIED,
  ...SOUP,
  ...RICE_NOODLES,
]

/** 与 15 份菜谱笔记一一对应的默认分类体系 */
export const NEW_TAGS: string[] = [...INITIAL_RECIPE_TAGS]
