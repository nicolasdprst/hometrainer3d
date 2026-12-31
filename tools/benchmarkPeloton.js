import { circuits } from '../src/simulation/circuits.js'
import { DemoSource, Ride, TICK } from '../src/simulation/ride.js'

for (const populationSize of [30, 60, 96, 100, 150]) {
  const ride = new Ride(circuits[0], { body: 75, bike: 9, populationSize }, new DemoSource(220))
  ride.advance(10)
  const start = performance.now()
  ride.advance(60)
  const ms = (performance.now() - start) * TICK / 60
  console.log(`${ride.bots.length} bots  ${ms.toFixed(3)} ms/pas`)
}
