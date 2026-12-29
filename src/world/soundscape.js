import { clamp } from '../math.js'
import { crowdDensity } from './crowd.js'

function createNoiseBuffers(ctx) {
  const length = ctx.sampleRate * 3
  const brown = ctx.createBuffer(1, length, ctx.sampleRate)
  const pink = ctx.createBuffer(1, length, ctx.sampleRate)
  const bData = brown.getChannelData(0)
  const pData = pink.getChannelData(0)

  let lastOut = 0
  let b0 = 0, b1 = 0, b2 = 0
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1
    lastOut = (lastOut + 0.02 * white) / 1.02
    bData[i] = clamp(lastOut * 3.2, -1, 1)

    b0 = 0.997 * b0 + white * 0.029
    b1 = 0.985 * b1 + white * 0.032
    b2 = 0.950 * b2 + white * 0.048
    pData[i] = clamp((b0 + b1 + b2 + white * 0.1) * 1.4, -1, 1)
  }
  return { brown, pink }
}

export class Soundscape {
  constructor(enabled = true) {
    this.enabled = enabled
    this.paused = false
    this.ctx = null
    this.nextBirdAt = 0
    this.nextBellAt = 0
    this.nextClapAt = 0
    this.nextClickAt = 0
    this.lastStepIndex = null
    this.lastCountdownSec = null
  }

