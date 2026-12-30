import { useEffect, useState } from 'react'
import { mensajeDeError } from './errores'
import { hoyComoTexto, leerFecha, sumarDias } from './fechas'
import type { Hijo } from './hijos'
import { diasDeLaSemana, lunesDe } from './semana'
import { supabase } from './supabase'
import type { Miembro } from './tipos'
import { estaFuera, type Viaje } from './viajes'

// 🎒 El cole y las actividades de cada hijo (horarios_hijo), los días que no
// hay (dias_sin_clase) y quién lleva y quién recoge cada día (trayectos).
// Quién va se decide cada semana, en #/recogidas.

export type TipoHorario = 'cole' | 'actividad'
export type Momento = 'llevar' | 'recoger'

export type Horario = {
  id: string
  hijo_id: string
  tipo: TipoHorario
  nombre: string
  dias: number[] // 1 = lunes … 7 = domingo
  entra: string // «09:00:00»
  sale: string
  llevar_dias: number[]
  recoger_dias: number[]
  lugar: string | null
  lleva: string | null
  desde: string | null
  hasta: string | null
}

export type SinClase = { id: string; hijo_id: string; horario_id: string | null; desde: string; hasta: string; motivo: string | null }
export type Eleccion = { horario_id: string; fecha: string; momento: Momento; miembro_id: string | null; otra: string | null }
export type DatosCole = { horarios: Horario[]; sinClase: SinClase[]; elecciones: Eleccion[] }

const NADA: DatosCole = { horarios: [], sinClase: [], elecciones: [] }

export const DIBUJO_HORARIO: Record<TipoHorario, string> = { cole: '🏫', actividad: '⚽' }
export const DIAS_CORTOS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']
export const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']

export const diaDeLaSemana = (fecha: string) => ((leerFecha(fecha).getDay() + 6) % 7) + 1
// «09:00:00» → «9:00»
export const horaCorta = (hora: string) => hora.slice(0, 5).replace(/^0/, '')
export const enLista = (cosas: string[]) => (cosas.length < 2 ? (cosas[0] ?? '') : `${cosas.slice(0, -1).join(', ')} y ${cosas[cosas.length - 1]}`)

// «de lunes a viernes», «todos los días», «martes y jueves».
export function textoDias(dias: number[]): string {
  const orden = [...dias].sort((a, b) => a - b)
  if (orden.length === 7) return 'todos los días'
  const seguidos = orden.every((d, i) => i === 0 || d === orden[i - 1] + 1)
  if (orden.length > 2 && seguidos) return `de ${DIAS_LARGOS[orden[0] - 1]} a ${DIAS_LARGOS[orden[orden.length - 1] - 1]}`
  return enLista(orden.map((d) => DIAS_LARGOS[d - 1]))
}

// ---------------------------------------------------------------------
// Los datos
// ---------------------------------------------------------------------

const EVENTO = 'cole-cambiado'
export const avisarColeCambiado = () => window.dispatchEvent(new Event(EVENTO))

