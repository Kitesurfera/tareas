import { useEffect, useState } from 'react'
import { hoyComoTexto } from './fechas'
import { supabase } from './supabase'
import type { Categoria, Mascota, Planta, Tarea, TipoCuidado } from './tipos'
import type { Pais } from './pais'

// ---------------------------------------------------------------------
// Lado del hogar: los accesos que damos y las notas que nos dejan
// ---------------------------------------------------------------------

export type Acceso = {
  id: string
  nombre: string
  codigo: string
  user_id: string | null
  desde: string
  hasta: string
  categorias: Categoria[]
  tareas: string[]
  rutinas: string[]
  tratamientos: string[]
  cuidados: string[]
  // Con qué cuenta se abrió el enlace (nombre de Google y email a medias).
  aceptado_nombre?: string | null
  aceptado_email?: string | null
  aceptado_en?: string | null
}

export type NotaEncargo = {
  id: string
  autora: string
  tarea_titulo: string | null
  texto: string
  // La foto que mandó con la nota (en el almacén privado del hogar).
  foto_ruta?: string | null
  creado_en: string
}

// Los accesos de tu hogar (gracias a RLS, nunca los de otro). null = cargando.
export function useAccesos() {
  const [accesos, setAccesos] = useState<Acceso[] | null>(null)
  const [error, setError] = useState(false)
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    supabase
      .from('accesos')
      .select('*')
      .order('desde', { ascending: false })
      .then(({ data, error }) => {
        if (!vigente) return
        if (error) setError(true)
        else setAccesos(data as Acceso[])
      })
    return () => {
      vigente = false
    }
  }, [recarga])

  return { accesos, error, recargar: () => setRecarga((n) => n + 1) }
}

// Las últimas notas de quien os ayuda.
export function useNotasEncargo(cuantas = 30) {
  const [notas, setNotas] = useState<NotaEncargo[] | null>(null)
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    supabase
      .from('notas_encargo')
      .select('*')
      .order('creado_en', { ascending: false })
      .limit(cuantas)
      .then(({ data }) => {
        if (vigente) setNotas((data ?? []) as NotaEncargo[])
      })
    return () => {
      vigente = false
    }
  }, [cuantas, recarga])

  // Al volver a la app (por ejemplo, al tocar el aviso de una nota nueva).
  useEffect(() => {
    const mirar = () => {
      if (document.visibilityState === 'visible') setRecarga((n) => n + 1)
    }
    document.addEventListener('visibilitychange', mirar)
    return () => document.removeEventListener('visibilitychange', mirar)
  }, [])

  return { notas, recargar: () => setRecarga((n) => n + 1) }
}

export type EstadoAcceso = 'terminado' | 'futuro' | 'sin aceptar' | 'activo'

export function estadoAcceso(acceso: Acceso): EstadoAcceso {
  const hoy = hoyComoTexto()
  if (acceso.hasta < hoy) return 'terminado'
  if (!acceso.user_id) return 'sin aceptar'
  if (acceso.desde > hoy) return 'futuro'
  return 'activo'
}

// ¿Este acceso cubre esta tarea ese día? (Lo mismo que comprueba la base
// de datos en encargo_vigente; aquí solo sirve para enseñarlo.)
export function accesoCubre(acceso: Acceso, tarea: Tarea, dia: string): boolean {
  return (
    acceso.desde <= dia &&
    dia <= acceso.hasta &&
    (!tarea.fecha_limite || tarea.fecha_limite <= acceso.hasta) &&
    (acceso.categorias.includes(tarea.categoria) ||
      acceso.tareas.includes(tarea.id) ||
      (tarea.rutina_id !== null && acceso.rutinas.includes(tarea.rutina_id)) ||
      (tarea.tratamiento_id !== null && acceso.tratamientos.includes(tarea.tratamiento_id)) ||
      (tarea.cuidado_id !== null && acceso.cuidados.includes(tarea.cuidado_id)))
  )
}

export function enlaceDeAcceso(codigo: string): string {
  return `${window.location.origin}/?encargo=${codigo}`
}

// ---------------------------------------------------------------------
// Lado de quien ayuda: sus encargos
// ---------------------------------------------------------------------

export type EncargoTarea = {
  id: string
  titulo: string
  descripcion: string | null
  fecha_limite: string | null
  categoria: Categoria
  mascota: string | null
  mascota_id: string | null
  planta: string | null
  planta_id: string | null
  // Si es el cuidado de una planta, cuál (riego, abono…).
  cuidado: TipoCuidado | null
  notas: string | null
}

export type EncargoMascota = Pick<Mascota, 'id' | 'nombre' | 'especie' | 'raza' | 'fecha_nacimiento' | 'foto_ruta' | 'notas'>

export type EncargoPlanta = Pick<Planta, 'id' | 'nombre' | 'tipo' | 'ubicacion' | 'foto_ruta' | 'ficha' | 'notas'> & {
  ultimo_riego: string | null
}

export type Encargo = {
  id: string
  hogar_id: string
  hogar: string
  // Dónde está la casa: las estaciones de las plantas cambian.
  pais?: Pais
  nombre: string
  desde: string
  hasta: string
  activo: boolean
  // 📖 La guía de la casa (si la han escrito).
  guia: string | null
  tareas: EncargoTarea[]
  mascotas: EncargoMascota[]
  plantas: EncargoPlanta[]
  hechas: { titulo: string; completada_en: string }[]
}

// Después de dejar una nota: el aviso al móvil de la gente de la casa. Si
// falla no pasa nada, la nota ya está guardada y la verán en la app.
export async function avisarDeMiNota(): Promise<void> {
  if (!supabase) return
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return
    await fetch('/api/aviso-ayuda', {
      method: 'POST',
      // Que salga aunque se cierre la app nada más mandar la nota.
      keepalive: true,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ notas: true }),
    })
  } catch {
    // Sin conexión.
  }
}

// Quien abre el enlace (…/?encargo=CODIGO) todavía no ha entrado con
// Google: guardamos el código para no perderlo por el camino.
const CLAVE = 'tareas.encargo'

export function guardarEncargoDeLaUrl(): void {
  const url = new URL(window.location.href)
  const codigo = url.searchParams.get('encargo')
  if (!codigo) return
  try {
    localStorage.setItem(CLAVE, codigo.trim().toUpperCase())
  } catch {
    // Si el navegador no deja guardar, habrá que abrir el enlace otra vez.
  }
  // Quitamos el código de la dirección para que no se quede a la vista.
  url.searchParams.delete('encargo')
  window.history.replaceState(window.history.state, '', url.toString())
}

export function leerEncargoPendiente(): string {
  try {
    return localStorage.getItem(CLAVE) ?? ''
  } catch {
    return ''
  }
}

export function borrarEncargoPendiente(): void {
  try {
    localStorage.removeItem(CLAVE)
  } catch {
    // Nada que hacer.
  }
}
