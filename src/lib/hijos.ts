import { useEffect, useState } from 'react'
import { mensajeDeError } from './errores'
import { edad, hoyComoTexto, leerFecha } from './fechas'
import { palabras } from './pais'
import { supabase } from './supabase'
import type { Tarea } from './tipos'

// «👧 Hijos» (tablas hijos y medidas_hijo). Lo de su salud son tareas
// normales con su hijo_id y qué son (salud): se marcan, se repiten y avisan
// como las demás. Qué se enseña de cada uno depende de su edad.

export type Hijo = {
  id: string
  hogar_id: string
  nombre: string
  fecha_nacimiento: string
  foto_ruta: string | null
  alergias: string | null
  pediatra: string | null
  pediatra_telefono: string | null
  talla_ropa: string | null
  talla_zapato: string | null
  tallas_el: string | null
  vacunas: string[]
  notas: string | null
}

export type TipoSalud = 'vacuna' | 'revision' | 'cita' | 'medicacion'

export const TIPOS_SALUD: { valor: TipoSalud; texto: string; dibujo: string; ejemplo: string }[] = [
  { valor: 'revision', texto: 'Revisión', dibujo: '🩺', ejemplo: 'Revisión de los 12 meses' },
  { valor: 'cita', texto: 'Cita', dibujo: '📅', ejemplo: 'Dentista' },
  { valor: 'medicacion', texto: 'Medicación', dibujo: '💊', ejemplo: 'Antibiótico' },
  { valor: 'vacuna', texto: 'Vacuna', dibujo: '💉', ejemplo: 'Gripe' },
]

export const infoSalud = (tipo: TipoSalud) => TIPOS_SALUD.find((t) => t.valor === tipo) ?? TIPOS_SALUD[0]

// Para que las listas se pongan al día al añadir, cambiar o borrar.
const EVENTO = 'hijos-cambiados'
export const avisarHijosCambiados = () => window.dispatchEvent(new Event(EVENTO))

// Los hijos del hogar, de mayor a menor. null = cargando. Si falta el SQL,
// como si no hubiera ninguno (el resto de la app sigue igual).
export function useHijos(): { hijos: Hijo[] | null; error: string | null } {
  const [hijos, setHijos] = useState<Hijo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    const alCambiar = () => setRecarga((n) => n + 1)
    window.addEventListener(EVENTO, alCambiar)
    return () => window.removeEventListener(EVENTO, alCambiar)
  }, [])

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    supabase
      .from('hijos')
      .select('*')
      .order('fecha_nacimiento')
      .order('creado_en')
      .then(({ data, error }) => {
        if (!vigente) return
        const faltaElSql = error?.code === '42P01' || error?.code === 'PGRST205'
        setError(error && !faltaElSql ? mensajeDeError(error) : null)
        setHijos((data ?? []) as Hijo[])
      })
    return () => {
      vigente = false
    }
  }, [recarga])

  return { hijos, error }
}

// Las tareas de un hijo (o de todos): pendientes y hechas.
export function useTareasDeHijos(hijoId?: string) {
  const [tareas, setTareas] = useState<Tarea[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    let consulta = supabase.from('tareas').select('*')
    // De todos: solo lo pendiente (es para el resumen).
    consulta = hijoId ? consulta.eq('hijo_id', hijoId) : consulta.not('hijo_id', 'is', null).eq('completada', false)
    consulta.order('fecha_limite', { ascending: true, nullsFirst: false }).then(({ data, error }) => {
      if (!vigente) return
      setError(error ? mensajeDeError(error) : null)
      if (data) setTareas(data as Tarea[])
    })
    return () => {
      vigente = false
    }
  }, [hijoId, recarga])

  return { tareas, error, recargar: () => setRecarga((n) => n + 1) }
}

export async function cambiarHijo(id: string, datos: Partial<Hijo>): Promise<string | null> {
  if (!supabase) return 'Sin conexión.'
  const { error } = await supabase.from('hijos').update(datos).eq('id', id)
  if (error) return mensajeDeError(error)
  avisarHijosCambiados()
  return null
}

