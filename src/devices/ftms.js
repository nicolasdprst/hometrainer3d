import { clamp } from '../math.js'
import { encodeFtmsRequestControl, encodeSimulation, viewOf } from './ble-protocols.js'

// 0x2AD9 est transactionnel. L'accusé de réception GATT de l'écriture
// ne vaut pas autorisation. Seule l'indication 80 <opcode> 01 fait foi.
export class FtmsControl {
  constructor(point, notify, { interval = 850, timeout = 3500 } = {}) {
    this.point = point
    this.notify = notify
    this.interval = interval
    this.timeout = timeout
    this.state = 'ready'
    this.last = null
    this.target = null
    this.nextAt = 0
    this.receive = event => {
      const data = viewOf(event.target.value)
      if (!this.pending || data.byteLength < 3 || data.getUint8(0) !== 0x80) return
      if (data.getUint8(1) === this.pending.opcode) this.pending.answer(data.getUint8(2))
    }
    point.addEventListener('characteristicvaluechanged', this.receive)
  }

  status(state) {
    this.state = state
    this.notify?.()
  }

  write(bytes) {
    let written = false, response = null
    const point = this.point
    return new Promise((resolve, reject) => {
      const finish = (err, code) => {
        if (this.pending !== pending) return
        clearTimeout(timer)
        this.pending = null
        if (err) reject(err)
        else resolve(code)
      }
      const check = () => { if (written && response !== null) finish(null, response) }
      const pending = {
        opcode: bytes[0],
        answer(code) { response = code; check() },
        abort: () => finish(new Error('Contrôle interrompu')),
      }
      const timer = setTimeout(() => finish(new Error('Indication FTMS absente')), this.timeout)
      this.pending = pending
      try {
        const sent = point.writeValueWithResponse
          ? point.writeValueWithResponse(bytes)
          : point.writeValue(bytes)
        Promise.resolve(sent).then(() => { written = true; check() }, finish)
      } catch (error) {
        finish(error)
      }
    })
  }

  setGrade(grade, intensity) {
    if (!Number.isFinite(grade) || !Number.isFinite(intensity)) return
    this.target = Math.round(grade * clamp(intensity, 0, 100)) / 100
    this.flush()
  }

  // Revenir au plat en cas de pause, de perte de mesures ou de fin de sortie.
  neutral() {
    this.target = null
    clearTimeout(this.timer)
    this.timer = null
    this.flush()
  }

  async flush() {
    if (this.busy || this.timer || this.state === 'closed' || this.state === 'unavailable') return
    if (this.target === null && (this.last === null || this.last === 0)) return
    if (this.target !== null && this.last === this.target) return
    const wait = this.nextAt - performance.now()
    if (wait > 0 && this.target !== null) {
      this.timer = setTimeout(() => { this.timer = null; this.flush() }, wait)
      return
    }
    this.busy = true
    try {
      if (this.state === 'ready') {
        this.status('requesting')
        const result = await this.write(encodeFtmsRequestControl())
        if (result !== 1) throw new Error('Contrôle refusé')
        if (this.state !== 'requesting') return
        this.status('granted')
      }
      if (this.target === null && this.last === null) return
      const grade = this.target ?? 0
      const result = await this.write(encodeSimulation(grade))
      if (result !== 1) throw new Error('Simulation refusée')
      if (this.state === 'closed' || this.state === 'unavailable') return
      this.last = grade
      this.nextAt = performance.now() + this.interval
      if (this.state !== 'active') this.status('active')
    } catch {
      this.lost()
    } finally {
      this.busy = false
      this.flush()
    }
  }

  lost() {
    if (this.state === 'closed' || this.state === 'unavailable') return
    clearTimeout(this.timer)
    this.pending?.abort()
    this.status('unavailable')
  }

  dispose() {
    clearTimeout(this.timer)
    this.state = 'closed'
    this.pending?.abort()
    this.point.removeEventListener('characteristicvaluechanged', this.receive)
  }
}
