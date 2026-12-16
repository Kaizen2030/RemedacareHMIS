import '@testing-library/jest-dom'
import { vi } from 'vitest'

if (typeof window !== 'undefined' && !window.notifyFromLegacyAlert) {
  window.notifyFromLegacyAlert = vi.fn()
}

if (typeof window !== 'undefined' && !window.alert) {
  window.alert = vi.fn()
}
