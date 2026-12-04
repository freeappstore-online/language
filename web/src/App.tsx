import { useAppState } from './useAppState.ts'
import { AppShell } from './shells/AppShell.tsx'

export default function App() {
  const state = useAppState()
  return <AppShell state={state} />
}
