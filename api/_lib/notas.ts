// 📝 El aviso al móvil cuando quien os ayuda (acceso temporal) deja una nota.
import type { SupabaseClient } from '@supabase/supabase-js'
import { enviar, type Aviso, type Movil } from './avisos.js'
import { AJUSTES_POR_DEFECTO, enPausa } from './horarios.js'
import { ahoraEn, paisDelHogar, type Pais } from './pais.js'

export type NotaPorAvisar = {
  id: string
  hogar_id: string
  autora: string
  tarea_titulo: string | null
  texto: string
  con_foto: boolean
}

export function avisoDeNota(nota: NotaPorAvisar, pais: Pais): Aviso {
  const texto = nota.texto.length > 160 ? `${nota.texto.slice(0, 157).trimEnd()}…` : nota.texto
  return {
    title: `${nota.con_foto ? '📷' : '📝'} ${nota.autora} ${pais === 'AR' ? 'les' : 'os'} ha dejado una nota`,
    body: nota.tarea_titulo ? `${texto}\n(${nota.tarea_titulo})` : texto,
    url: '/#/accesos',
    tag: `nota-${nota.id}`,
  }
}

// Los móviles de esas personas, sin los de quien tiene los avisos en pausa.
export async function movilesDe(supabase: SupabaseClient, personas: string[], dia: string): Promise<Movil[]> {
  const [{ data: ajustes }, { data: moviles }] = await Promise.all([
    supabase.from('ajustes_avisos').select('user_id, pausa_hasta').in('user_id', personas),
    supabase.from('avisos_push').select('id, user_id, endpoint, p256dh, auth').in('user_id', personas),
  ])
  const paradas = new Set(
    (ajustes ?? []).filter((a) => enPausa({ ...AJUSTES_POR_DEFECTO, pausa_hasta: a.pausa_hasta as string | null }, dia)).map((a) => a.user_id as string),
  )
  return ((moviles ?? []) as (Movil & { user_id: string })[]).filter((m) => !paradas.has(m.user_id))
}

// Avisa a la gente de la casa de las notas que «quien» acaba de dejar. La
// base de datos dice cuáles son y las apunta antes de mandar nada: así cada
// una avisa una sola vez. A quien tiene los avisos en pausa, no le llega.
export async function avisarDeNotas(supabase: SupabaseClient, quien: string): Promise<{ avisados: number; error: boolean }> {
  const { data, error } = await supabase.rpc('notas_por_avisar', { quien })
  if (error) {
    console.error('Notas: no se pudieron leer', error.code)
    return { avisados: 0, error: true }
  }
  const notas = (data ?? []) as NotaPorAvisar[]
  let avisados = 0
  for (const hogar of new Set(notas.map((n) => n.hogar_id))) {
    const { data: gente } = await supabase.from('miembros').select('user_id').eq('hogar_id', hogar)
    const personas = (gente ?? []).map((m) => m.user_id as string).filter((id) => id !== quien)
    if (personas.length === 0) continue
    const pais = await paisDelHogar(supabase, hogar)
    for (const movil of await movilesDe(supabase, personas, ahoraEn(pais).dia)) {
      for (const nota of notas.filter((n) => n.hogar_id === hogar)) {
        const resultado = await enviar(movil, avisoDeNota(nota, pais))
        if (resultado === 'ok') avisados++
        if (resultado === 'borrar') {
          await supabase.from('avisos_push').delete().eq('id', movil.id)
          break
        }
      }
    }
  }
  console.log('Notas avisadas', { notas: notas.length, avisados })
  return { avisados, error: false }
}
