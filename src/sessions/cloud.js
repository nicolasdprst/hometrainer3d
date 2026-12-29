// Même projet, même authentification, mêmes tables que nicolasdprst/hometraine.
// La clé publiable identifie le projet. Les droits proviennent de la session
// Supabase de l'utilisateur et des politiques RLS du projet.
import { createClient } from '@supabase/supabase-js'

const url = 'https://vwdptlmmycpxobucctnj.supabase.co'
const publicKey = 'sb_publishable_dr8rEtZLflaLNXzlpUg4ww_xcfpzSoF'
const profileFields = 'id,owner_id,display_name,ftp_watts,avatar_color'
const sessionFields = [
  'id', 'owner_id', 'profile_id', 'activity_type', 'started_at', 'ended_at',
  'duration_seconds', 'active_duration_seconds', 'reliable_data_seconds', 'distance_meters',
  'avg_power_watts', 'max_power_watts', 'avg_speed_kmh', 'max_speed_kmh', 'avg_cadence_rpm',
  'max_cadence_rpm', 'total_work_kj', 'energy_kcal', 'calories_source',
  'avg_resistance_level', 'max_resistance_level', 'avg_heart_rate_bpm', 'max_heart_rate_bpm',
  'workout_id', 'workout_name', 'ftp_at_session_watts', 'feedback_rating', 'feedback_at',
].join(',')

async function read(query) {
  const { data, error } = await query
  if (error) throw error
  return data
}

async function timedFetch(input, init = {}) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  const timer = setTimeout(cancel, 20000)
  init.signal?.addEventListener('abort', cancel, { once: true })
  try {
    if (init.signal?.aborted) cancel()
    return await fetch(input, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
    init.signal?.removeEventListener('abort', cancel)
  }
}

export function cloudClient() {
  const client = createClient(url, publicKey, {
    auth: { storageKey: 'velosim.auth.v1', detectSessionInUrl: false },
    global: { fetch: timedFetch },
  })
  const table = name => client.from(name)
  const filter = (query, owner, profile) => query.eq('owner_id', owner).eq('profile_id', profile)
  return {
    auth: client.auth,
    profiles: owner => read(table('profiles').select(profileFields).eq('owner_id', owner)
      .eq('is_archived', false).order('created_at')),
    saveProfile(owner, id, name, ftp, changed) {
      const row = { display_name: name, updated_at: new Date().toISOString() }
      if (changed || !id) Object.assign(row, {
        ftp_watts: ftp, ftp_origin: ftp ? 'manual' : 'unknown',
        ftp_confidence: ftp ? 'manual' : 'unknown', ftp_pending_estimate: null,
      })
      const query = id ? table('profiles').update(row).eq('id', id).eq('owner_id', owner)
        : table('profiles').insert({ ...row, owner_id: owner, avatar_color: '#65c9f8' })
      return read(query.select(profileFields).single())
    },
    async history(owner, profile) {
      const sessions = []
      const size = 500
      while (true) {
        const batch = await read(filter(table('sessions').select(sessionFields), owner, profile)
          .order('started_at', { ascending: false }).order('id').range(sessions.length, sessions.length + size - 1))
        sessions.push(...batch)
        if (batch.length < size) return sessions
      }
    },
    async detail(owner, profile, id) {
      const row = await read(filter(table('session_data').select('data'), owner, profile).eq('session_id', id).maybeSingle())
      return row?.data ?? null
    },
    async upload(summary, data) {
      const { id, owner_id, profile_id } = summary
      if (!data?.time?.length || !owner_id || data.velosim?.demo) throw Error('Séance non synchronisable')
      // Les deux écritures sont idempotentes, y compris si la seconde
      // échoue après que le résumé a été reçu. Aucun envoi TCX automatique.
      const fields = Object.fromEntries(sessionFields.split(',').map(key => [key, summary[key]]))
      await read(table('sessions').upsert({ ...fields, email_auto_requested: false }, {
        onConflict: 'id', ignoreDuplicates: true,
      }))
      await read(table('session_data').upsert({ session_id: id, owner_id, profile_id, data }, {
        onConflict: 'session_id', ignoreDuplicates: true,
      }))
    },
    feedback({ id, owner_id, profile_id, feedback_at, feedback_rating }) {
      return read(filter(table('sessions').update({ feedback_at, feedback_rating }), owner_id, profile_id)
        .eq('id', id).select('id').single())
    },
    remove({ id, owner_id, profile_id }) {
      return read(filter(table('sessions').delete(), owner_id, profile_id).eq('id', id).select('id'))
    },
  }
}
