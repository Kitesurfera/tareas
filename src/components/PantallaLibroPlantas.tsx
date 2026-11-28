import { useEffect, useRef, useState, type ReactNode } from 'react'
import { mensajeDeError } from '../lib/errores'
import { hoyComoTexto } from '../lib/fechas'
import { enlacesDeFotos } from '../lib/fotos'
import { conocerPlanta, estacionDe, infoEstacion, textoMinima, textoRiego, type Humedad, type Luz } from '../lib/libroBotanico'
import { ir, reemplazar, volver } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import type { Planta } from '../lib/tipos'
import { avisoError, botonPrincipal, botonSecundario } from './estilos'
import { FotoPlanta } from './FotoPlanta'
import { Vacio } from './Piezas'

const LUZ_CORTA: Record<Luz, string> = {
  sol: 'Sol directo',
  mucha: 'Mucha luz',
  media: 'Luz, sin sol directo',
  poca: 'Aguanta poca luz',
}
const HUMEDAD_CORTA: Record<Humedad, string> = {
  baja: 'Ambiente seco',
  media: 'Humedad normal',
  alta: 'Le gusta la humedad',
}

// El papel de las páginas (crema, con un borde suave).
const PAPEL = 'rounded-3xl bg-[#fffdf7] p-5 shadow-[0_1px_2px_rgb(60_40_20/0.04),0_10px_24px_-14px_rgb(60_40_20/0.22)] ring-1 ring-[#e9dfc9]'

// #/casa/plantas/libro (el índice) y #/casa/plantas/libro/<id> (su página):
// «📖 Nuestro libro de plantas», solo con las vuestras, una por página.
export function PantallaLibroPlantas({ id }: { id?: string }) {
  const [plantas, setPlantas] = useState<Planta[] | null>(null)
  const [fotos, setFotos] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const hoy = hoyComoTexto()
  const estacion = infoEstacion(estacionDe(hoy))

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    supabase
      .from('plantas')
      .select('*')
      .order('nombre')
      .then(async ({ data, error }) => {
        if (!vigente) return
        if (error) return setError(mensajeDeError(error))
        const lista = data as Planta[]
        setPlantas(lista)
        const rutas = lista.flatMap((p) => (p.foto_ruta ? [p.foto_ruta] : []))
        if (rutas.length > 0) {
          const enlaces = await enlacesDeFotos(rutas)
          if (vigente) setFotos(enlaces)
        }
      })
    return () => {
      vigente = false
    }
  }, [])

  const indice = plantas && id ? plantas.findIndex((p) => p.id === id) : -1
  const planta = indice >= 0 ? plantas![indice] : null

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-3xl lg:px-10 lg:py-10">
      <button type="button" onClick={() => volver('/casa')} className="self-start text-sm font-medium text-marca">
        ← Casa
      </button>

      {error && <p role="alert" className={avisoError}>{error}</p>}
      {plantas === null && !error && <p className="text-center text-stone-400">Cargando…</p>}

      {plantas && !planta && (
        <Indice plantas={plantas} fotos={fotos} estacion={`${estacion.dibujo} ${estacion.texto}`} noEncontrada={Boolean(id)} />
      )}

      {plantas && planta && (
        <Pagina
          key={planta.id}
          planta={planta}
          foto={planta.foto_ruta ? fotos[planta.foto_ruta] : undefined}
          numero={indice + 1}
          total={plantas.length}
          hoy={hoy}
          anterior={indice > 0 ? plantas[indice - 1].id : null}
          siguiente={indice < plantas.length - 1 ? plantas[indice + 1].id : null}
        />
      )}
    </main>
  )
}

