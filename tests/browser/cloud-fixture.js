// Double HTTP strict du contrat Hometraine. Aucune connexion au vrai compte.
const owner = '10000000-0000-4000-8000-000000000001'
const profile = '20000000-0000-4000-8000-000000000001'
const sessionId = '30000000-0000-4000-8000-000000000001'
const record = {
  owner_id: owner, profile_id: profile, activity_type: 'cycling',
  id: sessionId, started_at: '2025-11-02T03:04:05.000Z', duration_seconds: 90,
  distance_meters: 740, avg_power_watts: 185, max_power_watts: 330,
  avg_cadence_rpm: 84, max_cadence_rpm: 103, avg_speed_kmh: 29.6, max_speed_kmh: 35.6,
  avg_heart_rate_bpm: 136, max_heart_rate_bpm: 155, energy_kcal: 25, total_work_kj: 16.65,
  calories_source: 'measured', avg_resistance_level: 5.2, max_resistance_level: 8,
  ftp_at_session_watts: 235, workout_name: 'Endurance <matin> & soirée',
  reliable_data_seconds: 86, active_duration_seconds: 90,
}
const time = Array.from({ length: 90 }, (_, i) => i + 1)
const detail = {
  time,
  watts: time.map(t => t === 42 ? null : 150 + t % 80),
  cadence: time.map(t => 72 + t % 19), speed: time.map(t => 25 + t % 9),
  heartRate: time.map(t => 126 + t % 23), distance: time.map(t => t * 8),
  resistance: time.map(t => Math.floor(t / 20) + 3),
}

export async function mockCloud(page) {
  const mock = {
    owner, profile, sessionId,
    profiles: [
      { id: profile, owner_id: owner, display_name: 'Léa', ftp_watts: 250 },
      { id: '20000000-0000-4000-8000-000000000002', owner_id: owner, display_name: 'Noé', ftp_watts: null },
    ],
    rows: [
      { ...record },
      { ...record, id: '30000000-0000-4000-8000-000000000002', started_at: '2025-10-12T10:12:34Z',
        activity_type: 'elliptical', workout_name: null },
      { ...record, id: '30000000-0000-4000-8000-000000000003', started_at: '2025-10-02T04:12:34Z',
        avg_power_watts: 155, workout_name: 'Sortie du jeudi' },
    ],
    series: new Map([[sessionId, detail]]),
    calls: [], unexpected: [],
  }
  await page.route('https://*.supabase.co/**', async route => {
    const req = route.request()
    const { pathname, searchParams } = new URL(req.url())
    const method = req.method()
    const json = (object, status = 200) => route.fulfill({ json: object, status })
    const empty = () => route.fulfill({ status: 204 })
    const fail = () => {
      mock.unexpected.push(method + ' ' + pathname)
      return json({ message: 'Requête imprévue' }, 400)
    }
    if (method === 'OPTIONS') return empty()
    if (pathname === '/auth/v1/token' && method === 'POST') {
      if (req.postDataJSON().password === 'invalide') return json({ message: 'Refus' }, 400)
      return json({
        access_token: 'jeton.fictif.local', refresh_token: 'renouvellement',
        token_type: 'bearer', expires_in: 3600, user: { id: owner, email: 'lea@example.test' },
      })
    }
    if (pathname === '/auth/v1/logout' && method === 'POST') return empty()
    if (req.headers().authorization !== 'Bearer jeton.fictif.local') return fail()
    const table = pathname.split('/').at(-1)
    const body = req.postDataJSON()
    const field = name => searchParams.get(name)?.slice(3)
    const single = req.headers().accept?.includes('vnd.pgrst.object')
    const result = items => json(single ? items[0] : items)
    mock.calls.push({ table, method, body, prefer: req.headers().prefer })
    if (method !== 'POST' && field('owner_id') !== owner) return fail()
    if (table === 'profiles') {
      if (method === 'GET') return json(mock.profiles)
      if (method === 'PATCH') {
        const p = mock.profiles.find(p => p.id === field('id'))
        return result([Object.assign(p, body)])
      }
      if (method === 'POST') {
        mock.profiles.push({ ...body, id: '20000000-0000-4000-8000-000000000003' })
        return result([mock.profiles.at(-1)])
      }
    }
    if (method !== 'POST' && !mock.profiles.some(p => p.id === field('profile_id'))) return fail()
    if (table === 'sessions') {
      if (method === 'GET') return json(mock.rows.filter(r => r.profile_id === field('profile_id')))
      if (method === 'POST') {
        if (!mock.rows.some(r => r.id === body.id)) mock.rows.push(body)
        return empty()
      }
      const row = mock.rows.find(r => r.id === field('id') && r.profile_id === field('profile_id'))
      if (!row) return json([])
      if (method === 'PATCH') {
        Object.assign(row, body)
        return result([{ id: row.id }])
      }
      if (method === 'DELETE') {
        mock.rows.splice(mock.rows.indexOf(row), 1)
        mock.series.delete(row.id)
        return result([{ id: row.id }])
      }
    }
    if (table === 'session_data') {
      if (method === 'GET') {
        const data = mock.series.get(field('session_id'))
        return result(data ? [{ data }] : [])
      }
      if (method === 'POST') {
        if (mock.failSeries) return json({ message: 'Écriture temporairement interrompue' }, 400)
        mock.series.set(body.session_id, body.data)
        return empty()
      }
    }
    return fail()
  })
  return mock
}
