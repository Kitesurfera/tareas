import { useRef, useState, type FormEvent } from 'react'
import {
  TIPOS,
  anadirParaVer,
  conEseTitulo,
  ganasDe,
  marcarGanas,
  pedirAlServidor,
  recordarTipo,
  useNombresDeNuestrasPlataformas,
  useParaVer,
  type Nivel,
  type ParaVer,
  type ResultadoTmdb,
  type TipoVer,
} from '../lib/paraVer'
import { volver } from '../lib/ruta'
import { useCamposParaVer } from '../lib/useCamposParaVer'
import { useMiembros } from '../lib/useMiembros'
import { CamposParaVer } from './CamposParaVer'
import { avisoError, botonPrincipal, botonSecundario, campo } from './estilos'
import { TituloSeccion } from './Piezas'
import { AvisoTmdb, SelectorGanas, SelectorTipo } from './PiezasParaVer'
import { ResultadoParaAnadir } from './ResultadoTmdb'

type Props = { hogarId: string; miUserId: string; tipo: TipoVer }

// #/ver/anadir/<pelicula|serie>: buscarla en TMDB (con carátula y dónde
// se puede ver) o añadir cualquiera a mano.
export function PantallaAnadirParaVer({ hogarId, miUserId, tipo: tipoInicial }: Props) {
  const { datos, error, recargar } = useParaVer()
  const { miembros } = useMiembros()
  const [tipo, setTipo] = useState<TipoVer>(tipoInicial)
  const [texto, setTexto] = useState('')
  const [buscando, setBuscando] = useState(false)
  const [resultados, setResultados] = useState<ResultadoTmdb[] | null>(null)
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null)
  // El título con el que se abre el formulario a mano (null = cerrado).
  const [aMano, setAMano] = useState<string | null>(null)
  const [anadida, setAnadida] = useState<{ id: string; titulo: string } | null>(null)
  const [errorGanas, setErrorGanas] = useState<string | null>(null)
  const zonaAMano = useRef<HTMLElement>(null)
  const buscador = useRef<HTMLInputElement>(null)
  const nuestras = useNombresDeNuestrasPlataformas(datos?.plataformas ?? [])
  const yo = miembros?.find((m) => m.user_id === miUserId)

  async function buscar(evento: FormEvent) {
    evento.preventDefault()
    const busqueda = texto.trim()
    if (busqueda.length < 2) return
    setBuscando(true)
    setErrorBusqueda(null)
    try {
      const { resultados } = await pedirAlServidor<{ resultados: ResultadoTmdb[] }>({ accion: 'buscar', tipo, texto: busqueda })
      setResultados(resultados)
    } catch (e) {
      setResultados(null)
      setErrorBusqueda(e instanceof Error ? e.message : 'No se ha podido buscar.')
    } finally {
      setBuscando(false)
    }
  }

  // Con lo que ya se ha escrito en el buscador, para no teclearlo dos veces.
  function escribirla() {
    setAnadida(null)
    setAMano(texto.trim())
    requestAnimationFrame(() => zonaAMano.current?.scrollIntoView({ block: 'start' }))
  }

  function otra() {
    setAnadida(null)
    setErrorGanas(null)
    setTexto('')
    setResultados(null)
    setErrorBusqueda(null)
    buscador.current?.focus()
  }

  async function ponerGanas(nivel: Nivel | null) {
    if (!anadida) return
    const fallo = await marcarGanas(anadida.id, nivel)
    setErrorGanas(fallo)
    if (!fallo) recargar()
  }

  function cambiarTipo(t: TipoVer) {
    setTipo(t)
    setResultados(null)
    setErrorBusqueda(null)
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-3xl lg:px-10 lg:py-10">
      <button type="button" onClick={() => volver('/ver')} className="self-start text-sm font-medium text-marca">
        ← Para ver
      </button>
      <h1 className="text-2xl font-extrabold text-planes-tinta">Añadir {TIPOS[tipo].una}</h1>

      {error && <p role="alert" className={avisoError}>{error}</p>}
      <SelectorTipo tipo={tipo} onCambiar={cambiarTipo} />

      <section className="tarjeta flex flex-col gap-3">
        <TituloSeccion dibujo="🔎" titulo="Buscarla" subtitulo="Con carátula y dónde se puede ver" color="planes" />
        <form onSubmit={buscar} className="flex gap-2" role="search">
          <input
            ref={buscador}
            type="search"
            className={`${campo} min-w-0`}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={tipo === 'pelicula' ? 'Por ejemplo: Vidas pasadas' : 'Por ejemplo: Fleabag'}
            aria-label={`Título de la ${TIPOS[tipo].una}`}
            maxLength={100}
            autoFocus
          />
          <button type="submit" disabled={buscando || texto.trim().length < 2} className={`${botonPrincipal.replace('w-full ', '')} shrink-0`}>
            {buscando ? '…' : 'Buscar'}
          </button>
        </form>
        {errorBusqueda && (
          <div role="alert" className={avisoError}>
            {errorBusqueda}
            <button type="button" onClick={escribirla} className="mt-1 block font-semibold underline">
              Añadirla a mano
            </button>
          </div>
        )}
        {resultados && resultados.length === 0 && <p className="text-sm text-stone-500">No encontramos nada con ese título. Prueba en inglés, o añádela a mano aquí abajo.</p>}
        {resultados && resultados.length > 0 && datos && (
          <ul className="divide-y divide-stone-100" aria-label="Resultados">
            {resultados.map((r) => (
              <ResultadoParaAnadir key={r.tmdb_id} resultado={r} hogarId={hogarId} datos={datos} yo={yo} nuestras={nuestras} pedirPlataformas onCambio={recargar} />
            ))}
          </ul>
        )}
      </section>

      {/* A mano: cualquiera, salga o no en el buscador y esté o no en vuestras plataformas. */}
      <section ref={zonaAMano} className="tarjeta flex scroll-mt-4 flex-col gap-3">
        {anadida ? (
          <div className="flex flex-col gap-3" role="status">
            <p className="font-semibold text-marca">✅ «{anadida.titulo}» ya está en vuestra lista</p>
            {yo && datos && (
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-stone-600">Tus ganas:</span>
                <SelectorGanas nivel={ganasDe(anadida.id, yo.id, datos.ganas)} titulo={anadida.titulo} onElegir={ponerGanas} />
              </span>
            )}
            {errorGanas && <p role="alert" className={avisoError}>{errorGanas}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={otra} className={botonSecundario}>➕ Añadir otra</button>
              <button type="button" onClick={() => volver('/ver')} className={botonSecundario}>Ver la lista</button>
            </div>
          </div>
        ) : aMano !== null ? (
          <FormularioAMano
            key={aMano}
            hogarId={hogarId}
            tipo={tipo}
            titulo={aMano}
            nuestras={nuestras}
            lista={datos?.lista ?? []}
            onCancelar={() => setAMano(null)}
            onListo={(nueva) => {
              setAMano(null)
              setAnadida(nueva)
              recordarTipo(tipo)
              recargar()
            }}
          />
        ) : (
          <>
            <TituloSeccion dibujo="✍️" titulo="Añadirla a mano" subtitulo="Cualquiera, aunque no salga en el buscador ni esté en vuestras plataformas" color="planes" />
            <button type="button" onClick={escribirla} className={botonSecundario}>
              {texto.trim() ? `✍️ Añadir «${texto.trim()}»` : '✍️ Escribirla yo'}
            </button>
          </>
        )}
      </section>

      <AvisoTmdb />
    </main>
  )
}

