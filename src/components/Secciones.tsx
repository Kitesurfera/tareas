import { useContext, useEffect, useState, type ReactNode } from 'react'
import { SUAVE, type ColorSuave } from '../lib/colores'
import { EVENTO_ABRIR, useResumenes } from '../lib/resumenes'
import { ContextoSecciones, useEsOrdenador, type Seccion } from '../lib/secciones'
import { BarraAtajos } from './Piezas'

const CLAVE = 'seccion:'

function leerElegida(pestana: string, secciones: Seccion[]): string {
  try {
    const guardada = localStorage.getItem(CLAVE + pestana)
    if (secciones.some((s) => s.id === guardada)) return guardada as string
  } catch {
    // Sin almacenamiento: se empieza por la primera.
  }
  return secciones[0].id
}

// Las secciones de una pestaña. Dentro, <Baldosas> enseña los botones y cada
// <Desplegable> con uno de esos nombres sabe si le toca verse.
// «abrir»: la que se ve al llegar desde un aviso (si no, la última que se tocó).
export function Secciones({ pestana, secciones, abrir, children }: { pestana: string; secciones: Seccion[]; abrir?: string; children: ReactNode }) {
  const [guardada, setGuardada] = useState(() => abrir ?? leerElegida(pestana, secciones))
  const resumenes = useResumenes()

  function elegir(id: string) {
    setGuardada(id)
    try {
      localStorage.setItem(CLAVE + pestana, id)
    } catch {
      // En modo privado no se recuerda: da igual.
    }
  }

  // Desde un aviso o un enlace que lleva a una sección concreta.
  useEffect(() => {
    const alPedir = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      if (secciones.some((s) => s.id === id)) setGuardada(id)
    }
    window.addEventListener(EVENTO_ABRIR, alPedir)
    return () => window.removeEventListener(EVENTO_ABRIR, alPedir)
  }, [secciones])

  // Si la que se recordaba se ha quedado sin nada (ya no hay planes…), la primera.
  const seccion = secciones.find((s) => s.id === guardada)
  const vacia = seccion?.soloSiHay && resumenes[guardada]?.numero === 0
  const elegida = vacia ? secciones[0].id : guardada

  return <ContextoSecciones.Provider value={{ secciones, elegida, elegir }}>{children}</ContextoSecciones.Provider>
}

// Una baldosa: su dibujo, su nombre y una frase corta («2 para hoy»).
export function Baldosa({
  dibujo,
  titulo,
  linea,
  aviso = false,
  elegida,
  color,
  enFila = false,
  onClick,
}: {
  dibujo: string
  titulo: string
  linea?: ReactNode
  aviso?: boolean
  // Sin esto es un enlace a otra pantalla, no un botón para elegir sección.
  elegida?: boolean
  color: ColorSuave
  // El dibujo a la izquierda (si no, encima).
  enFila?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={elegida}
      className={`flex w-full min-w-0 rounded-2xl p-2.5 transition max-[359px]:p-2 active:scale-[0.98] ${
        enFila ? 'items-center gap-2.5 text-left max-[359px]:gap-1.5' : 'flex-col items-center gap-1 text-center'
      } ${
        elegida
          ? `${SUAVE[color]} ring-2 ring-current`
          : 'bg-white text-stone-800 shadow-[0_1px_2px_rgb(60_40_20/0.05)] ring-1 ring-stone-900/10'
      }`}
    >
      <span
        aria-hidden="true"
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xl max-[359px]:h-7 max-[359px]:w-7 max-[359px]:text-base ${elegida ? 'bg-white/70' : SUAVE[color]}`}
      >
        {dibujo}
      </span>
      <span className="w-full min-w-0">
        <span className="block truncate text-sm leading-tight font-bold max-[359px]:text-xs">{titulo}</span>
        {/* Siempre ocupa su línea, para que nada salte cuando llegan los datos. */}
        <span className={`block truncate text-xs leading-5 ${aviso ? 'font-semibold text-red-700' : elegida ? '' : 'text-stone-500'}`}>
          {linea ?? '\u00a0'}
        </span>
      </span>
    </button>
  )
}

// Los botones de las secciones: baldosas en el móvil y la tablet; en el
// ordenador, la barra de atajos (si «barra» no dice lo contrario).
export function Baldosas({ color, etiqueta, barra = true }: { color: ColorSuave; etiqueta: string; barra?: boolean }) {
  const contexto = useContext(ContextoSecciones)
  const resumenes = useResumenes()
  const ordenador = useEsOrdenador()
  if (!contexto) return null
  const { secciones, elegida, elegir } = contexto
  if (ordenador) return barra ? <BarraAtajos etiqueta={etiqueta} atajos={secciones} /> : null
  const visibles = secciones.filter((s) => !s.soloSiHay || resumenes[s.id]?.numero)
  // Cuatro: dos y dos, con el dibujo al lado. Tres, cinco o seis: de tres en tres.
  const enFila = visibles.length === 4
  return (
    <div role="group" aria-label={etiqueta} className={`grid gap-2 ${enFila ? 'grid-cols-2' : 'grid-cols-3'}`}>
      {visibles.map((s) => {
        const resumen = resumenes[s.id]
        return (
          <Baldosa
            key={s.id}
            dibujo={s.dibujo}
            titulo={s.texto}
            linea={resumen?.texto ?? s.pista}
            aviso={resumen?.aviso}
            elegida={elegida === s.id}
            color={color}
            enFila={enFila}
            onClick={() => elegir(s.id)}
          />
        )
      })}
    </div>
  )
}
