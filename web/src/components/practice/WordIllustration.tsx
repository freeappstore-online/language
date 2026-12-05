import { cardImageSize } from '../../services/cardAppearance.ts'
import { useState } from 'react'
import { WORD_ILLUSTRATIONS, type WordIllustrationId } from '../../services/wordIllustrations.ts'

/** Decorative artwork; the surrounding prompt or button supplies its accessible name. */
export function WordIllustration({ emoji, illustration, size = 4.5 }: {
  emoji: string
  illustration?: WordIllustrationId
  size?: number
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null)
  const artwork = illustration ? WORD_ILLUSTRATIONS[illustration] : undefined
  if (!artwork || failedSource === artwork.src) return <span style={{ fontSize: cardImageSize(size) }}>{emoji}</span>
  return <img src={artwork.src} alt="" aria-hidden="true" draggable={false}
    onError={() => setFailedSource(artwork.src)}
    className="inline-block max-w-full object-contain align-middle" data-illustration={illustration}
    style={{ width: cardImageSize(size), height: cardImageSize(size) }} />
}