// Sin TMDB: con el título basta; lo demás es opcional.
function FormularioAMano({
  hogarId,
  tipo,
  titulo,
  nuestras,
  lista,
  onCancelar,
  onListo,
}: {
  hogarId: string
  tipo: TipoVer
  titulo: string
  nuestras: string[]
  lista: ParaVer[]
  onCancelar: () => void
  onListo: (nueva: { id: string; titulo: string }) => void
}) {
  const { estado, setEstado, valor } = useCamposParaVer({ titulo })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const repetida = valor.titulo ? conEseTitulo(lista, tipo, valor.titulo) : null

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    setGuardando(true)
    setError(null)
    const hecho = await anadirParaVer(hogarId, { tipo, ...valor, tmdb_id: null, poster: null, sinopsis: null })
    setGuardando(false)
    if ('error' in hecho) return setError(hecho.error)
    onListo({ id: hecho.id, titulo: valor.titulo })
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4">
      <TituloSeccion dibujo="✍️" titulo="Añadirla a mano" subtitulo="Con el título basta" color="planes" />
      <CamposParaVer estado={estado} onCambio={setEstado} nuestras={nuestras} />
      {repetida && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          Ya tenéis «{repetida.titulo}»{repetida.anio ? ` (${repetida.anio})` : ''} en la lista{repetida.visto ? ', como vista' : ''}. Si es otra distinta, añadidla igual.
        </p>
      )}
      {error && <p role="alert" className={avisoError}>{error}</p>}
      <button type="submit" disabled={guardando || !valor.titulo} className={botonPrincipal}>
        {guardando ? 'Guardando…' : `Añadir ${TIPOS[tipo].una}`}
      </button>
      <button type="button" onClick={onCancelar} className="self-center px-4 py-1 text-sm font-medium text-stone-600">
        Cancelar
      </button>
    </form>
  )
}
