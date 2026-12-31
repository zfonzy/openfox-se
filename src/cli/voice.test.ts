import { describe, expect, it } from 'vitest'
import { bundledPluginsDirectory, bundledVoiceServiceDir, findOpenfoxRoot } from '../server/voice/bundled.js'

describe('bundled voice', () => {
  it('finds the OpenFox package root and the bundled voice plugin', () => {
    expect(findOpenfoxRoot()).toBeTruthy()
    expect(bundledPluginsDirectory()).toMatch(/bundled$/)
    expect(bundledVoiceServiceDir()).toMatch(/openfox-voice\/service$/)
  })
})
