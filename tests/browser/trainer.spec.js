import { expect, test } from '@playwright/test'

// Ce double fournit les trames et les indications de contrôle que l'émulateur
// GATT de Chrome ne permet pas de produire sur toutes ses versions.
test('sortie FTMS · trames, pente, coupure, reprise et retour au plat', async ({ page }) => {
  const events = []
  page.on('pageerror', e => events.push(e.message))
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
  await page.goto('/')
  const tap = id => page.locator('[data-action="' + id + '"]').first().tap()
  await tap('sensors')
  await page.locator('#pair').tap()
  await expect(page.locator('.device-value')).toContainText('245 W')
  await page.locator('dialog .primary').tap()
  await expect(page.locator('.demo')).toHaveAttribute('aria-checked', 'false')
  await tap('choose')
  await page.locator('[data-circuit="alpine"]').tap()
  await tap('group')
  await tap('start')
  const watts = page.locator('[data-value=power]')
  await expect(watts).toHaveText('245')
  await expect(page.locator('[data-value=cadence]')).toHaveText('88')
  await expect(page.locator('[data-value=heartRate]')).toHaveText('141')
  await expect(page.locator('#demoW')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => window.commands.length)).toBeGreaterThanOrEqual(2)
  const initial = await page.evaluate(() => window.commands.slice(0, 2))
  expect(initial[0]).toEqual([0])
  expect(initial[1][0]).toBe(17)
  expect(initial[1][3] + 256 * initial[1][4]).toBeGreaterThan(0)
  const clock = page.locator('[data-value=time]')
  await expect(clock).not.toHaveText('00:00')
  await page.evaluate(() => window.drop())
  await expect(watts).toHaveText('—')
  await expect(page.locator('.race-message')).toBeVisible()
  const elapsed = await clock.textContent()
  const position = await page.locator('.profile-marker').getAttribute('transform')
  await page.waitForTimeout(1450)
  await expect(clock).toHaveText(elapsed)
  await expect(page.locator('.profile-marker')).toHaveAttribute('transform', position)
  await page.evaluate(() => { window.watts = 214; window.reconnect = false })
  await expect(watts).toHaveText('214')
  await expect(clock).not.toHaveText(elapsed)
  expect(await page.evaluate(() => window.commands.filter(c => c[0] === 0))).toHaveLength(2)
  await tap('pause')
  await expect.poll(() => page.evaluate(() => window.commands.at(-1))).toEqual([17, 0, 0, 0, 0, 40, 32])
  await page.getByText('Quitter la sortie', { exact: true }).tap()
  await page.locator('dialog .destructive').tap()
  await expect(page.locator('.metric').nth(3)).toContainText('245W')
  expect(events).toEqual([])
})