// null = cargando. Sin hijos no se pide nada. Se pone al día al volver a la
// app: la otra persona puede haber cambiado quién va.
export function useCole(hijos: Hijo[] | null | undefined): { datos: DatosCole | null; error: string | null } {
  const [cargados, setDatos] = useState<DatosCole | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  const hay = Boolean(hijos?.length)

  useEffect(() => {
    const alCambiar = () => setRecarga((n) => n + 1)
    const alVolver = () => document.visibilityState === 'visible' && alCambiar()
    window.addEventListener(EVENTO, alCambiar)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      window.removeEventListener(EVENTO, alCambiar)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [])

  useEffect(() => {
    if (!supabase || !hay) return
    let vigente = true
    // Desde hace dos semanas: hace falta la anterior para repetirla.
    const desde = sumarDias(lunesDe(hoyComoTexto()), -14)
    Promise.all([
      supabase.from('horarios_hijo').select('*').order('entra').order('nombre'),
      supabase.from('dias_sin_clase').select('*').gte('hasta', desde).order('desde'),
      supabase.from('trayectos').select('horario_id, fecha, momento, miembro_id, otra').gte('fecha', desde),
    ]).then(([horarios, sinClase, elecciones]) => {
      if (!vigente) return
      const fallo = horarios.error ?? sinClase.error ?? elecciones.error
      // Si falta el SQL, como si no hubiera ninguno.
      if (fallo?.code === '42P01' || fallo?.code === 'PGRST205') return setDatos(NADA)
      setError(fallo ? mensajeDeError(fallo) : null)
      if (!fallo) setDatos({ horarios: horarios.data as Horario[], sinClase: sinClase.data as SinClase[], elecciones: elecciones.data as Eleccion[] })
    })
    return () => {
      vigente = false
    }
  }, [hay, recarga])

  return { datos: hijos && !hay ? NADA : cargados, error }
}

// ---------------------------------------------------------------------
// Qué hay cada día y quién va
// ---------------------------------------------------------------------

export function sinClaseEse(datos: DatosCole, h: Horario, fecha: string): SinClase | undefined {
  return datos.sinClase.find((s) => s.hijo_id === h.hijo_id && (!s.horario_id || s.horario_id === h.id) && s.desde <= fecha && fecha <= s.hasta)
}

const enFechas = (h: Horario, fecha: string) => (!h.desde || fecha >= h.desde) && (!h.hasta || fecha <= h.hasta) && h.dias.includes(diaDeLaSemana(fecha))

// Lo que tiene ese día cada hijo (cole y actividades), por orden.
export const horariosDelDia = (datos: DatosCole, fecha: string) => datos.horarios.filter((h) => enFechas(h, fecha) && !sinClaseEse(datos, h, fecha))
// Lo que tendría, pero ese día no hay.
export const anuladosDelDia = (datos: DatosCole, fecha: string) =>
  datos.horarios.flatMap((h) => {
    const s = enFechas(h, fecha) ? sinClaseEse(datos, h, fecha) : undefined
    return s ? [{ horario: h, sinClase: s }] : []
  })

export type Trayecto = {
  clave: string
  fecha: string
  momento: Momento
  hora: string // «9:00»
  nombre: string
  tipo: TipoHorario
  hijos: string[] // sus nombres
  horarios: string[] // los hermanos que van a lo mismo van juntos
  lugar: string | null
  // Quien va de verdad (con los viajes); si no, otra persona («Abuela»).
  // Ninguna de las dos = sin decidir.
  quien: string | null
  otra: string | null
  // A quién se eligió, aunque ese día esté de viaje.
  elegida: string | null
  // Solo queda una persona en casa: va ella sin tener que decirlo.
  sola: boolean
  enCasa: string[]
}

// Igual que trayectos_entre en la base de datos (los avisos): si solo queda una
// persona en casa, ella; si no, quien se eligió, salvo que esté de viaje.
export function trayectosDelDia(datos: DatosCole, hijos: Hijo[], miembros: Miembro[], viajes: Viaje[], fecha: string): Trayecto[] {
  const dia = diaDeLaSemana(fecha)
  const enCasa = miembros.filter((m) => !estaFuera(viajes, m.id, fecha)).map((m) => m.id)
  const grupos = new Map<string, Trayecto>()
  for (const h of horariosDelDia(datos, fecha)) {
    const hijo = hijos.find((x) => x.id === h.hijo_id)
    if (!hijo) continue
    for (const momento of ['llevar', 'recoger'] as const) {
      if (!(momento === 'llevar' ? h.llevar_dias : h.recoger_dias).includes(dia)) continue
      const e = datos.elecciones.find((x) => x.horario_id === h.id && x.fecha === fecha && x.momento === momento)
      const hora = momento === 'llevar' ? h.entra : h.sale
      const clave = [fecha, hora, momento, h.nombre.trim().toLowerCase(), e?.miembro_id ?? '', e?.otra ?? ''].join('|')
      const ya = grupos.get(clave)
      if (ya) {
        ya.hijos.push(hijo.nombre)
        ya.horarios.push(h.id)
        continue
      }
      const otra = e?.otra ?? null
      const elegida = e?.miembro_id ?? null
      const sola = enCasa.length === 1
      const quien = otra ? null : sola ? enCasa[0] : elegida && enCasa.includes(elegida) ? elegida : null
      grupos.set(clave, { clave, fecha, momento, hora: horaCorta(hora), nombre: h.nombre, tipo: h.tipo, hijos: [hijo.nombre], horarios: [h.id], lugar: h.lugar, quien, otra, elegida, sola, enCasa })
    }
  }
  // Por hora («9:00» va antes que «17:00»).
  return [...grupos.values()].sort((a, b) => a.clave.localeCompare(b.clave))
}

export const sinDecidir = (t: Trayecto) => !t.quien && !t.otra

// Los de una semana entera.
export const trayectosDeLaSemana = (datos: DatosCole, hijos: Hijo[], miembros: Miembro[], viajes: Viaje[], lunes: string) =>
  diasDeLaSemana(lunes).flatMap((d) => trayectosDelDia(datos, hijos, miembros, viajes, d))

// «Llevar a Lea y Nil»
export const textoTrayecto = (t: Pick<Trayecto, 'momento' | 'hijos'>) => (t.momento === 'llevar' ? `Llevar a ${enLista(t.hijos)}` : `Recoger a ${enLista(t.hijos)}`)

// ¿Ya ha pasado? (solo para lo de hoy)
export function yaPaso(t: Trayecto): boolean {
  const hoy = hoyComoTexto()
  if (t.fecha !== hoy) return t.fecha < hoy
  const [h, m] = t.hora.split(':').map(Number)
  const ahora = new Date()
  return h * 60 + m < ahora.getHours() * 60 + ahora.getMinutes()
}

// Lo que cada hijo tiene que llevar ese día: «Lea: bañador y toalla».
export function cosasDelDia(datos: DatosCole, hijos: Hijo[], fecha: string): string[] {
  if (fecha < hoyComoTexto()) return []
  return horariosDelDia(datos, fecha).flatMap((h) => {
    const hijo = hijos.find((x) => x.id === h.hijo_id)
    return hijo && h.lleva ? [`${hijo.nombre}: ${h.lleva}`] : []
  })
}

// ---------------------------------------------------------------------
// Repartir
// ---------------------------------------------------------------------

export type Quien = { miembro_id: string | null; otra: string | null }
export type Reparto = { trayecto: Trayecto; quien: Quien }

// Lo que falta, igual que la semana anterior (si esa persona está en casa).
export function comoLaSemanaPasada(datos: DatosCole, faltan: Trayecto[]): Reparto[] {
  return faltan.flatMap((trayecto) => {
    const antes = datos.elecciones.find(
      (e) => e.horario_id === trayecto.horarios[0] && e.momento === trayecto.momento && e.fecha === sumarDias(trayecto.fecha, -7) && (e.miembro_id || e.otra),
    )
    if (!antes || (antes.miembro_id && !trayecto.enCasa.includes(antes.miembro_id))) return []
    return [{ trayecto, quien: { miembro_id: antes.miembro_id, otra: antes.otra } }]
  })
}

// Lo que falta, todo para una persona (los días que está en casa).
export const todoPara = (miembroId: string, faltan: Trayecto[]): Reparto[] =>
  faltan.filter((t) => t.enCasa.includes(miembroId)).map((trayecto) => ({ trayecto, quien: { miembro_id: miembroId, otra: null } }))

// Lo que falta, a medias: cada vez, quien menos lleve esa semana (y si van
// iguales, quien no fue la última vez).
export function aMedias(todos: Trayecto[], miembros: Miembro[]): Reparto[] {
  const veces = new Map(miembros.map((m) => [m.id, 0]))
  let ultima: string | null = null
  for (const t of todos) if (t.quien) veces.set(t.quien, (veces.get(t.quien) ?? 0) + 1)
  return todos.filter(sinDecidir).flatMap((trayecto) => {
    const orden = [...trayecto.enCasa].sort((a, b) => (veces.get(a) ?? 0) - (veces.get(b) ?? 0) || Number(a === ultima) - Number(b === ultima))
    if (orden.length === 0) return []
    ultima = orden[0]
    veces.set(ultima, (veces.get(ultima) ?? 0) + 1)
    return [{ trayecto, quien: { miembro_id: ultima, otra: null } }]
  })
}

export async function guardarReparto(hogarId: string, reparto: Reparto[]): Promise<string | null> {
  if (!supabase) return 'Sin conexión.'
  const filas = reparto.flatMap(({ trayecto: t, quien }) => t.horarios.map((horario_id) => ({ hogar_id: hogarId, horario_id, fecha: t.fecha, momento: t.momento, ...quien })))
  if (filas.length === 0) return null
  const { error } = await supabase.from('trayectos').upsert(filas, { onConflict: 'horario_id,fecha,momento' })
  if (error) return mensajeDeError(error)
  avisarColeCambiado()
  const manana = sumarDias(hoyComoTexto(), 1)
  if (filas.some((f) => f.fecha <= manana)) prepararAviso()
  return null
}

// El aviso al móvil de la otra persona, si el cambio es de hoy o de mañana
// (decide el servidor). Se espera un poco: varios toques seguidos, un solo aviso.
const ESPERA_DEL_AVISO = 4000
let reloj: ReturnType<typeof setTimeout> | null = null

function prepararAviso() {
  if (reloj) clearTimeout(reloj)
  else document.addEventListener('visibilitychange', mandarAviso)
  reloj = setTimeout(mandarAviso, ESPERA_DEL_AVISO)
}

function mandarAviso() {
  if (!reloj || !supabase) return
  clearTimeout(reloj)
  reloj = null
  document.removeEventListener('visibilitychange', mandarAviso)
  void supabase.auth.getSession().then(({ data }) => {
    const token = data.session?.access_token
    if (!token) return
    return fetch('/api/aviso-ayuda', {
      method: 'POST',
      // Que salga aunque se esté cerrando la app.
      keepalive: true,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ trayectos: true }),
    }).catch(() => {
      // Sin conexión: el cambio está guardado, se ve en la app.
    })
  })
}

export async function anadirSinClase(hogarId: string, filas: Omit<SinClase, 'id'>[]): Promise<string | null> {
  if (!supabase) return 'Sin conexión.'
  const { error } = await supabase.from('dias_sin_clase').insert(filas.map((f) => ({ hogar_id: hogarId, ...f })))
  if (error) return mensajeDeError(error)
  avisarColeCambiado()
  return null
}

export async function borrarDe(tabla: 'dias_sin_clase' | 'horarios_hijo', ids: string[]): Promise<string | null> {
  if (!supabase) return 'Sin conexión.'
  const { error } = await supabase.from(tabla).delete().in('id', ids)
  if (error) return mensajeDeError(error)
  avisarColeCambiado()
  return null
}
