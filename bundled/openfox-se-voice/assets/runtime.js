'use strict'
var OpenFoxSeVoiceRuntime = (() => {
  var __defProp = Object.defineProperty
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor
  var __getOwnPropNames = Object.getOwnPropertyNames
  var __hasOwnProp = Object.prototype.hasOwnProperty
  var __export = (target, all) => {
    for (var name in all) __defProp(target, name, { get: all[name], enumerable: true })
  }
  var __copyProps = (to, from, except, desc) => {
    if ((from && typeof from === 'object') || typeof from === 'function') {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, {
            get: () => from[key],
            enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable,
          })
    }
    return to
  }
  var __toCommonJS = (mod) => __copyProps(__defProp({}, '__esModule', { value: true }), mod)

  // src/browser/runtime.ts
  var runtime_exports = {}
  __export(runtime_exports, {
    EchoCanceller: () => EchoCanceller,
    STT_SAMPLE_RATE: () => STT_SAMPLE_RATE,
    SpeechDetector: () => SpeechDetector,
    SpeechQueue: () => SpeechQueue,
    audioForStt: () => audioForStt,
    classifyUtterance: () => classifyUtterance,
    echoDominated: () => echoDominated,
    encodeWav: () => encodeWav,
    isNewUserTurn: () => isNewUserTurn,
    isUserAudioFrame: () => isUserAudioFrame,
    normalizeSpokenTimes: () => normalizeSpokenTimes,
    normalizeUtterance: () => normalizeUtterance,
    shouldAcceptUserOnset: () => shouldAcceptUserOnset,
    shouldRejectEchoUtterance: () => shouldRejectEchoUtterance,
    signalRms: () => signalRms,
    speechForReply: () => speechForReply,
    splitParagraphs: () => splitParagraphs,
    splitSentences: () => splitSentences,
    sttRequestUrl: () => sttRequestUrl,
  })

  // src/browser/conversation.ts
  var STOP_PHRASES = /* @__PURE__ */ new Set([
    'arrete',
    'arrete toi',
    'arrete de parler',
    'arretez',
    'stop',
    'stoppe',
    'tais toi',
    'silence',
    'coupe',
    'coupe la parole',
    'assez',
    'ca suffit',
    'chut',
    'shut up',
    'be quiet',
  ])
  var REPEAT_PHRASES = /* @__PURE__ */ new Set([
    'lis le message',
    'lis le message affiche',
    'lis le message a voix haute',
    'lis le dernier message',
    'lis moi le message',
    'lis moi le dernier message',
    'relis',
    'relis le message',
    'relis le message affiche',
    'relis le dernier message',
    'relis moi le message',
    'repete',
    'repete le message',
    'repete le dernier message',
    'peux tu lire le message',
    'peux tu lire le message affiche',
    'peux tu me lire le message',
    'peux tu me lire le dernier message',
    'peux tu relire le message',
    'tu peux lire le message',
    'tu peux lire le message affiche',
    'tu peux me lire le message',
    'tu peux relire le message',
    'lis ca',
    'relis ca',
  ])
  function normalizeUtterance(text) {
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }
  var IGNORED_UTTERANCES = /* @__PURE__ */ new Set([
    'ah',
    'euh',
    'heu',
    'hmm',
    'mm',
    'mm hmm',
    'mhm',
    'oh',
    'uh',
    'um',
    'merci',
    'sous titres',
    'sous titrage',
    'sous titrage st 501',
  ])
  function classifyUtterance(text) {
    const clean = text.replace(/\s+/g, ' ').trim()
    if (!clean) return { action: 'ignore', text: '' }
    if (
      /[\u0400-\u052F\u1C80-\u1C8F\u2DE0-\u2DFF\uA640-\uA69F\u0600-\u06FF\u3040-\u30FF\u31F0-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF66-\uFF9D\u{20000}-\u{2FA1F}]/u.test(
        clean,
      )
    )
      return { action: 'ignore', text: '' }
    const normalized = normalizeUtterance(clean)
    if (STOP_PHRASES.has(normalized)) return { action: 'stop', text: clean }
    if (REPEAT_PHRASES.has(normalized)) return { action: 'repeat', text: clean }
    if (IGNORED_UTTERANCES.has(normalized)) return { action: 'ignore', text: '' }
    return { action: 'reply', text: clean }
  }
  function isNewUserTurn(summaryPlayed, lastUserId, currentUserId) {
    return summaryPlayed && Boolean(lastUserId) && Boolean(currentUserId) && currentUserId !== lastUserId
  }
  function rms(samples) {
    if (samples.length === 0) return 0
    let sum = 0
    for (let index = 0; index < samples.length; index += 1) sum += samples[index] * samples[index]
    return Math.sqrt(sum / samples.length)
  }
  function concat(frames) {
    const length = frames.reduce((total, frame) => total + frame.length, 0)
    const output = new Float32Array(length)
    let offset = 0
    for (const frame of frames) {
      output.set(frame, offset)
      offset += frame.length
    }
    return output
  }
  var SpeechDetector = class {
    sampleRate
    silenceMs
    maxSeconds
    sensitivity
    minSpeechMs
    preRollMs
    capturing = false
    playbackActive = false
    noiseFloor = 6e-3
    peak = 0
    startedAt = 0
    lastVoiceAt = 0
    voicedMs = 0
    frames = []
    ring = []
    constructor(options) {
      this.sampleRate = options.sampleRate
      this.silenceMs = options.silenceMs ?? 450
      this.maxSeconds = options.maxSeconds ?? 300
      this.sensitivity = options.sensitivity ?? 1
      this.minSpeechMs = options.minSpeechMs ?? 180
      this.preRollMs = options.preRollMs ?? 300
    }
    setPlaybackActive(active) {
      this.playbackActive = active
      if (active && !this.capturing) {
        this.ring = []
        this.frames = []
      }
    }
    reset() {
      this.capturing = false
      this.peak = 0
      this.voicedMs = 0
      this.frames = []
      this.ring = []
    }
    process(frame) {
      const samples = frame.samples
      const level = Number.isFinite(frame.rms) ? Math.max(0, frame.rms) : rms(samples)
      const at = frame.at
      const result = {
        started: false,
        completed: null,
        discarded: false,
        capturing: this.capturing,
        level,
      }
      if (samples.length === 0) return result
      if (!this.capturing) {
        this.updateNoiseFloor(level)
        const threshold2 = this.voiceThreshold()
        if (level <= threshold2) {
          if (!this.playbackActive) this.pushRing(samples, at)
          return result
        }
        this.capturing = true
        this.startedAt = at
        this.lastVoiceAt = at
        this.voicedMs = (samples.length / this.sampleRate) * 1e3
        this.peak = level
        this.frames = this.playbackActive ? [] : this.ring.map((entry) => entry.samples)
        this.frames.push(samples)
        this.ring = []
        this.playbackActive = false
        result.started = true
        result.capturing = true
        return result
      }
      this.frames.push(samples)
      const threshold = this.voiceThreshold()
      const silenceThreshold = Math.max(this.noiseFloor * 1.35, this.peak * 0.1, 4e-3)
      if (level > threshold) {
        this.lastVoiceAt = at
        this.peak = Math.max(this.peak, level)
        this.voicedMs += (samples.length / this.sampleRate) * 1e3
      }
      const silentFor = at - this.lastVoiceAt
      const tooLong = at - this.startedAt >= this.maxSeconds * 1e3
      const ended = tooLong || (silentFor >= this.silenceMs && level < silenceThreshold)
      if (!ended) {
        result.capturing = true
        return result
      }
      const audio = concat(this.frames)
      const longEnough = this.voicedMs >= this.minSpeechMs && this.frames.length >= 2
      this.reset()
      if (longEnough) result.completed = audio
      else result.discarded = true
      result.capturing = false
      return result
    }
    voiceThreshold() {
      return Math.max(8e-3, this.noiseFloor * 2.1 * this.sensitivity)
    }
    updateNoiseFloor(level) {
      if (level > this.voiceThreshold()) return
      const target = Math.min(0.025, Math.max(2e-3, level))
      this.noiseFloor = this.noiseFloor * 0.94 + target * 0.06
    }
    pushRing(samples, at) {
      this.ring.push({ samples, at })
      const cutoff = at - this.preRollMs
      while (this.ring.length > 0 && this.ring[0].at < cutoff) this.ring.shift()
    }
  }

  // src/browser/playback.ts
  var SpeechQueue = class {
    options
    entries = []
    active = null
    running = false
    generation = 0
    lastEndAt = 0
    constructor(options) {
      this.options = options
    }
    get pending() {
      return this.entries.length + (this.active ? 1 : 0)
    }
    get currentGeneration() {
      return this.generation
    }
    enqueueMany(texts) {
      for (const text of texts) {
        this.entries.push({ text, controller: new AbortController(), failed: false })
      }
      this.prepareAhead()
      this.startPump()
    }
    cancel(reason = 'stop') {
      this.generation += 1
      const pending = [...(this.active ? [this.active] : []), ...this.entries]
      this.active = null
      this.entries = []
      this.running = false
      for (const entry of pending) entry.controller.abort(reason)
      this.emit({ type: 'cancel', generation: this.generation, reason })
    }
    emit(event) {
      this.options.onEvent?.({ ...event, generation: event.generation ?? this.generation })
    }
    prepareAhead() {
      const lookahead = this.options.lookahead ?? 3
      const generation = this.generation
      const available = [...(this.active ? [this.active] : []), ...this.entries].slice(0, lookahead)
      for (const entry of available) {
        if (entry.preparation || entry.prepared !== void 0 || entry.failed) continue
        const preparation = this.prepare(entry, generation)
        entry.preparation = preparation
        void preparation.catch(() => void 0)
      }
    }
    async prepare(entry, generation) {
      this.emit({ type: 'prepare-start', text: entry.text, generation })
      try {
        const prepared = await this.options.prepare(entry.text, entry.controller.signal)
        if (generation !== this.generation || entry.controller.signal.aborted) {
          this.emit({ type: 'stale', text: entry.text, generation })
          throw new Error('stale')
        }
        entry.prepared = prepared
        this.emit({ type: 'prepare-ready', text: entry.text, generation })
        return prepared
      } catch (error) {
        if (generation !== this.generation || entry.controller.signal.aborted) {
          this.emit({ type: 'stale', text: entry.text, generation })
        } else {
          entry.failed = true
          this.emit({
            type: 'prepare-failed',
            text: entry.text,
            generation,
            error: error instanceof Error ? error.message : String(error),
          })
        }
        throw error
      }
    }
    startPump() {
      if (this.running) return
      this.running = true
      const generation = this.generation
      void this.pump(generation).finally(() => {
        if (generation === this.generation) {
          this.running = false
          if (this.entries.length > 0) this.startPump()
        }
      })
    }
    async pump(generation) {
      try {
        while (generation === this.generation) {
          const entry = this.entries.shift() ?? null
          this.active = entry
          if (entry) this.prepareAhead()
          if (!entry) {
            this.emit({ type: 'idle', generation })
            return
          }
          try {
            if (entry.failed) continue
            const prepared =
              entry.prepared !== void 0 ? entry.prepared : await (entry.preparation ?? this.prepare(entry, generation))
            if (generation !== this.generation || entry.controller.signal.aborted) {
              this.emit({ type: 'stale', text: entry.text, generation })
              continue
            }
            const now = this.options.now?.() ?? Date.now()
            if (this.lastEndAt > 0 && now - this.lastEndAt > (this.options.gapMs ?? 80)) {
              this.emit({ type: 'gap', text: entry.text, generation, ms: now - this.lastEndAt })
            }
            this.emit({ type: 'play-start', text: entry.text, generation })
            const result = await this.options.play(entry.text, prepared, entry.controller.signal)
            if (generation !== this.generation || entry.controller.signal.aborted) {
              this.emit({ type: 'stale', text: entry.text, generation })
              continue
            }
            if (result === 'failed') {
              this.emit({ type: 'play-failed', text: entry.text, generation })
            } else if (result === 'ended') {
              this.lastEndAt = this.options.now?.() ?? Date.now()
              this.emit({ type: 'play-ended', text: entry.text, generation })
            } else {
              this.emit({ type: 'stale', text: entry.text, generation, reason: 'stopped' })
            }
          } catch (error) {
            if (generation !== this.generation || entry.controller.signal.aborted) {
              this.emit({ type: 'stale', text: entry.text, generation })
            } else {
              this.emit({
                type: 'play-failed',
                text: entry.text,
                generation,
                error: error instanceof Error ? error.message : String(error),
              })
            }
          } finally {
            if (generation === this.generation && this.active === entry) this.active = null
            if (generation === this.generation) this.prepareAhead()
          }
        }
      } finally {
        if (generation === this.generation && !this.entries.length) this.active = null
      }
    }
  }

  // src/browser/echo.ts
  var ANALYSIS_RATE = 8e3
  var MAX_LAG_SECONDS = 0.35
  var COARSE_STEP = 8
  var REFINE_RADIUS = 12
  function signalRms(samples) {
    if (samples.length === 0) return 0
    let sum = 0
    for (let index = 0; index < samples.length; index += 1) sum += samples[index] * samples[index]
    return Math.sqrt(sum / samples.length)
  }
  function resampleLinear(samples, sourceRate, targetRate) {
    if (sourceRate === targetRate || samples.length === 0) return samples.slice()
    const length = Math.max(1, Math.round((samples.length * targetRate) / sourceRate))
    const output = new Float32Array(length)
    const ratio = sourceRate / targetRate
    for (let index = 0; index < length; index += 1) {
      const position = index * ratio
      const left = Math.min(samples.length - 1, Math.floor(position))
      const right = Math.min(samples.length - 1, left + 1)
      const fraction = position - left
      output[index] = samples[left] * (1 - fraction) + samples[right] * fraction
    }
    return output
  }
  function echoDominated(frame) {
    return frame.referenceActive && frame.correlation >= 0.55 && frame.residualRatio <= 0.5
  }
  function isUserAudioFrame(frame, speaking) {
    if (!speaking || !frame.referenceActive) return true
    if (!echoDominated(frame)) return true
    return frame.rms > frame.rawRms * 0.55
  }
  var EchoCanceller = class {
    reference = null
    estimatedLag = 0
    hasEstimatedLag = false
    setReference(reference) {
      this.reference = {
        ...reference,
        samples: reference.samples.slice(),
        analysis: resampleLinear(reference.samples, reference.sampleRate, ANALYSIS_RATE),
      }
    }
    clearReference(id) {
      if (!id || this.reference?.id === id) {
        this.reference = null
        this.estimatedLag = 0
        this.hasEstimatedLag = false
      }
    }
    process(samples, frameEndSeconds, inputRate = ANALYSIS_RATE) {
      const rawRms = signalRms(samples)
      const reference = this.reference
      if (!reference || samples.length === 0 || rawRms < 1e-4) {
        return emptyResult(samples, rawRms)
      }
      const mic = resampleLinear(samples, inputRate, ANALYSIS_RATE)
      const micEnergy = energy(mic)
      if (mic.length === 0 || micEnergy < 1e-12) return emptyResult(samples, rawRms)
      const frameDuration = mic.length / ANALYSIS_RATE
      const frameStartSeconds = frameEndSeconds - frameDuration
      const playheadAtStart = frameStartSeconds - reference.startTime + (reference.offset ?? 0)
      const expectedStart = Math.floor(playheadAtStart * ANALYSIS_RATE)
      const maxLag = Math.min(
        Math.floor(MAX_LAG_SECONDS * ANALYSIS_RATE),
        Math.max(0, expectedStart),
        Math.max(0, reference.analysis.length - expectedStart - mic.length),
      )
      let best = {
        lag: 0,
        gain: 0,
        correlation: 0,
        residualRatio: 1,
        score: Number.POSITIVE_INFINITY,
      }
      const residual = new Float32Array(mic.length)
      const consider = (lag) => {
        const start2 = expectedStart - lag
        if (start2 < 0 || start2 + mic.length > reference.analysis.length) return
        let dot = 0
        let referenceEnergy = 0
        for (let index = 0; index < mic.length; index += 1) {
          const value = reference.analysis[start2 + index]
          dot += mic[index] * value
          referenceEnergy += value * value
        }
        if (referenceEnergy < 1e-12) return
        const gain = Math.min(2, Math.max(0, dot / referenceEnergy))
        let residualEnergy = 0
        for (let index = 0; index < mic.length; index += 1) {
          const value = mic[index] - gain * reference.analysis[start2 + index]
          residual[index] = value
          residualEnergy += value * value
        }
        const correlation = dot / Math.sqrt(micEnergy * referenceEnergy)
        const residualRatio = residualEnergy / micEnergy
        const score = residualRatio - correlation * 0.05
        if (score < best.score) best = { lag, gain, correlation, residualRatio, score }
      }
      const searchCenter = this.hasEstimatedLag ? this.estimatedLag : 0
      const searchRadius = this.hasEstimatedLag ? REFINE_RADIUS * 2 : maxLag
      const searchFrom = Math.max(0, searchCenter - searchRadius)
      const searchTo = Math.min(maxLag, searchCenter + searchRadius)
      for (let lag = searchFrom; lag <= searchTo; lag += COARSE_STEP) consider(lag)
      const from = Math.max(searchFrom, best.lag - REFINE_RADIUS)
      const to = Math.min(searchTo, best.lag + REFINE_RADIUS)
      for (let lag = from; lag <= to; lag += 1) {
        if (lag % COARSE_STEP !== 0) consider(lag)
      }
      consider(best.lag)
      if (best.correlation < 0.25) return emptyResult(samples, rawRms, best.correlation, best.residualRatio)
      this.estimatedLag = best.lag
      this.hasEstimatedLag = true
      const start = expectedStart - best.lag
      for (let index = 0; index < mic.length; index += 1) {
        residual[index] = mic[index] - best.gain * reference.analysis[start + index]
      }
      const cleanedAnalysis = residual
      const cleaned = resampleLinear(cleanedAnalysis, ANALYSIS_RATE, inputRate)
      if (cleaned.length !== samples.length) {
        const resized = new Float32Array(samples.length)
        resized.set(cleaned.subarray(0, Math.min(cleaned.length, resized.length)))
        return {
          samples: resized,
          rms: signalRms(resized),
          rawRms,
          correlation: Math.max(0, best.correlation),
          residualRatio: best.residualRatio,
          referenceActive: true,
        }
      }
      return {
        samples: cleaned,
        rms: signalRms(cleaned),
        rawRms,
        correlation: Math.max(0, best.correlation),
        residualRatio: best.residualRatio,
        referenceActive: true,
      }
    }
  }
  function energy(samples) {
    let sum = 0
    for (let index = 0; index < samples.length; index += 1) sum += samples[index] * samples[index]
    return sum
  }
  function emptyResult(samples, rawRms, correlation = 0, residualRatio = 1) {
    return {
      samples: samples.slice(),
      rms: rawRms,
      rawRms,
      correlation,
      residualRatio,
      referenceActive: false,
    }
  }

  // src/browser/capture-gate.ts
  function shouldAcceptUserOnset({ resultStarted, capturing, userAccepted, userFrame, speaking }) {
    const userOnset = speaking && capturing && userFrame && !userAccepted
    return (resultStarted && (!speaking || userFrame)) || userOnset
  }
  function shouldRejectEchoUtterance(completed, hasUserSignal, speaking) {
    return completed && speaking && !hasUserSignal
  }

  // src/browser/stt.ts
  function sttRequestUrl(serviceUrl, language) {
    const normalized = language.trim().toLowerCase()
    const requested = normalized === 'auto' ? '' : normalized
    return `${serviceUrl.replace(/\/+$/, '')}/stt?language=${encodeURIComponent(requested)}`
  }

  // src/browser/audio.ts
  var STT_SAMPLE_RATE = 16e3
  function encodeWav(samples, sampleRate = STT_SAMPLE_RATE) {
    const buffer = new ArrayBuffer(44 + samples.length * 2)
    const view = new DataView(buffer)
    const write = (offset2, text) => {
      for (let index = 0; index < text.length; index += 1) view.setUint8(offset2 + index, text.charCodeAt(index))
    }
    write(0, 'RIFF')
    view.setUint32(4, 36 + samples.length * 2, true)
    write(8, 'WAVE')
    write(12, 'fmt ')
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, sampleRate, true)
    view.setUint32(28, sampleRate * 2, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    write(36, 'data')
    view.setUint32(40, samples.length * 2, true)
    let offset = 44
    for (let index = 0; index < samples.length; index += 1) {
      const value = Math.max(-1, Math.min(1, samples[index]))
      view.setInt16(offset, value < 0 ? value * 32768 : value * 32767, true)
      offset += 2
    }
    return new Blob([view], { type: 'audio/wav' })
  }
  function audioForStt(samples, sourceRate) {
    return encodeWav(resampleLinear(samples, sourceRate, STT_SAMPLE_RATE), STT_SAMPLE_RATE)
  }

  // src/spoken.ts
  var HTML_COMMENT_SUMMARY = /<!--\s*say\s*:\s*([\s\S]*?)-->/i
  var TAG_SUMMARY = /<say>([\s\S]*?)<\/say>/i
  function extractSpokenSummary(content) {
    if (!content) return null
    const match = HTML_COMMENT_SUMMARY.exec(content) ?? TAG_SUMMARY.exec(content)
    if (!match) return null
    const summary = match[1].replace(/[ \t]+/g, ' ').trim()
    return summary.length > 0 ? summary : null
  }
  function stripSpokenSummary(content) {
    if (!content) return ''
    return content
      .replace(/<!--\s*say\s*:\s*[\s\S]*?-->/gi, '')
      .replace(/<say>[\s\S]*?<\/say>/gi, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }
  function splitSentences(text, maxLength = 220) {
    const normalized = text.replace(/\s+/g, ' ').trim()
    if (!normalized) return []
    const raw = normalized.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) ?? [normalized]
    const sentences = []
    for (const part of raw) {
      const sentence = part.trim()
      if (!sentence) continue
      if (sentence.length <= maxLength) {
        sentences.push(sentence)
        continue
      }
      let buffer = ''
      for (const word of sentence.split(' ')) {
        if (buffer.length + word.length + 1 > maxLength && buffer) {
          sentences.push(buffer.trim())
          buffer = word
        } else {
          buffer = buffer ? `${buffer} ${word}` : word
        }
      }
      if (buffer.trim()) sentences.push(buffer.trim())
    }
    return sentences
  }
  function splitParagraphs(text, maxLength = 600) {
    const blocks = text
      .split(/\n\s*\n/)
      .map((block) => block.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
    const paragraphs = []
    for (const block of blocks) {
      if (block.length <= maxLength) {
        paragraphs.push(block)
        continue
      }
      let current = ''
      for (const sentence of splitSentences(block, maxLength)) {
        if (current && current.length + sentence.length + 1 > maxLength) {
          paragraphs.push(current)
          current = sentence
        } else {
          current = current ? `${current} ${sentence}` : sentence
        }
      }
      if (current) paragraphs.push(current)
    }
    return paragraphs
  }
  var THINK_BLOCK = /<(think|thought|redacted_thinking|reasoning)>[\s\S]*?<\/\1>/gi
  var THOUGHT_SECTION = /(?:^|\n)#{0,6}\s*(pens[ée]e|thought|reasoning)\b[^\n]*\n[\s\S]*?(?=\n#{1,6}\s|$)/gi
  var FINAL_HEADING = /(?:^|\n)#{1,6}\s*(réponse finale|réponse|answer|final)\b/i
  function stripThought(content) {
    if (!content) return ''
    let text = content.replace(THINK_BLOCK, '')
    const finalAt = text.search(FINAL_HEADING)
    if (finalAt >= 0) {
      text = text.slice(finalAt).replace(/^\n?#{1,6}\s*(réponse finale|réponse|answer|final)\b[^\n]*/i, '')
    } else {
      text = text.replace(THOUGHT_SECTION, '\n')
    }
    return text
  }
  function frenchNumber(value, feminine) {
    const units = [
      'z\xE9ro',
      'un',
      'deux',
      'trois',
      'quatre',
      'cinq',
      'six',
      'sept',
      'huit',
      'neuf',
      'dix',
      'onze',
      'douze',
      'treize',
      'quatorze',
      'quinze',
      'seize',
    ]
    if (value === 1) return feminine ? 'une' : 'un'
    if (value < 17) return units[value] ?? String(value)
    if (value < 20) return `dix-${units[value - 10]}`
    if (value < 60) {
      const tens = ['vingt', 'trente', 'quarante', 'cinquante'][Math.floor(value / 10) - 2]
      const rest = value % 10
      if (rest === 0) return tens
      if (rest === 1) return `${tens}-et-${feminine ? 'une' : 'un'}`
      return `${tens}-${frenchNumber(rest, feminine)}`
    }
    return String(value)
  }
  function speakClockTime(hours, minutes) {
    const hour = ((hours % 24) + 24) % 24
    if (hour === 0 && minutes === 0) return 'minuit'
    if (hour === 12 && minutes === 0) return 'midi'
    const hourWord = hour === 0 ? 'z\xE9ro' : frenchNumber(hour, true)
    const hourUnit = hour === 1 ? 'heure' : 'heures'
    if (minutes === 0) return `${hourWord} ${hourUnit}`
    return `${hourWord} ${hourUnit} ${frenchNumber(minutes, true)}`
  }
  function normalizeSpokenTimes(text) {
    return text.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_match, hours, minutes) =>
      speakClockTime(Number(hours), Number(minutes)),
    )
  }
  function speechForReply(content, maxLines = 0) {
    const limited = (lines2) => (maxLines > 0 ? lines2.slice(0, maxLines) : lines2)
    const explicit = extractSpokenSummary(content)
    if (explicit) return limited(explicit.split('\n')).join('\n').trim()
    const cleaned = stripSpokenSummary(stripThought(content)).replace(/```[\s\S]*?```/g, '')
    const lines = cleaned
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !/^(builder|plan|build)\b/i.test(line))
      .filter((line) => !/builder\s*[·.•-]?\s*rappel/i.test(line))
      .filter((line) => !/system\s*prompt/i.test(line))
      .filter((line) => !line.startsWith('```') && !/^\s*[-*+]\s+`/.test(line))
    return limited(lines).join('\n').trim()
  }
  return __toCommonJS(runtime_exports)
})()