// ---------------------------------------------------------------------
// La edad, y qué se enseña con ella
// ---------------------------------------------------------------------

export function mesesDe(nacimiento: string, hoy = hoyComoTexto()): number {
  const [a, m, d] = nacimiento.split('-').map(Number)
  const [ah, mh, dh] = hoy.split('-').map(Number)
  return (ah - a) * 12 + (mh - m) - (dh < d ? 1 : 0)
}

export const estaEnCamino = (nacimiento: string) => nacimiento > hoyComoTexto()

// «En camino», «12 días», «7 meses», «19 meses», «3 años y 2 meses», «9 años».
export function edadDeHijo(nacimiento: string): string {
  const hoy = hoyComoTexto()
  if (nacimiento > hoy) return 'En camino'
  const meses = mesesDe(nacimiento, hoy)
  if (meses < 1) {
    const dias = Math.round((leerFecha(hoy).getTime() - leerFecha(nacimiento).getTime()) / 86_400_000)
    return dias === 0 ? 'Recién nacido' : dias === 1 ? '1 día' : `${dias} días`
  }
  if (meses < 24) return meses === 1 ? '1 mes' : `${meses} meses`
  // A partir de los 6 años, los meses ya dan igual.
  return meses >= 72 ? `${Math.floor(meses / 12)} años` : edad(nacimiento)
}

export type Etapa = 'camino' | 'bebe' | 'peque' | 'mayor' | 'adolescente' | 'adulto'

export function etapaDe(nacimiento: string): Etapa {
  if (estaEnCamino(nacimiento)) return 'camino'
  const meses = mesesDe(nacimiento)
  if (meses < 24) return 'bebe'
  if (meses < 72) return 'peque'
  if (meses < 144) return 'mayor'
  return meses < 216 ? 'adolescente' : 'adulto'
}

// Un dibujo si no hay foto.
export const DIBUJO_ETAPA: Record<Etapa, string> = { camino: '🤰', bebe: '👶', peque: '🧒', mayor: '🧒', adolescente: '🧑', adulto: '🧑' }

// Lo que se suele necesitar a cada edad, para apuntarlo en la compra de un toque.
export function cosasHabituales(etapa: Etapa): string[] {
  const { zapatillas, camisetas, abrigo, crema, material } = palabras()
  switch (etapa) {
    case 'camino':
      return ['Bodies', 'Pañales', 'Toallitas', 'Gasas']
    case 'bebe':
      return ['Pañales', 'Toallitas', crema, 'Bodies', 'Leche', 'Suero']
    case 'peque':
      return [zapatillas, 'Pantalones', camisetas, 'Pijama', 'Ropa interior', abrigo]
    case 'mayor':
      return [zapatillas, 'Pantalones', camisetas, 'Ropa de deporte', material, abrigo]
    default:
      return [zapatillas, 'Pantalones', camisetas, 'Desodorante', material]
  }
}

// ¿Hace mucho que no se miran las tallas? A los pequeños se les quedan
// cortas antes (3 meses hasta los 2 años; 6 después).
export function tallasViejas(hijo: Hijo): boolean {
  if (!hijo.tallas_el) return false
  const etapa = etapaDe(hijo.fecha_nacimiento)
  if (etapa === 'adolescente' || etapa === 'adulto') return false
  return mesesDe(hijo.tallas_el) >= (etapa === 'bebe' ? 3 : 6)
}

// ---------------------------------------------------------------------
// Peso y altura
// ---------------------------------------------------------------------

export type Medida = { id: string; fecha: string; kg: number | null; cm: number | null }

export function formatoCm(cm: number): string {
  return `${cm.toLocaleString('es-ES', { maximumFractionDigits: 1 })} cm`
}

// «1,12» o «112» (en metros o en centímetros): centímetros con un decimal.
export function leerCm(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null
  const n = Number(limpio)
  const cm = n < 3 ? n * 100 : n
  return cm >= 20 && cm <= 250 ? Math.round(cm * 10) / 10 : null
}
