// 🎒 Quién lleva y recoge a los hijos: lo que dicen los avisos.
// OJO: se ejecuta en el SERVIDOR (funciones de Vercel), nunca en el móvil.
import type { SupabaseClient } from '@supabase/supabase-js'
import { enviar, type Aviso } from './avisos.js'
import { movilesDe } from './notas.js'
import { ahoraEn, paisDelHogar, type Pais } from './pais.js'

// Lo que da aviso_del_dia: lo que cada hijo tiene que llevar («lleva») y los
// viajes de hoy que son de quien lo recibe (mio) o están sin decidir.
export type CosaDelCole =
  | { que: 'lleva'; hijo: string; nombre: string; cosas: string }
  | { que: 'llevar' | 'recoger'; hora: string; hijo: string; nombre: string; mio: boolean }

const juntar = (nombres: string[]) => (nombres.length < 2 ? (nombres[0] ?? '') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`)

// En Argentina no se dice «recoger»: se va a «buscar».
const verbo = (que: 'llevar' | 'recoger', ar: boolean) => (que === 'llevar' ? 'llevar' : ar ? 'buscar' : 'recoger')
const seDice = (que: 'llevar' | 'recoger', ar: boolean) => (que === 'llevar' ? 'lleva' : ar ? 'busca' : 'recoge')

// «🎒 9:00 llevar a Lea y Nil (Cole)», «❗ 17:00 ¿quién recoge a Nil?»,
// «🎽 Lea lleva: bañador». Los hermanos que van a lo mismo, juntos.
export function lineasDelCole(cole: CosaDelCole[], pais: Pais): string[] {
  const ar = pais === 'AR'
  const grupos = new Map<string, { hijos: string[]; texto: (hijos: string) => string }>()
  for (const c of cole) {
    const clave = c.que === 'lleva' ? `lleva|${c.hijo}|${c.cosas}` : `${c.que}|${c.hora}|${c.nombre}|${c.mio}`
    const texto = (hijos: string) => {
      if (c.que === 'lleva') return `🎽 ${hijos} lleva: ${c.cosas}`
      return c.mio ? `🎒 ${c.hora} ${verbo(c.que, ar)} a ${hijos} (${c.nombre})` : `❗ ${c.hora} ¿quién ${seDice(c.que, ar)} a ${hijos}?`
    }
    const grupo = grupos.get(clave) ?? { hijos: [], texto }
    if (!grupo.hijos.includes(c.hijo)) grupo.hijos.push(c.hijo)
    grupos.set(clave, grupo)
  }
  return [...grupos.values()].map((g) => g.texto(juntar(g.hijos)))
}

// «🎒 Llevar y recoger: te toca 4 veces · faltan 6 por decidir»
export function lineaDeLaSemana(tuyos: number, sinDecidir: number, pais: Pais): string | null {
  if (tuyos + sinDecidir === 0) return null
  const partes = [
    tuyos > 0 && `te toca ${tuyos === 1 ? '1 vez' : `${tuyos} veces`}`,
    sinDecidir > 0 && (sinDecidir === 1 ? 'falta 1 por decidir' : `faltan ${sinDecidir} por decidir`),
  ].filter(Boolean)
  return `🎒 Llevar y ${verbo('recoger', pais === 'AR')}: ${partes.join(' · ')}`
}

// ---------------------------------------------------------------------
// El aviso cuando alguien cambia quién va hoy (o mañana)
// ---------------------------------------------------------------------

export type CambioDeTrayecto = {
  hogar_id: string
  de_hoy: boolean
  momento: 'llevar' | 'recoger'
  hora: string
  hijo: string
  nombre: string
  miembro_id: string | null
  otra: string | null
  antes: string | null
}

type Persona = { id: string; user_id: string; nombre_visible: string }

// Lo que le importa a esa persona: lo que ahora le toca y lo que ya no.
export function avisoDelCambio(cambios: CambioDeTrayecto[], para: Persona, gente: Persona[], quien: string, pais: Pais): Aviso | null {
  const ar = pais === 'AR'
  const lineas = cambios.flatMap((c) => {
    const cuando = `${c.de_hoy ? 'Hoy' : 'Mañana'} ${c.hora}`
    const haces = c.momento === 'llevar' ? (ar ? 'llevás vos' : 'llevas tú') : ar ? 'buscás vos' : 'recoges tú'
    if (c.miembro_id === para.id) return [`${cuando}: ${haces} a ${c.hijo} (${c.nombre})`]
    if (c.antes !== para.id) return []
    const va = c.otra ?? gente.find((m) => m.id === c.miembro_id)?.nombre_visible
    return [`${cuando}: ya no ${haces} a ${c.hijo} (${va ? `va ${va}` : 'falta decidir quién va'})`]
  })
  if (lineas.length === 0) return null
  return { title: `🎒 ${quien} ha cambiado quién va`, body: lineas.join('\n'), url: '/#/recogidas', tag: `cole-${Date.now()}` }
}

// Avisa a las personas de casa a las que afecta lo que «quien» acaba de
// cambiar. La base de datos dice qué es y lo apunta antes de mandar nada.
export async function avisarDeTrayectos(supabase: SupabaseClient, quien: string): Promise<{ avisados: number; error: boolean }> {
  const { data, error } = await supabase.rpc('trayectos_por_avisar', { quien })
  if (error) {
    console.error('Recogidas: no se pudieron leer los cambios', error.code)
    return { avisados: 0, error: true }
  }
  const cambios = (data ?? []) as CambioDeTrayecto[]
  if (cambios.length === 0) return { avisados: 0, error: false }
  const hogar = cambios[0].hogar_id
  const [{ data: filas }, pais] = await Promise.all([
    supabase.from('miembros').select('id, user_id, nombre_visible').eq('hogar_id', hogar),
    paisDelHogar(supabase, hogar),
  ])
  const gente = (filas ?? []) as Persona[]
  const autora = gente.find((m) => m.user_id === quien)?.nombre_visible ?? 'Alguien de casa'
  let avisados = 0
  for (const para of gente) {
    if (para.user_id === quien) continue
    const aviso = avisoDelCambio(cambios, para, gente, autora, pais)
    if (!aviso) continue
    for (const movil of await movilesDe(supabase, [para.user_id], ahoraEn(pais).dia)) {
      const resultado = await enviar(movil, aviso)
      if (resultado === 'ok') avisados++
      if (resultado === 'borrar') await supabase.from('avisos_push').delete().eq('id', movil.id)
    }
  }
  console.log('Recogidas avisadas', { cambios: cambios.length, avisados })
  return { avisados, error: false }
}
