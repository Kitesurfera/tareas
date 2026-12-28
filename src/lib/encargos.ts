import type { Encargo, EncargoPlanta, EncargoTarea } from './accesos'
import { normalizar } from './libroBotanico'

// Cómo se ordena lo que ve quien ayuda: lo de hoy, por habitaciones, para ir
// recorriendo la casa sin dejarse nada; y lo que viene, por días.

// Sitios de una casa que se reconocen dentro de lo que se escribió («Ventana
// de la cocina» → Cocina). Los dormitorios no: puede haber varios.
const HABITACIONES: [RegExp, string][] = [
  [/\b(salon|sala|living)\b/, 'Salón'],
  [/\bcomedor\b/, 'Comedor'],
  [/\bcocina\b/, 'Cocina'],
  [/\b(bano|aseo)\b/, 'Baño'],
  [/\bterraza\b/, 'Terraza'],
  [/\bbalcon\b/, 'Balcón'],
  [/\bjardin\b/, 'Jardín'],
  [/\bpatio\b/, 'Patio'],
  [/\b(entrada|recibidor)\b/, 'Entrada'],
  [/\bpasillo\b/, 'Pasillo'],
  [/\b(despacho|estudio|oficina)\b/, 'Despacho'],
]

export type Sitio = { habitacion: string | null; detalle: string | null }

// «Salón, junto a la ventana» → Salón + «junto a la ventana».
export function leerSitio(ubicacion: string | null | undefined): Sitio {
  const texto = ubicacion?.trim()
  if (!texto) return { habitacion: null, detalle: null }
  const limpio = normalizar(texto)
  // La que se nombra primero: «Terraza del salón» es la terraza.
  const conocida = HABITACIONES.map(([patron, nombre]) => ({ donde: limpio.search(patron), nombre }))
    .filter((h) => h.donde >= 0)
    .sort((a, b) => a.donde - b.donde)[0]
  const [primera, ...resto] = texto.split(/\s*[,·(;:]\s*|\s+[-–]\s+/).filter(Boolean)
  const parte = primera ?? texto
  if (!conocida) {
    return { habitacion: parte[0].toUpperCase() + parte.slice(1), detalle: resto.join(', ').replace(/\)$/, '') || null }
  }
  if (normalizar(parte) === normalizar(conocida.nombre)) {
    return { habitacion: conocida.nombre, detalle: resto.join(', ').replace(/\)$/, '') || null }
  }
  return { habitacion: conocida.nombre, detalle: limpio === normalizar(conocida.nombre) ? null : texto }
}

export type GrupoEncargo = { clave: string; dibujo: string; titulo: string; tareas: EncargoTarea[] }

export type RepartoEncargo = {
  // Lo de hoy y lo atrasado: mascotas, habitaciones y el resto.
  hoy: GrupoEncargo[]
  proximas: { fecha: string; tareas: EncargoTarea[] }[]
  sinFecha: EncargoTarea[]
}

export function repartirEncargo(encargo: Pick<Encargo, 'tareas' | 'plantas'>, hoy: string): RepartoEncargo {
  const plantas = new Map<string, EncargoPlanta>(encargo.plantas.map((p) => [p.id, p]))
  const grupos = new Map<string, GrupoEncargo & { orden: number }>()
  const proximas = new Map<string, EncargoTarea[]>()
  const sinFecha: EncargoTarea[] = []

  for (const tarea of encargo.tareas) {
    if (!tarea.fecha_limite) {
      sinFecha.push(tarea)
      continue
    }
    if (tarea.fecha_limite > hoy) {
      proximas.set(tarea.fecha_limite, [...(proximas.get(tarea.fecha_limite) ?? []), tarea])
      continue
    }
    let grupo: Omit<GrupoEncargo, 'tareas'> & { orden: number }
    if (tarea.mascota_id) {
      grupo = { clave: `m:${tarea.mascota_id}`, dibujo: '🐾', titulo: tarea.mascota ?? 'Mascota', orden: 0 }
    } else if (tarea.planta_id) {
      const { habitacion } = leerSitio(plantas.get(tarea.planta_id)?.ubicacion)
      grupo = habitacion
        ? { clave: `s:${normalizar(habitacion)}`, dibujo: '📍', titulo: habitacion, orden: 1 }
        : { clave: 's:', dibujo: '🪴', titulo: 'Plantas sin sitio apuntado', orden: 2 }
    } else {
      grupo = { clave: 'resto', dibujo: '🏠', titulo: 'En casa', orden: 3 }
    }
    const ya = grupos.get(grupo.clave)
    if (ya) ya.tareas.push(tarea)
    else grupos.set(grupo.clave, { ...grupo, tareas: [tarea] })
  }

  return {
    hoy: [...grupos.values()].sort((a, b) => a.orden - b.orden || a.titulo.localeCompare(b.titulo, 'es')),
    proximas: [...proximas].sort(([a], [b]) => a.localeCompare(b)).map(([fecha, tareas]) => ({ fecha, tareas })),
    sinFecha,
  }
}

// La ficha que pide la dirección (…/planta/<id>, …/mascota/<id>), si es de este encargo.
export function buscarFicha(encargo: Encargo, detalle: string[]) {
  const planta = detalle[0] === 'planta' ? encargo.plantas.find((p) => p.id === detalle[1]) : undefined
  const mascota = detalle[0] === 'mascota' ? encargo.mascotas.find((m) => m.id === detalle[1]) : undefined
  return planta || mascota ? { planta, mascota } : null
}

// ---------------------------------------------------------------------
// 📖 Guía de la casa
// ---------------------------------------------------------------------

export const APARTADOS_GUIA = ['🔑 Llaves', '💧 Regadera', '🚰 Llave de paso del agua', '⚡ Cuadro de la luz', '🐾 Comida y veterinario', '🗑️ Basura', '📞 Teléfonos']

export type Trozo = { texto: string; enlace?: string }

// La guía, con los enlaces y los teléfonos que se pueden tocar para llamar.
export function trozosDeLaGuia(texto: string): Trozo[] {
  return texto
    .split(/(https?:\/\/\S+|(?:\+34 ?)?\b[6-9]\d{2}(?: ?\d{3} ?\d{3}| ?\d{2} ?\d{2} ?\d{2})\b)/g)
    .filter(Boolean)
    .map((trozo) => {
      if (/^https?:\/\//.test(trozo)) return { texto: trozo, enlace: trozo }
      if (/^(?:\+34 ?)?[6-9][\d ]{8,11}$/.test(trozo)) return { texto: trozo, enlace: `tel:${trozo.replace(/ /g, '')}` }
      return { texto: trozo }
    })
}
