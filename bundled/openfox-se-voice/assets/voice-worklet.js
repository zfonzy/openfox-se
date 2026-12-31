'use strict'
;(() => {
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

  // src/browser/voice-worklet.ts
  var VoiceCaptureProcessor = class extends AudioWorkletProcessor {
    buffer = new Float32Array(Math.max(128, Math.round(sampleRate / 50)))
    offset = 0
    frameStart = 0
    enabled = true
    canceller = new EchoCanceller()
    constructor() {
      super()
      this.port.onmessage = (event) => {
        const data = event.data
        if (data.type === 'reference') {
          this.canceller.setReference(data)
        } else if (data.type === 'clear-reference') {
          this.canceller.clearReference(data.id)
        } else if (data.type === 'enabled') {
          this.enabled = data.value !== false
          this.offset = 0
        } else if (data.type === 'reset') {
          this.offset = 0
          this.canceller.clearReference()
        }
      }
    }
    process(inputs, outputs) {
      for (const output of outputs) {
        for (const channel of output) channel.fill(0)
      }
      const input = inputs[0]?.[0]
      if (!this.enabled || !input) return true
      for (let index = 0; index < input.length; index += 1) {
        if (this.offset === 0) this.frameStart = currentTime * 1e3
        this.buffer[this.offset] = input[index]
        this.offset += 1
        if (this.offset < this.buffer.length) continue
        const result = this.canceller.process(
          this.buffer,
          this.frameStart / 1e3 + this.buffer.length / sampleRate,
          sampleRate,
        )
        const samples = result.samples
        this.port.postMessage(
          {
            type: 'audio',
            samples,
            rms: result.rms,
            rawRms: result.rawRms,
            correlation: result.correlation,
            residualRatio: result.residualRatio,
            referenceActive: result.referenceActive,
            at: this.frameStart,
          },
          [samples.buffer],
        )
        this.offset = 0
      }
      return true
    }
  }
  registerProcessor('openfox-se-voice-capture', VoiceCaptureProcessor)
})()
