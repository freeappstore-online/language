import { Component, type ReactNode } from 'react'
import { LessonLoadError } from './LessonLoadError.tsx'

/** React.lazy retains rejected imports; a reload retries the screen's module graph. */
export class LessonLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  render() {
    return this.state.failed ? <LessonLoadError /> : this.props.children
  }
}
