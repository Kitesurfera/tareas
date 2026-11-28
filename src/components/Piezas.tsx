import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react'
import { colorDePersona, SUAVE, type ColorSuave } from '../lib/colores'
import { useResumenes } from '../lib/resumenes'

// Título de una tarjeta: el dibujo en un sello de color, el título y, si
// hace falta, una frase debajo y algo a la derecha.
export function TituloSeccion({
  dibujo,
  titulo,
  subtitulo,
  color = 'inicio',
  derecha,
}: {
  dibujo: string
  titulo: ReactNode
  subtitulo?: ReactNode
  color?: ColorSuave
  derecha?: ReactNode
}) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={`flex h-11 w-11 shrink-0 -rotate-6 items-center justify-center rounded-2xl text-2xl ${SUAVE[color]}`}
      >
        {dibujo}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg leading-tight font-bold">{titulo}</h2>
        {subtitulo && <p className="text-sm text-stone-500">{subtitulo}</p>}
      </div>
      {derecha}
    </div>
  )
}

// Cuando no hay nada que enseñar: un dibujo grande y una frase amable.
export function Vacio({ dibujo, children, color = 'inicio' }: { dibujo: string; children: ReactNode; color?: ColorSuave }) {
  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center">
      <span
        aria-hidden="true"
        className={`flex h-16 w-16 rotate-3 items-center justify-center rounded-[1.5rem] text-4xl ${SUAVE[color]}`}
      >
        {dibujo}
      </span>
      <p className="max-w-xs text-stone-600">{children}</p>
    </div>
  )
}

// La inicial de una persona en un círculo de su color.
export function Avatar({ id, nombre, pequeno }: { id: string | null | undefined; nombre: string; pequeno?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ${colorDePersona(id)} ${
        pequeno ? 'h-5 w-5 text-[10px]' : 'h-9 w-9 text-sm'
      }`}
    >
      {nombre.charAt(0).toUpperCase()}
    </span>
  )
}

// Etiqueta pequeña de color («Hoy», «🐾 Luna»…).
export function Etiqueta({ children, className }: { children: ReactNode; className: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${className}`}>
      {children}
    </span>
  )
}

// Confeti: unos trocitos que salen disparados y desaparecen (una vez).
// Si el móvil tiene «reducir movimiento», no se ve nada.
const TROZOS: { dibujo: string; x: string; y: string; giro: string }[] = [
  { dibujo: '🎉', x: '-70px', y: '-46px', giro: '-40deg' },
  { dibujo: '✨', x: '-30px', y: '-60px', giro: '25deg' },
  { dibujo: '💚', x: '10px', y: '-64px', giro: '-15deg' },
  { dibujo: '⭐', x: '52px', y: '-50px', giro: '50deg' },
  { dibujo: '✨', x: '80px', y: '-24px', giro: '-30deg' },
  { dibujo: '🎊', x: '-86px', y: '-10px', giro: '35deg' },
]

export function Confeti() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-6">
      {TROZOS.map((t, i) => (
        <span
          key={i}
          className="absolute animate-estallar text-lg opacity-0"
          style={{ '--x': t.x, '--y': t.y, '--giro': t.giro, animationDelay: `${i * 30}ms` } as CSSProperties}
        >
          {t.dibujo}
        </span>
      ))}
    </span>
  )
}

// ---------------------------------------------------------------------
// Secciones que se pliegan, y atajos para ir a cada una
// ---------------------------------------------------------------------

const CLAVE_DESPLEGABLE = 'desplegable:'
const EVENTO_ABRIR = 'abrir-desplegable'
const EVENTO_TODOS = 'plegar-desplegables'

function abiertoGuardado(id: string, alEmpezar: boolean): boolean {
  try {
    const guardado = localStorage.getItem(CLAVE_DESPLEGABLE + id)
    return guardado === null ? alEmpezar : guardado === '1'
  } catch {
    return alEmpezar
  }
}

