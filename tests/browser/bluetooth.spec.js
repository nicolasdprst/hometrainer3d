import { test, expect } from '@playwright/test'

const uuid = n => '0000' + n.toString(16).padStart(4, '0') + '-0000-1000-8000-00805f9b34fb'
const address = '01:02:03:04:05:06'
const name = 'VeloSim Test GATT'
const watchAddress = '06:05:04:03:02:01'
const watchName = 'COROS GPS500'

test('Web Bluetooth de Chrome · sélection, découverte, abonnement et reconnexion GATT', async ({ page, browser }) => {
  const cdp = await page.context().newCDPSession(page)
  const central = await browser.newBrowserCDPSession()
  const ble = (method, params) => central.send('BluetoothEmulation.' + method, params)
  const subscriptions = []
  const connections = []
  await cdp.send('DeviceAccess.enable')
  await ble('enable', { state: 'powered-on', leSupported: true })
  const knownServiceUuids = [uuid(0x1826), uuid(0x180d), uuid(0x1818), uuid(0x1816)]
  await ble('simulatePreconnectedPeripheral', { address, name, manufacturerData: [], knownServiceUuids })
  async function exposeServices() {
    for (const [service, chars] of [
      [0x1826, [0x2ad2, 0x2acc, 0x2ad9, 0x2ada]],
      [0x180d, [0x2a37]], [0x1818, [0x2a63]], [0x1816, [0x2a5b]],
    ]) {
      const { serviceId } = await ble('addService', { address, serviceUuid: uuid(service) })
      for (const char of chars) {
        const properties = char === 0x2ad9 ? { indicate: true, write: true }
          : char === 0x2acc ? { read: true } : { notify: true }
        const { characteristicId } = await ble('addCharacteristic', { serviceId, characteristicUuid: uuid(char), properties })
        if (char !== 0x2acc) await ble('addDescriptor', { characteristicId, descriptorUuid: uuid(0x2902) })
      }
    }
  }
  await exposeServices()
  let targetAddress = address
  const selected = new Set()
  cdp.on('DeviceAccess.deviceRequestPrompted', async ({ id, devices }) => {
    const device = devices.find(item => item.id === targetAddress)
    if (!device || selected.has(id)) return
    selected.add(id)
    await cdp.send('DeviceAccess.selectPrompt', { id, deviceId: device.id })
  })
  central.on('BluetoothEmulation.gattOperationReceived', async ({ type, address }) => {
    if (type === 'connection') connections.push(type)
    await ble('simulateGATTOperationResponse', { type, address, code: 0 })
  })
  central.on('BluetoothEmulation.characteristicOperationReceived', async ({ type, characteristicId }) => {
    if (type === 'subscribe-to-notifications') subscriptions.push(characteristicId)
    const data = type === 'read' ? Buffer.from([0, 0, 0, 0, 0, 32, 0, 0]).toString('base64') : undefined
    await ble('simulateCharacteristicOperationResponse', { type, characteristicId, code: 0, data })
  })
  await page.goto('/')
  await page.locator('[data-action="sensors"]').tap()
  await page.locator('#pair').tap()
  await expect(page.locator('.device')).toHaveAttribute('data-state', 'connected')
  await expect(page.locator('.device-kind')).toContainText('Pente disponible')
  expect(new Set(subscriptions).size).toBe(6)
  await ble('simulateGATTDisconnection', { address })
  // Chrome retire les services de la pile simulée à la déconnexion.
  await exposeServices()
  await expect.poll(() => connections.length).toBe(2)
  await expect(page.locator('.device')).toHaveAttribute('data-state', 'connected')
  expect(subscriptions.length).toBe(12)
  await page.locator('[data-remove]').tap()
  await expect(page.locator('.device')).toHaveCount(0)

  // Connexion d'une montre cardio via le bouton dédié
  await ble('simulatePreconnectedPeripheral', {
    address: watchAddress, name: watchName, manufacturerData: [], knownServiceUuids: [uuid(0x180d)],
  })
  const { serviceId: hrService } = await ble('addService', { address: watchAddress, serviceUuid: uuid(0x180d) })
  const { characteristicId: hrChar } = await ble('addCharacteristic', {
    serviceId: hrService, characteristicUuid: uuid(0x2a37), properties: { notify: true },
  })
  await ble('addDescriptor', { characteristicId: hrChar, descriptorUuid: uuid(0x2902) })
  targetAddress = watchAddress
  await page.locator('#pair-hr').tap()
  await expect(page.locator('.device')).toHaveAttribute('data-state', 'connected')
  await expect(page.locator('.device-kind')).toContainText('Cardio')

  await ble('disable')
})
