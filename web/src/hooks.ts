import { useState, useEffect, useCallback } from 'react'
import { loadSettings, saveSettings, type Settings } from './services/settings.ts'
import { CARD_FONTS, CARD_TEXT_ROLES } from './services/cardAppearance.ts'

export function useSettings() {
  const [state, setState] = useState(() => ({ settings: loadSettings(), settingsSaveFailed: false }))

  const update = useCallback((patch: Partial<Settings>) => {
    setState(prev => {
      const settings = { ...prev.settings, ...patch }
      return { settings, settingsSaveFailed: !saveSettings(settings) }
    })
  }, [])

  return { ...state, update }
}

export function useApplySettings(settings: Settings) {
  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')

    const applyTheme = () => {
      const resolvedTheme = settings.theme === 'system'
        ? (media.matches ? 'dark' : 'light')
        : settings.theme
      root.dataset.theme = resolvedTheme
      root.style.colorScheme = resolvedTheme
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(meta => {
        meta.content = resolvedTheme === 'dark' ? '#0a0a0a' : '#f7f7f7'
      })
      const scheme = document.getElementById('color-scheme') as HTMLMetaElement | null
      if (scheme) scheme.content = resolvedTheme
    }

    applyTheme()
    root.dataset.motion = settings.motion
    root.dataset.surface = settings.surface

    const labelScale = { small: '13px', medium: '16px', large: '19px', xlarge: '22px' } as const
    const contentScale = { small: '1', medium: '1.15', large: '1.35', xlarge: '1.55' } as const

    root.style.fontSize = labelScale[settings.labelSize]
    root.style.setProperty('--content-scale', contentScale[settings.contentSize])
    for (const role of CARD_TEXT_ROLES) {
      const { font, size } = settings.cardAppearance[role]
      root.style.setProperty(`--card-${role}-font`, CARD_FONTS[font])
      root.style.setProperty(`--card-${role}-scale`, String(size / 100))
    }
    root.style.setProperty('--card-image-scale', String(settings.cardAppearance.imageSize / 100))

    media.addEventListener('change', applyTheme)
    return () => media.removeEventListener('change', applyTheme)
  }, [settings])
}

