import { createContext, useContext } from 'react'
import type { Space, Project, Me } from './model'
export type Scope = {
  me: Me
  w: Space
  projects: Project[]
  projectsPending: boolean
  base: string
  createProject: () => void
}
export const Context = createContext<Scope | null>(null)
export const useSpace = () => useContext(Context)!
