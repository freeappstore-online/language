import { createContext } from 'react'
import type { CategoryPractice } from '../../services/categorySuggestions.ts'

export interface CompletionCategories {
  practice: CategoryPractice
  currentLevel: number
  levels: readonly number[]
  onChoose: (level: number) => void
}

export const CompletionCategoriesContext = createContext<CompletionCategories | null>(null)
