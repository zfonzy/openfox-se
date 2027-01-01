import { describe, expect, it } from 'vitest'
import { listenersOn, protectedPids, roleOf } from './stop-existing.js'

describe('startup cleanup targets', () => {
  it('recognizes OpenFox-se, Voxtral and Nemo, and ignores other applications', () => {
    expect(roleOf('node --max-old-space-size=8192 /home/user-nitro/.nvm/versions/node/v24.21.0/bin/openfox')).toBe(
      'openfox',
    )
    expect(roleOf('/usr/bin/node /opt/openfox/dist/cli/index.js --no-browser')).toBe('openfox')
    expect(roleOf('node --max-old-space-size=8192 /home/user-nitro/.nvm/versions/node/v24.21.0/bin/openfox-se')).toBe(
      'openfox',
    )
    expect(roleOf('systemctl --user stop openfox-se-voice.service')).toBe('voice')
    expect(
      roleOf(
        '/home/user-nitro/Documents/plugin-openfox-vocal/service/.venv-voxtral/bin/python -m uvicorn voice_service.app:app --host 127.0.0.1 --port 8791',
      ),
    ).toBe('voice')
    expect(
      roleOf(
        '/etc/ajean/backends/engine/b12257/llama-b12257/llama-server -m /etc/ajean/models/Mistral-Nemo-Instruct-2407-Q6_K.gguf --port 8080',
      ),
    ).toBe('engine')
    expect(roleOf('/usr/local/bin/ajean serve')).toBe('engine')
    expect(roleOf('/usr/local/bin/ajean web')).toBeNull()
    expect(roleOf('/usr/lib/firefox-esr/firefox-esr https://localhost:10369')).toBeNull()
    expect(roleOf('python3 -m http.server 10369')).toBeNull()
  })

  it('keeps the current process and does not treat a foreign listener as OpenFox-se', () => {
    expect(protectedPids().has(process.pid)).toBe(true)
    const foreign = listenersOn(9).filter((listener) => roleOf(listener.command) === 'openfox')
    expect(foreign).toEqual([])
  })
})