// La portada y el índice.
function Indice({ plantas, fotos, estacion, noEncontrada }: { plantas: Planta[]; fotos: Record<string, string>; estacion: string; noEncontrada: boolean }) {
  return (
    <section className={PAPEL}>
      <header className="border-b border-[#efe6d2] pb-4 text-center">
        <p aria-hidden="true" className="text-5xl">📖</p>
        <h1 className="mt-2 font-serif text-3xl font-bold text-plantas-tinta">Nuestro libro de plantas</h1>
        <p className="text-sm text-stone-500">
          {plantas.length === 0 ? 'Aún sin páginas' : `${plantas.length} ${plantas.length === 1 ? 'planta' : 'plantas'} · ${estacion}`}
        </p>
      </header>

      {noEncontrada && <p className="mt-3 text-center text-sm text-stone-500">Esa planta ya no está en el libro.</p>}

      {plantas.length === 0 ? (
        <div className="mt-4 flex flex-col gap-3">
          <Vacio dibujo="🌱" color="plantas">
            Cada planta que añadáis tendrá aquí su página: su foto, su nombre científico y cómo cuidarla en cada estación.
          </Vacio>
          <button type="button" onClick={() => ir('/casa/plantas/nueva')} className={botonPrincipal}>
            + Añadir la primera planta
          </button>
        </div>
      ) : (
        <>
          <h2 className="mt-4 text-sm font-semibold tracking-wide text-stone-500 uppercase">Índice</h2>
          <ol className="mt-1 divide-y divide-[#efe6d2]">
            {plantas.map((p, i) => {
              const conocida = conocerPlanta(p)
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => ir(`/casa/plantas/libro/${p.id}`)} className="flex w-full items-center gap-3 py-3 text-left">
                    <FotoPlanta planta={p} enlace={p.foto_ruta ? fotos[p.foto_ruta] : undefined} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{p.nombre}</span>
                      <span className="block truncate font-serif text-sm text-stone-500 italic">
                        {conocida?.ficha.cientifico || p.tipo || 'Sin identificar'}
                      </span>
                    </span>
                    <span className="shrink-0 font-serif text-sm text-stone-400">pág. {i + 1}</span>
                  </button>
                </li>
              )
            })}
          </ol>
          <button type="button" onClick={() => ir('/casa/plantas/nueva')} className={`mt-4 ${botonSecundario}`}>
            + Añadir planta
          </button>
        </>
      )}
    </section>
  )
}

