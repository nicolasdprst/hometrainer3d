// Ce double fournit les trames et les indications de contrôle que l'émulateur
// GATT de Chrome ne permet pas de produire sur toutes ses versions.
export async function connectTrainer(page) {
  await page.addInitScript(() => {
    class Port extends EventTarget {
      async startNotifications() {}
      async readValue() { return new DataView(Uint8Array.of(0, 0, 0, 0, 0, 32, 0, 0).buffer) }
      async writeValueWithResponse(bytes) {
        window.commands.push([...bytes])
        setTimeout(() => this.emit([0x80, bytes[0], 1]), 20)
      }
      emit(bytes) {
        this.value = new DataView(Uint8Array.from(bytes).buffer)
        this.dispatchEvent(new Event('characteristicvaluechanged'))
      }
    }
    const data = new Port(), point = new Port()
    const ports = { 0x2ad2: data, 0x2acc: new Port(), 0x2ad9: point }
    const device = Object.assign(new EventTarget(), { id: 'test-ht', name: 'Vélo simulé' })
    let timer
    window.commands = []
    window.watts = 245
    window.drop = () => device.gatt.disconnect()
    window.reconnect = false
    device.gatt = {
      connected: false,
      async connect() {
        this.connected = true
        timer = setInterval(() => {
          if (!window.reconnect) data.emit([0x44, 2, 0, 9, 176, 0, window.watts, 0, 141])
        }, 120)
        return this
      },
      disconnect() {
        clearInterval(timer)
        this.connected = false
        window.reconnect = true
        device.dispatchEvent(new Event('gattserverdisconnected'))
      },
      async getPrimaryService(id) {
        if (id !== 0x1826) throw Error()
        return {
          async getCharacteristic(id) {
            if (!ports[id]) throw Error()
            return ports[id]
          },
        }
      },
    }
    Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => device } })
  })
}
