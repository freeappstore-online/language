type BrowserIdentity = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>

/** Chrome on iOS can display microphone UI each time a capture session starts. */
export function requiresExplicitSpeechStart(browser: BrowserIdentity = navigator) {
  const ios = /iPad|iPhone|iPod/.test(browser.userAgent)
    || (browser.platform === 'MacIntel' && browser.maxTouchPoints > 1)
  return ios && /CriOS\//.test(browser.userAgent)
}