function Cuadro({ dibujo, titulo, children }: { dibujo: string; titulo: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/70 p-3 ring-1 ring-[#efe6d2]">
      <p className="text-xs font-semibold text-stone-500">
        <span aria-hidden="true">{dibujo}</span> {titulo}
      </p>
      <p className="mt-0.5 text-sm font-medium text-stone-800">{children}</p>
    </div>
  )
}

// Una página: la lámina de la planta y lo que necesita ahora.
function Pagina({
  planta,
  foto,
  numero,
  total,
  hoy,
  anterior,
  siguiente,
}: {
  planta: Planta
  foto?: string
  numero: number
  total: number
  hoy: string
  anterior: string | null
  siguiente: string | null
}) {
  const conocida = conocerPlanta(planta)
  const ficha = conocida?.ficha
  const estacion = infoEstacion(estacionDe(hoy))
  const toque = useRef<{ x: number; y: number } | null>(null)
  const pasar = (otra: string | null) => otra && reemplazar(`/casa/plantas/libro/${otra}`)

  // Pasar página deslizando el dedo a un lado.
  function alSoltar(x: number, y: number) {
    const inicio = toque.current
    toque.current = null
    if (!inicio) return
    const dx = x - inicio.x
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(y - inicio.y) * 1.5) return
    pasar(dx < 0 ? siguiente : anterior)
  }

  // Con el teclado: flechas a izquierda y derecha.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowRight' && siguiente) reemplazar(`/casa/plantas/libro/${siguiente}`)
      if (e.key === 'ArrowLeft' && anterior) reemplazar(`/casa/plantas/libro/${anterior}`)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [anterior, siguiente])

  return (
    <>
      <article
        className={`${PAPEL} animate-aparecer`}
        aria-label={`Página ${numero} de ${total}: ${planta.nombre}`}
        onTouchStart={(e) => (toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={(e) => alSoltar(e.changedTouches[0].clientX, e.changedTouches[0].clientY)}
      >
        <div className="rounded-2xl ring-1 ring-[#efe6d2] ring-offset-4 ring-offset-[#fffdf7]">
          <FotoPlanta planta={planta} enlace={foto} tamano="grande" />
        </div>

        <header className="mt-4 text-center">
          <h1 className="text-3xl font-extrabold text-plantas-tinta">{planta.nombre}</h1>
          {ficha?.cientifico && <p className="font-serif text-lg text-stone-600 italic">{ficha.cientifico}</p>}
          <p className="text-sm text-stone-500">
            {[ficha && ficha.comun !== planta.nombre ? ficha.comun : !ficha ? planta.tipo : null, ficha?.familia, planta.ubicacion && `📍 ${planta.ubicacion}`]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {ficha?.origen && <p className="text-sm text-stone-500">🌍 {ficha.origen}</p>}
        </header>

        {ficha ? (
          <>
            <h2 className="mt-5 text-center font-serif text-lg text-stone-700 italic">
              {estacion.dibujo} Sus cuidados en {estacion.texto.toLowerCase()}
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Cuadro dibujo="☀️" titulo="Luz">{LUZ_CORTA[ficha.luz]}</Cuadro>
              <Cuadro dibujo="💧" titulo="Riego">{textoRiego(ficha.riego[estacion.valor]).replace(/^./, (c) => c.toUpperCase())}</Cuadro>
              <Cuadro dibujo="🌡️" titulo="Frío">{textoMinima(ficha.minima)}</Cuadro>
              <Cuadro dibujo="💦" titulo="Humedad">{HUMEDAD_CORTA[ficha.humedad]}</Cuadro>
            </div>
            <p className="mt-4 border-l-4 border-plantas pl-3 font-serif text-stone-700 italic">«{ficha.consejo}»</p>
            {conocida?.deLaIA && <p className="mt-2 text-xs text-stone-500">✨ Cuidados buscados por la IA: pueden tener algún error.</p>}
          </>
        ) : (
          <p className="mt-5 rounded-2xl bg-white/70 p-3 text-center text-sm text-stone-600 ring-1 ring-[#efe6d2]">
            🌿 Aún no sabemos cómo cuidarla. En su ficha podéis buscar sus cuidados con la IA.
          </p>
        )}

        {planta.notas && (
          <div className="mt-4">
            <p className="text-xs font-semibold text-stone-500">Vuestras notas</p>
            <p className="whitespace-pre-line text-stone-700">{planta.notas}</p>
          </div>
        )}

        <button type="button" onClick={() => ir(`/casa/plantas/${planta.id}`)} className={`mt-5 ${botonSecundario}`}>
          Ver su ficha y sus cuidados ›
        </button>

        <p className="mt-4 text-center font-serif text-sm text-stone-400">— {numero} —</p>
      </article>

      <nav aria-label="Pasar página" className="grid grid-cols-3 items-center gap-2">
        <button
          type="button"
          onClick={() => pasar(anterior)}
          disabled={!anterior}
          className="rounded-full px-3 py-2.5 text-sm font-semibold text-plantas-tinta ring-1 ring-stone-300 disabled:opacity-30"
        >
          ‹ Anterior
        </button>
        <button type="button" onClick={() => reemplazar('/casa/plantas/libro')} className="rounded-full px-3 py-2.5 text-sm font-semibold text-stone-600">
          📖 Índice
        </button>
        <button
          type="button"
          onClick={() => pasar(siguiente)}
          disabled={!siguiente}
          className="rounded-full px-3 py-2.5 text-sm font-semibold text-plantas-tinta ring-1 ring-stone-300 disabled:opacity-30"
        >
          Siguiente ›
        </button>
      </nav>
    </>
  )
}
