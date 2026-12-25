import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react'
import { colorDePersona, SUAVE, type ColorSuave } from '../lib/colores'
import { abrirDesplegable, EVENTO_ABRIR, useResumenes } from '../lib/resumenes'
import { useEsOrdenador, useModoSeccion, type Seccion } from '../lib/secciones'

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
        pequeno ? 'h-6 w-6 text-[11px]' : 'h-9 w-9 text-sm'
      }`}
    >
      {nombre.charAt(0).toUpperCase()}
    </span>
  )
}

// Quién se encarga de algo, a la derecha de su fila: solo la inicial en su
// color (el nombre se oye con el lector de pantalla y sale con el ratón).
export function Encargada({ id, nombre, quien }: { id: string | null | undefined; nombre: string; quien: string }) {
  return (
    <span title={quien} className="flex h-7 shrink-0 items-center">
      <Avatar id={id} nombre={nombre} pequeno />
      <span className="sr-only">Se encarga: {quien}</span>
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

// «Hecho» de una rutina o una planta: verde fuerte si ya toca; suave si aún
// falta, para que se vea a la primera qué hay que hacer hoy.
export function BotonHecho({ toca, onClick }: { toca: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold transition active:scale-[0.97] md:px-4 ${
        toca
          ? 'bg-linear-to-b from-marca to-[#0b5f58] text-white shadow-[0_6px_14px_-6px_rgb(15_118_110/0.6)]'
          : 'bg-marca-suave/60 text-marca'
      }`}
    >
      Hecho
    </button>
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
// Si es una de las secciones de la pestaña (Secciones.tsx), en el móvil no se
// pliega: se ve entera al tocar su baldosa, sin repetir el título.
export function Desplegable({
  id,
  dibujo,
  titulo,
  resumen,
  resumenAbierto,
  resumenBaldosa,
  color = 'inicio',
  abiertoAlEmpezar = true,
  accion,
  accionSoloAbierto = false,
  selloSoloAncho = false,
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
  // Con baldosas, lo que se ve arriba de la sección (si no, lo de resumenAbierto).
  resumenBaldosa?: ReactNode
  color?: ColorSuave
  abiertoAlEmpezar?: boolean
  // Un botón al lado del título («🙋 Hoy no puedo»), fuera del de abrir y cerrar.
  accion?: ReactNode
  // La acción solo se ve con la tarjeta abierta (como «Mes · Semana» del calendario).
  accionSoloAbierto?: boolean
  // En el móvil, sin el dibujo del título (para que quepa todo en una línea).
  selloSoloAncho?: boolean
  children: ReactNode
  className?: string
  // Para los lectores de pantalla, si el título no lo dice ya.
  etiqueta?: string
}) {
  const modo = useModoSeccion(id)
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
  const alAbrir = resumenAbierto !== undefined ? resumenAbierto : resumen
  const resumenVisible = abierto ? alAbrir : resumen

  if (modo !== 'tarjeta') {
    const arriba = resumenBaldosa !== undefined ? resumenBaldosa : alAbrir
    return (
      <section id={`seccion-${id}`} aria-label={etiqueta} hidden={modo === 'oculta'} className={`tarjeta animate-aparecer scroll-mt-4 ${className}`}>
        <h2 className="sr-only">{titulo}</h2>
        {(arriba || accion) && (
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-sm text-stone-600">{arriba}</p>
            {accion}
          </div>
        )}
        {children}
      </section>
    )
  }

  return (
    <section id={`seccion-${id}`} aria-label={etiqueta} className={`tarjeta scroll-mt-4 ${className}`}>
      <div className="flex items-center gap-2">
        {/* Toda la cabecera abre y cierra al tocarla. Para el teclado y los
            lectores de pantalla, el título es un encabezado con su botón (el
            clic del botón llega hasta aquí). */}
        <div className="flex min-w-0 flex-1 cursor-pointer items-center gap-3" onClick={() => cambiar(!abierto)}>
          <span
            aria-hidden="true"
            className={`${selloSoloAncho && abierto ? 'max-md:hidden ' : ''}flex h-11 w-11 shrink-0 -rotate-6 items-center justify-center rounded-2xl text-2xl ${SUAVE[color]}`}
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
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500 transition-transform ${abierto ? 'rotate-180' : ''} ${
            selloSoloAncho && abierto ? 'max-[359px]:hidden' : ''
          }`}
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

// En el ordenador: botones arriba de una pestaña para ir directa a cada sección (y abrirla).
// El número de cada uno lo dice su sección (usePublicarResumen).
export function BarraAtajos({ atajos, etiqueta }: { atajos: Seccion[]; etiqueta: string }) {
  const resumenes = useResumenes()
  const [plegadas, setPlegadas] = useState(false)
  const ordenador = useEsOrdenador()
  function plegarTodas() {
    window.dispatchEvent(new CustomEvent(EVENTO_TODOS, { detail: { ids: atajos.map((a) => a.id), abrir: plegadas } }))
    setPlegadas(!plegadas)
  }
  // En el móvil y la tablet están las baldosas (Secciones.tsx).
  if (!ordenador) return null
  return (
    <nav aria-label={etiqueta}>
      <ul className="flex flex-wrap gap-2">
        {atajos.map((a) => {
          const { numero, aviso } = resumenes[a.id] ?? { numero: null }
          if (a.soloSiHay && !numero) return null
          return (
          <li key={a.id}>
            <button
              type="button"
              onClick={() => abrirDesplegable(a.id)}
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
