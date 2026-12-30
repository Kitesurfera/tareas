// 🌎 En qué país está cada hogar (hogares.pais) y qué cambia con él en el
// servidor: la hora, el dinero y lo que se le pide a TMDB.
import type { SupabaseClient } from '@supabase/supabase-js'

export type Pais = 'ES' | 'AR'
export const PAISES: readonly Pais[] = ['ES', 'AR']

export const ZONAS: Record<Pais, string> = { ES: 'Europe/Madrid', AR: 'America/Argentina/Buenos_Aires' }

export const leerPais = (valor: unknown): Pais => (valor === 'AR' ? 'AR' : 'ES')

// Fecha y hora de ahora en ese país (el servidor funciona en hora universal).
export function ahoraEn(pais: Pais, ahora = new Date()): { dia: string; hora: number } {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONAS[pais],
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ahora)
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? ''
  return { dia: `${valor('year')}-${valor('month')}-${valor('day')}`, hora: Number(valor('hour')) }
}

// «309,99 €» en España; «$ 15.000» en Argentina.
export const enDinero = (importe: number, pais: Pais): string =>
  pais === 'AR'
    ? `$ ${importe.toLocaleString('es-AR', { minimumFractionDigits: importe % 1 ? 2 : 0, maximumFractionDigits: 2 })}`
    : importe.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })

export async function paisDelHogar(supabase: SupabaseClient, hogarId: string): Promise<Pais> {
  const { data } = await supabase.from('hogares').select('pais').eq('id', hogarId).maybeSingle()
  return leerPais(data?.pais)
}

// El país de cada persona: el de su hogar o, si solo ayuda en casa de otra
// gente (acceso temporal), el de esa casa. Quien no salga, España.
export async function paisPorPersona(supabase: SupabaseClient, personas: string[]): Promise<Map<string, Pais>> {
  const porPersona = new Map<string, Pais>()
  if (personas.length === 0) return porPersona
  const [casas, ayudas] = await Promise.all([
    supabase.from('miembros').select('user_id, hogar_id').in('user_id', personas),
    supabase.from('accesos').select('user_id, hogar_id').in('user_id', personas).order('hasta', { ascending: true }),
  ])
  // Lo último manda: primero donde ayuda, después su propia casa.
  const filas = [...(ayudas.data ?? []), ...(casas.data ?? [])] as { user_id: string; hogar_id: string }[]
  const hogares = [...new Set(filas.map((f) => f.hogar_id))]
  if (hogares.length === 0) return porPersona
  const { data, error } = await supabase.from('hogares').select('id, pais').in('id', hogares)
  if (error) console.error('Países: no se pudieron leer, se usa la hora de España', error.code)
  const delHogar = new Map(((data ?? []) as { id: string; pais: unknown }[]).map((h) => [h.id, leerPais(h.pais)]))
  for (const f of filas) porPersona.set(f.user_id, delHogar.get(f.hogar_id) ?? 'ES')
  return porPersona
}

export const paisDe = async (supabase: SupabaseClient, userId: string): Promise<Pais> => (await paisPorPersona(supabase, [userId])).get(userId) ?? 'ES'
