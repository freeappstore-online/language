export function audioFailureMessage(error: string) {
  if (error === 'language-unavailable' || error === 'voice-unavailable') return 'This language voice is unavailable. Install its voice in iOS accessibility settings, then reopen the app.'
  if (error === 'unsupported') return 'Speech playback is unavailable in this browser.'
  return 'Audio did not start. Tap Retry audio, check media volume, or turn word audio off to continue.'
}
