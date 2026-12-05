import { expect, it } from 'vitest'
import { requiresExplicitSpeechStart } from './speechRecognitionPolicy.ts'

it.each([
  { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 CriOS/145.0 Mobile/15E148 Safari/604.1', platform: 'iPhone', maxTouchPoints: 5, expected: true },
  { userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 CriOS/145.0 Safari/604.1', platform: 'MacIntel', maxTouchPoints: 5, expected: true },
  { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', platform: 'iPhone', maxTouchPoints: 5, expected: false },
  { userAgent: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/145.0 Mobile Safari/537.36', platform: 'Linux armv8l', maxTouchPoints: 5, expected: false },
  { userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/145.0 Safari/537.36', platform: 'MacIntel', maxTouchPoints: 0, expected: false },
])('requires explicit capture only for iOS Chrome ($platform, $expected)', ({ expected, ...browser }) => {
  expect(requiresExplicitSpeechStart(browser)).toBe(expected)
})
