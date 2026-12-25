import { createContext, useContext, useSyncExternalStore } from 'react'

// En el móvil y la tablet, cada pestaña enseña sus secciones como baldosas:
// se ve una sección cada vez, la que se toca. En el ordenador (desde 1024 px)
// hay sitio de sobra y se ven todas, como tarjetas que se pliegan.

// soloSiHay: solo sale si su sección tiene algo.
// pista: lo que dice la baldosa si su sección no publica nada («Al azar»).
export type Seccion = { id: string; dibujo: string; texto: string; soloSiHay?: boolean; pista?: string }

export type EstadoSecciones = {
  secciones: Seccion[]
  elegida: string
  elegir: (id: string) => void
}

export const ContextoSecciones = createContext<EstadoSecciones | null>(null)

const ANCHO = '(min-width: 1024px)'

export function useEsOrdenador(): boolean {
  return useSyncExternalStore(
    (oyente) => {
      const consulta = window.matchMedia(ANCHO)
      consulta.addEventListener('change', oyente)
      return () => consulta.removeEventListener('change', oyente)
    },
    () => window.matchMedia(ANCHO).matches,
  )
}

// Cómo se enseña una sección: como una tarjeta más ('tarjeta'), como la de la
// baldosa elegida ('visible') o escondida porque se está viendo otra ('oculta').
export function useModoSeccion(id: string): 'tarjeta' | 'visible' | 'oculta' {
  const contexto = useContext(ContextoSecciones)
  const ordenador = useEsOrdenador()
  if (ordenador || !contexto?.secciones.some((s) => s.id === id)) return 'tarjeta'
  return contexto.elegida === id ? 'visible' : 'oculta'
}
