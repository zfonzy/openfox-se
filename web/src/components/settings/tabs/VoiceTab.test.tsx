/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { VoiceTab } from './VoiceTab'

const { mockSettings, mockSetSetting } = vi.hoisted(() => ({
  mockSettings: {} as Record<string, string>,
  mockSetSetting: vi.fn(),
}))

vi.mock('../../../hooks/useSetting', () => ({
  useSetting: (key: string, fallback = '') => ({ value: mockSettings[key] ?? fallback, loading: false }),
}))

vi.mock('../../../lib/resources', async (importOriginal) => ({
  ...(await importOriginal()),
  setSetting: mockSetSetting,
}))

describe('VoiceTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSettings['features.voice'] = 'true'
  })

  afterEach(() => {
    cleanup()
  })

  it('turns Voxtral dictation off through the persisted voice setting', () => {
    render(<VoiceTab />)
    const toggle = screen.getByRole('switch', { name: /Voice recognition|Reconnaissance vocale/ })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(toggle)
    expect(mockSetSetting).toHaveBeenCalledWith('features.voice', 'false')
  })
})