  init() {
    if (this.ctx || !this.enabled) return
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!AudioCtx) return
    try {
      const ctx = new AudioCtx()
      const master = ctx.createGain()
      master.gain.value = 0.5
      master.connect(ctx.destination)

      const { brown, pink } = createNoiseBuffers(ctx)
      this.pinkBuffer = pink

      const makeLoop = (buffer, type, freq, q = 0.7) => {
        const src = ctx.createBufferSource()
        src.buffer = buffer
        src.loop = true
        const filter = ctx.createBiquadFilter()
        filter.type = type
        filter.frequency.value = freq
        filter.Q.value = q
        const gain = ctx.createGain()
        gain.gain.value = 0
        src.connect(filter).connect(gain).connect(master)
        src.start()
        return { filter, gain }
      }

      // Route : ronronnement grave et doux (bruit brun filtré)
      this.road = makeLoop(brown, 'lowpass', 220, 0.5)
      // Vent : souffle léger et large bande
      this.wind = makeLoop(pink, 'bandpass', 420, 0.45)

      // Foule : rumeur chaude bas-médium modulée doucement par LFO
      const crowdSrc = ctx.createBufferSource()
      crowdSrc.buffer = pink
      crowdSrc.loop = true
      const crowdLow = ctx.createBiquadFilter()
      crowdLow.type = 'lowpass'
      crowdLow.frequency.value = 950
      const crowdMid = ctx.createBiquadFilter()
      crowdMid.type = 'bandpass'
      crowdMid.frequency.value = 380
      crowdMid.Q.value = 0.55
      const crowdGain = ctx.createGain()
      crowdGain.gain.value = 0
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.frequency.value = 0.28
      lfoGain.gain.value = 0.025
      lfo.connect(lfoGain).connect(crowdGain.gain)
      crowdSrc.connect(crowdLow).connect(crowdMid).connect(crowdGain).connect(master)
      crowdSrc.start()
      lfo.start()

      this.ctx = ctx
      this.master = master
      this.crowd = { gain: crowdGain }
    } catch {
      this.ctx = null
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled)
    if (!this.enabled) {
      this.silence()
      if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {})
    } else if (!this.paused) {
      this.resume()
    }
  }

  silence() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    for (const node of [this.road, this.wind, this.crowd]) {
      node?.gain.gain.setTargetAtTime(0, t, 0.08)
    }
  }

  pause() {
    this.paused = true
    this.silence()
    if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {})
  }

  resume() {
    this.paused = false
    if (!this.enabled) return
    this.init()
    if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => {})
  }

  playBird(now) {
    if (!this.ctx || this.ctx.state !== 'running') return
    const notes = 2 + Math.floor(Math.random() * 2)
    const base = 2200 + Math.random() * 1400
    const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null
    if (pan) {
      pan.pan.value = Math.random() * 1.3 - 0.65
      pan.connect(this.master)
    }
    const dest = pan ?? this.master
    for (let i = 0; i < notes; i++) {
      const start = this.ctx.currentTime + i * (0.11 + Math.random() * 0.06)
      const dur = 0.065 + Math.random() * 0.045
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'sine'
      const f0 = base + (Math.random() - 0.5) * 450
      osc.frequency.setValueAtTime(f0, start)
      osc.frequency.exponentialRampToValueAtTime(f0 * (1.12 + Math.random() * 0.16), start + dur)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.022, start + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur)
      osc.connect(gain).connect(dest)
      osc.start(start)
      osc.stop(start + dur + 0.01)
    }
    this.nextBirdAt = now + 3200 + Math.random() * 5200
  }

  playClaps(now, density) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.pinkBuffer) return
    const count = 2 + Math.floor(Math.random() * 4)
    for (let i = 0; i < count; i++) {
      const t = this.ctx.currentTime + i * (0.07 + Math.random() * 0.08)
      const src = this.ctx.createBufferSource()
      src.buffer = this.pinkBuffer
      const filter = this.ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 1100 + Math.random() * 900
      filter.Q.value = 1.4
      const gain = this.ctx.createGain()
      const amp = (0.018 + Math.random() * 0.022) * density
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(amp, t + 0.004)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042)
      const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null
      if (pan) {
        pan.pan.value = Math.random() * 1.4 - 0.7
        src.connect(filter).connect(gain).connect(pan).connect(this.master)
      } else {
        src.connect(filter).connect(gain).connect(this.master)
      }
      src.start(t, Math.random() * 2, 0.05)
    }
    this.nextClapAt = now + 320 + Math.random() * 550
  }

  playBell(now) {
    if (!this.ctx || this.ctx.state !== 'running') return
    const t = this.ctx.currentTime
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1600
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.001, t)
    gain.gain.exponentialRampToValueAtTime(0.026, t + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3)
    filter.connect(gain).connect(this.master)
    for (const freq of [460 + Math.random() * 30, 690 + Math.random() * 40]) {
      const osc = this.ctx.createOscillator()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, t)
      osc.connect(filter)
      osc.start(t)
      osc.stop(t + 0.32)
    }
    this.nextBellAt = now + 1800 + Math.random() * 2800
  }

  playFreewheel(now, speed) {
    if (!this.ctx || this.ctx.state !== 'running') return
    const t = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1450 + Math.random() * 200, t)
    gain.gain.setValueAtTime(0.007, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.014)
    osc.connect(gain).connect(this.master)
    osc.start(t)
    osc.stop(t + 0.018)
    this.nextClickAt = now + clamp(240 / Math.max(3, speed), 50, 140)
  }

  playCountdownPip(isChange = false) {
    if (!this.ctx || this.ctx.state !== 'running') return
    const notes = isChange ? [660, 880] : [587]
    notes.forEach((freq, i) => {
      const t = this.ctx.currentTime + i * 0.11
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, t)
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(isChange ? 0.12 : 0.075, t + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (isChange ? 0.22 : 0.11))
      osc.connect(gain).connect(this.master)
      osc.start(t)
      osc.stop(t + 0.25)
    })
  }

  updateWorkoutCountdown(progress) {
    if (!progress) {
      this.lastStepIndex = null
      this.lastCountdownSec = null
      return
    }
    if (this.lastStepIndex !== null && progress.index !== this.lastStepIndex) {
      this.playCountdownPip(true)
      this.lastCountdownSec = null
    }
    this.lastStepIndex = progress.index
    if (!progress.finished && progress.hasNext && progress.stepRemaining <= 5.2 && progress.stepRemaining > 0.2) {
      const sec = Math.ceil(progress.stepRemaining)
      if (sec <= 5 && sec >= 1 && sec !== this.lastCountdownSec) {
        this.lastCountdownSec = sec
        this.playCountdownPip(false)
      }
    } else if (progress.stepRemaining > 5.5) {
      this.lastCountdownSec = null
    }
  }

  update(ride, now, workoutState = null) {
    if (!this.enabled || this.paused || !ride) return
    if (!this.ctx) this.init()
    if (!this.ctx || this.ctx.state !== 'running') return

    try {
      const { rider, route, climate } = ride
      const speed = Number.isFinite(rider.speed) ? rider.speed : 0
      const t = this.ctx.currentTime

      const roadGain = clamp(speed / 14, 0, 1) * 0.11
      this.road.filter.frequency.setTargetAtTime(150 + speed * 14, t, 0.15)
      this.road.gain.gain.setTargetAtTime(roadGain, t, 0.15)

      const windGain = (clamp((speed - 3) / 16, 0, 1) ** 1.4) * 0.065
      this.wind.filter.frequency.setTargetAtTime(320 + speed * 20, t, 0.15)
      this.wind.gain.gain.setTargetAtTime(windGain, t, 0.15)

      if (rider.watts <= 0 && speed > 3.5 && now >= this.nextClickAt) {
        this.playFreewheel(now, speed)
      }

      const density = crowdDensity(route, rider.distance)
      this.crowd.gain.gain.setTargetAtTime(density * 0.085, t, 0.25)

      const quietWeather = climate.description === 'rain' || climate.description === 'snow' || climate.hour < 5.5 || climate.hour > 20.5
      if (!quietWeather && (route.id !== 'alpine' || rider.road.y < 1400) && now >= this.nextBirdAt) {
        this.playBird(now)
      }
      if (density > 0.25 && now >= this.nextClapAt) this.playClaps(now, density)
      if (density > 0.45 && now >= this.nextBellAt) this.playBell(now)

      this.updateWorkoutCountdown(workoutState)
    } catch { /* Audio non bloquant. */ }
  }

  dispose() {
    this.silence()
    if (this.ctx) {
      void this.ctx.close().catch(() => {})
      this.ctx = null
    }
  }
}
