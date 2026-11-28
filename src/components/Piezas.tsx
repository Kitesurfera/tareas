import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react'
import { colorDePersona, SUAVE, type ColorSuave } from '../lib/colores'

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
  color = 'inicio',
  abiertoAlEmpezar = true,
  children,
  className = '',
}: {
  // Para recordarla y para los atajos (la sección es «#seccion-<id>»).
  id: string
  dibujo: string
  titulo: ReactNode
  // Lo que se ve debajo del título (abierta o cerrada).
  resumen?: ReactNode
  color?: ColorSuave
  abiertoAlEmpezar?: boolean
  children: ReactNode
  className?: string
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

  // Un atajo de la barra la abre.
  useEffect(() => {
    const alPedir = (e: Event) => {
      if ((e as CustomEvent<string>).detail === id) cambiar(true)
    }
    window.addEventListener(EVENTO_ABRIR, alPedir)
    return () => window.removeEventListener(EVENTO_ABRIR, alPedir)
  })

  return (
    <section id={`seccion-${id}`} className={`tarjeta scroll-mt-4 ${className}`}>
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={idContenido}
        onClick={() => cambiar(!abierto)}
        className="flex w-full items-center gap-3 text-left"
      >
        <span
          aria-hidden="true"
          className={`flex h-11 w-11 shrink-0 -rotate-6 items-center justify-center rounded-2xl text-2xl ${SUAVE[color]}`}
        >
          {dibujo}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg leading-tight font-bold">{titulo}</span>
          {resumen && <span className="block text-sm text-stone-500">{resumen}</span>}
        </span>
        <span
          aria-hidden="true"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500 transition-transform ${abierto ? 'rotate-180' : ''}`}
        >
          ▾
        </span>
      </button>
      <div id={idContenido} hidden={!abierto}>
        {abierto && children}
      </div>
    </section>
  )
}

export type Atajo = { id: string; dibujo: string; texto: string; numero?: number | null; aviso?: boolean }

// Botones arriba de una pestaña para ir directa a cada sección (y abrirla).
export function BarraAtajos({ atajos, etiqueta }: { atajos: Atajo[]; etiqueta: string }) {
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
        {atajos.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              onClick={() => ir(a.id)}
              className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-stone-700 shadow-[0_1px_2px_rgb(60_40_20/0.06)] ring-1 ring-stone-900/10"
            >
              <span aria-hidden="true">{a.dibujo}</span>
              {a.texto}
              {a.numero ? (
                <span
                  className={`min-w-5 rounded-full px-1.5 text-center text-xs leading-5 font-bold ${
                    a.aviso ? 'bg-red-100 text-red-700' : 'bg-stone-100 text-stone-600'
                  }`}
                >
                  {a.numero}
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
