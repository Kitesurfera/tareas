import { useEffect, useSyncExternalStore } from 'react'

// El número de cada sección de una pestaña («🛒 2 por comprar»), para los
// botones de atajo de arriba (BarraAtajos). Cada sección dice el suyo cuando
// carga sus datos; así no se piden dos veces.

export type Resumen = { numero: number | null; aviso?: boolean }

let resumenes: Record<string, Resumen> = {}
const oyentes = new Set<() => void>()

function avisarCambio() {
  oyentes.forEach((oyente) => oyente())
}

export function publicarResumen(id: string, resumen: Resumen | null) {
  const actual = resumenes[id]
  if (resumen === null) {
    if (!actual) return
    const resto = { ...resumenes }
    delete resto[id]
    resumenes = resto
  } else {
    if (actual && actual.numero === resumen.numero && Boolean(actual.aviso) === Boolean(resumen.aviso)) return
    resumenes = { ...resumenes, [id]: resumen }
  }
  avisarCambio()
}

// En una sección: publica su número mientras está en pantalla.
export function usePublicarResumen(id: string, numero: number | null | undefined, aviso = false) {
  useEffect(() => {
    if (numero === undefined) return
    publicarResumen(id, { numero, aviso })
  }, [id, numero, aviso])
  useEffect(() => () => publicarResumen(id, null), [id])
}

export function useResumenes(): Record<string, Resumen> {
  return useSyncExternalStore(
    (oyente) => {
      oyentes.add(oyente)
      return () => oyentes.delete(oyente)
    },
    () => resumenes,
  )
}

export const EVENTO_ABRIR = 'abrir-desplegable'

// Abre una sección y la lleva arriba de la pantalla.
export function abrirDesplegable(id: string): void {
  window.dispatchEvent(new CustomEvent(EVENTO_ABRIR, { detail: id }))
  // Después de abrirla, para que se vea entera.
  requestAnimationFrame(() => {
    const movimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    document.getElementById(`seccion-${id}`)?.scrollIntoView({ behavior: movimiento, block: 'start' })
  })
}