// Una tarjeta con su título que se abre y se cierra al tocarla. Cerrada,
// enseña su resumen («3 por comprar»), para verlo todo de un vistazo. El
// móvil recuerda cómo la dejaste (cada persona, en su móvil).
export function Desplegable({
  id,
  dibujo,
  titulo,
  resumen,
  resumenAbierto,
  color = 'inicio',
  abiertoAlEmpezar = true,
  accion,
  accionSoloAbierto = false,
  children,
  className = '',
  etiqueta,
}: {
  // Para recordarla y para los atajos (la sección es «#seccion-<id>»).
  id: string
  dibujo: string
  titulo: ReactNode
  // Lo que se ve debajo del título (abierta o cerrada).
  resumen?: ReactNode
  // Si abierta tiene que decir otra cosa (null: nada, porque ya se ve todo).
  resumenAbierto?: ReactNode
  color?: ColorSuave
  abiertoAlEmpezar?: boolean
  // Un botón al lado del título («🙋 Hoy no puedo»), fuera del de abrir y cerrar.
  accion?: ReactNode
  // La acción solo se ve con la tarjeta abierta (como «Mes · Semana» del calendario).
  accionSoloAbierto?: boolean
  children: ReactNode
  className?: string
  // Para los lectores de pantalla, si el título no lo dice ya.
  etiqueta?: string
}) {
  const [abierto, setAbierto] = useState(() => abiertoGuardado(id, abiertoAlEmpezar))
  const idContenido = useId()

  function cambiar(nuevo: boolean) {
    setAbierto(nuevo)
    try {
      localStorage.setItem(CLAVE_DESPLEGABLE + id, nuevo ? '1' : '0')
    } catch {
      // En modo privado no se recuerda: da igual.
    }
  }

  // Un atajo de la barra la abre; «Plegar todo» / «Abrir todo», todas.
  useEffect(() => {
    const alPedir = (e: Event) => {
      if ((e as CustomEvent<string>).detail === id) cambiar(true)
    }
    const alPedirTodas = (e: Event) => {
      const { ids, abrir } = (e as CustomEvent<{ ids: string[]; abrir: boolean }>).detail
      if (ids.includes(id)) cambiar(abrir)
    }
    window.addEventListener(EVENTO_ABRIR, alPedir)
    window.addEventListener(EVENTO_TODOS, alPedirTodas)
    return () => {
      window.removeEventListener(EVENTO_ABRIR, alPedir)
      window.removeEventListener(EVENTO_TODOS, alPedirTodas)
    }
  })
  const resumenVisible = abierto && resumenAbierto !== undefined ? resumenAbierto : resumen

  return (
    <section id={`seccion-${id}`} aria-label={etiqueta} className={`tarjeta scroll-mt-4 ${className}`}>
      <div className="flex items-center gap-2">
        {/* Toda la cabecera abre y cierra al tocarla. Para el teclado y los
            lectores de pantalla, el título es un encabezado con su botón (el
            clic del botón llega hasta aquí). */}
        <div className="flex min-w-0 flex-1 cursor-pointer items-center gap-3" onClick={() => cambiar(!abierto)}>
          <span
            aria-hidden="true"
            className={`flex h-11 w-11 shrink-0 -rotate-6 items-center justify-center rounded-2xl text-2xl ${SUAVE[color]}`}
          >
            {dibujo}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg leading-tight font-bold">
              <button type="button" aria-expanded={abierto} aria-controls={idContenido} className="text-left">
                {titulo}
              </button>
            </h2>
            {resumenVisible && <p className="text-sm text-stone-500">{resumenVisible}</p>}
          </div>
        </div>
        {abierto && accion}
        {/* La flecha también abre y cierra (para el dedo); con el teclado basta el título. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => cambiar(!abierto)}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500 transition-transform ${abierto ? 'rotate-180' : ''}`}
        >
          ▾
        </button>
      </div>
      {/* Cerrada, la acción va debajo, para que el resumen tenga sitio. */}
      {!abierto && !accionSoloAbierto && accion && <div className="mt-3 flex">{accion}</div>}
      <div id={idContenido} hidden={!abierto}>
        {abierto && children}
      </div>
    </section>
  )
}

// soloSiHay: el botón solo sale si su sección tiene algo (si no, ni está en la pantalla).
export type Atajo = { id: string; dibujo: string; texto: string; soloSiHay?: boolean }

// Botones arriba de una pestaña para ir directa a cada sección (y abrirla).
// El número de cada uno lo dice su sección (usePublicarResumen).
export function BarraAtajos({ atajos, etiqueta }: { atajos: Atajo[]; etiqueta: string }) {
  const resumenes = useResumenes()
  const [plegadas, setPlegadas] = useState(false)
  function plegarTodas() {
    window.dispatchEvent(new CustomEvent(EVENTO_TODOS, { detail: { ids: atajos.map((a) => a.id), abrir: plegadas } }))
    setPlegadas(!plegadas)
  }
  function ir(id: string) {
    window.dispatchEvent(new CustomEvent(EVENTO_ABRIR, { detail: id }))
    // Después de abrirla, para que se vea entera.
    requestAnimationFrame(() => {
      const movimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      document.getElementById(`seccion-${id}`)?.scrollIntoView({ behavior: movimiento, block: 'start' })
    })
  }
  return (
    <nav aria-label={etiqueta} className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
      <ul className="flex w-max gap-2 md:w-auto md:flex-wrap">
        {atajos.map((a) => {
          const { numero, aviso } = resumenes[a.id] ?? { numero: null }
          if (a.soloSiHay && !numero) return null
          return (
          <li key={a.id}>
            <button
              type="button"
              onClick={() => ir(a.id)}
              className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-stone-700 shadow-[0_1px_2px_rgb(60_40_20/0.06)] ring-1 ring-stone-900/10"
            >
              <span aria-hidden="true">{a.dibujo}</span>
              {a.texto}
              {numero ? (
                <span
                  className={`min-w-5 rounded-full px-1.5 text-center text-xs leading-5 font-bold ${
                    aviso ? 'bg-red-100 text-red-700' : 'bg-stone-100 text-stone-600'
                  }`}
                >
                  {numero}
                </span>
              ) : null}
            </button>
          </li>
          )
        })}
        {/* Todo plegado: solo los títulos y sus resúmenes, de un vistazo. */}
        <li>
          <button
            type="button"
            onClick={plegarTodas}
            className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold text-stone-600 ring-1 ring-stone-300"
          >
            <span aria-hidden="true">{plegadas ? '⤵️' : '⤴️'}</span>
            {plegadas ? 'Abrir todo' : 'Plegar todo'}
          </button>
        </li>
      </ul>
    </nav>
  )
}
