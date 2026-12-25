import { useEffect, useState, type ReactNode } from 'react'
import { mensajeDeError } from '../lib/errores'
import { cuandoToca, diasHasta, fechaCorta, hoyComoTexto, textoFrecuencia } from '../lib/fechas'
import { enlacesDeFotos } from '../lib/fotos'
import {
  consejosDeAhora,
  conocerPlanta,
  enLosMeses,
  ESTACIONES,
  estacionDe,
  HUMEDAD_CORTA,
  INICIALES_MESES,
  infoEstacion,
  LUZ_CORTA,
  nombreDelMes,
  riegoSugerido,
  sitioDe,
  TEXTO_HUMEDAD,
  TEXTO_LUZ,
  textoAbono,
  textoMinima,
  textoRiego,
  type Conocimiento,
  type Consejo,
  type Ficha,
} from '../lib/libroBotanico'
import { buscarFichaConIA, esperarCuidado } from '../lib/plantas'
import { ir, volver } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { infoCuidado, nombreDeCuidado, type Cuidado, type Planta, type Tarea } from '../lib/tipos'
import { useNombres } from '../lib/useNombres'
import { useEsOrdenador } from '../lib/secciones'
import { usePaginaDePlanta } from '../lib/wikipedia'
import { ConfirmarHecho } from './ConfirmarHecho'
import { avisoError, botonPrincipal, botonSecundario } from './estilos'
import { FotoPlanta } from './FotoPlanta'
import { BotonHecho, Desplegable, Etiqueta, TituloSeccion } from './Piezas'
import { TierraHumeda } from './TierraHumeda'

type Props = {
  id: string
  miUserId: string
}

type Datos = {
  planta: Planta | null
  cuidados: { cuidado: Cuidado; pendiente?: Tarea }[]
}

function colorDeFecha(fecha: string): string {
  const dias = diasHasta(fecha)
  if (dias < 0) return 'text-red-700'
  if (dias <= 1) return 'text-amber-700'
  return 'text-stone-600'
}

// #/casa/plantas/<id>: la ficha de una planta como la página de un libro de
// botánica (su foto, cómo se cuida y qué toca ahora) y sus cuidados.
export function PantallaFichaPlanta({ id, miUserId }: Props) {
  const nombres = useNombres(miUserId)
  const [datos, setDatos] = useState<Datos | null>(null)
  const [foto, setFoto] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  const [marcando, setMarcando] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    Promise.all([
      supabase.from('plantas').select('*').eq('id', id).maybeSingle(),
      supabase.from('cuidados').select('*').eq('planta_id', id).order('creado_en'),
      supabase.from('tareas').select('*').eq('planta_id', id).eq('completada', false),
    ]).then(async ([planta, cuidados, tareas]) => {
      if (!vigente) return
      const fallo = planta.error ?? cuidados.error ?? tareas.error
      if (fallo) return setError(mensajeDeError(fallo))
      const pendientes = tareas.data as Tarea[]
      const lista = (cuidados.data as Cuidado[]).map((cuidado) => ({
        cuidado,
        pendiente: pendientes.find((t) => t.cuidado_id === cuidado.id),
      }))
      lista.sort((a, b) =>
        (a.pendiente?.fecha_limite ?? '9999').localeCompare(b.pendiente?.fecha_limite ?? '9999'),
      )
      const encontrada = planta.data as Planta | null
      setDatos({ planta: encontrada, cuidados: lista })
      if (encontrada?.foto_ruta) {
        const enlaces = await enlacesDeFotos([encontrada.foto_ruta])
        if (vigente) setFoto(enlaces[encontrada.foto_ruta])
      } else setFoto(undefined)
    })
    return () => {
      vigente = false
    }
  }, [id, recarga])

  async function confirmarHecho(cuidado: Cuidado, tarea: Tarea, fecha: string) {
    if (!supabase) return
    setEnviando(true)
    setError(null)
    const { error } = await supabase.rpc('completar_tarea', { tarea_id: tarea.id, hecha_el: fecha })
    setEnviando(false)
    if (error) return setError(mensajeDeError(error))
    setMarcando(null)
    setMensaje(`¡Apuntado! ${nombreDeCuidado(cuidado)} ya tiene su próxima fecha.`)
    setRecarga((n) => n + 1)
  }

  // 💧 La tierra aún está húmeda: se deja para dentro de unos días.
  async function esperar(cuidado: Cuidado, dias: number) {
    setEnviando(true)
    setError(null)
    const fallo = await esperarCuidado(cuidado.id, dias)
    setEnviando(false)
    if (fallo) return setError(fallo)
    setMarcando(null)
    setMensaje(`👌 Os lo recordaremos en ${dias} días.`)
    setRecarga((n) => n + 1)
  }

  async function cambiarRiego(cuidado: Cuidado, dias: number) {
    if (!supabase) return
    setEnviando(true)
    setError(null)
    const { error } = await supabase.from('cuidados').update({ frecuencia_dias: dias }).eq('id', cuidado.id)
    setEnviando(false)
    if (error) return setError(mensajeDeError(error))
    setMensaje(`Listo: ahora el riego es ${textoRiego(dias)}. La próxima fecha ya está cambiada.`)
    setRecarga((n) => n + 1)
  }

  const planta = datos?.planta
  const conocida = planta ? conocerPlanta(planta) : null
  const hoy = hoyComoTexto()

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-6xl lg:px-10 lg:py-10">
      <button type="button" onClick={() => volver('/casa')} className="self-start text-sm font-medium text-marca">
        ← Casa
      </button>

      {datos === null && !error && <p className="text-center text-stone-400">Cargando…</p>}
      {error && <p role="alert" className={avisoError}>{error}</p>}
      {datos && !planta && <p className="text-center text-stone-500">No encontramos esta planta en tu hogar.</p>}

      {planta && datos && (
        // En el ordenador: la lámina y su ficha a la izquierda; lo de ahora y
        // los cuidados a la derecha.
        <div className="contents lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-6">
          {/* En el móvil van en este orden (order-…); en el ordenador, cada
              columna en el suyo (lg:order-none). */}
          <div className="contents lg:flex lg:flex-col lg:gap-5">
            <Lamina planta={planta} foto={foto} conocida={conocida} />
            {conocida ? (
              <FichaDelLibro planta={planta} conocida={conocida} hoy={hoy} onOtraVez={() => setRecarga((n) => n + 1)} />
            ) : (
              <BuscarConIA planta={planta} onEncontrada={() => setRecarga((n) => n + 1)} />
            )}
          </div>

          <div className="contents lg:flex lg:flex-col lg:gap-5">
            {mensaje && (
              <p role="status" className="order-2 rounded-2xl bg-marca-suave p-3 text-sm text-marca lg:order-none">
                {mensaje}
              </p>
            )}

            <section className="tarjeta order-2 lg:order-none">
              <TituloSeccion dibujo="💧" titulo="Cuidados" subtitulo="Cada uno os avisa cuando toca" color="plantas" />

              {datos.cuidados.length === 0 && (
                <p className="mt-3 text-stone-500">
                  Añade el riego (y, si quieres, el abono o el trasplante). La app calculará cuándo toca cada uno.
                </p>
              )}

              {datos.cuidados.length > 0 && (
                <ul className="mt-2 divide-y divide-stone-100">
                  {datos.cuidados.map(({ cuidado, pendiente }) => {
                    const info = infoCuidado(cuidado.tipo)
                    const abierto = pendiente && marcando === pendiente.id
                    const encargada = nombres.responsable(cuidado.responsable_id)
                    const notaViaje = pendiente ? nombres.notaViaje(pendiente.responsable_id, pendiente.fecha_limite) : null
                    return (
                      <li key={cuidado.id} className="py-3">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => ir(`/cuidados/${cuidado.id}/editar`)}
                            className="flex flex-1 items-start gap-3 text-left"
                            aria-label={`Editar ${nombreDeCuidado(cuidado)}`}
                          >
                            <span aria-hidden="true" className="text-2xl leading-none">{info.dibujo}</span>
                            <span className="flex-1">
                              <span className="block font-medium">{nombreDeCuidado(cuidado)}</span>
                              <span className="block text-sm text-stone-500">
                                {textoFrecuencia(cuidado.frecuencia_dias).replace('cada', 'Cada')} · última vez: {cuandoToca(cuidado.fecha_ultima).toLowerCase()}
                              </span>
                              {pendiente?.fecha_limite && (
                                <span className={`block text-sm font-medium ${colorDeFecha(pendiente.fecha_limite)}`}>
                                  Próxima: {fechaCorta(pendiente.fecha_limite)} · {cuandoToca(pendiente.fecha_limite)}
                                </span>
                              )}
                              <span className="block text-sm text-stone-500">
                                {encargada === 'Tú' ? 'Te encargas tú' : encargada ? `Se encarga ${encargada}` : 'Sin responsable'}
                              </span>
                              {notaViaje && <span className="block text-sm text-stone-600">{notaViaje}</span>}
                              {cuidado.notas && <span className="block text-sm text-stone-600">{cuidado.notas}</span>}
                            </span>
                          </button>
                          {pendiente && !abierto && (
                            <BotonHecho
                              toca={Boolean(pendiente.fecha_limite && diasHasta(pendiente.fecha_limite) <= 0)}
                              onClick={() => {
                                setMarcando(pendiente.id)
                                setMensaje(null)
                              }}
                            />
                          )}
                        </div>
                        {abierto && pendiente && (
                          <ConfirmarHecho
                            enviando={enviando}
                            onConfirmar={(fecha) => confirmarHecho(cuidado, pendiente, fecha)}
                            onCancelar={() => setMarcando(null)}
                          >
                            <TierraHumeda cuidado={cuidado} enviando={enviando} onEsperar={(dias) => esperar(cuidado, dias)} />
                          </ConfirmarHecho>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}

              <button
                type="button"
                onClick={() => ir(`/casa/plantas/${planta.id}/cuidados/nuevo`)}
                className={`mt-4 ${botonSecundario}`}
              >
                + Añadir cuidado
              </button>
            </section>

            {conocida && (
              <SugerenciasDelLibro
                planta={planta}
                ficha={conocida.ficha}
                cuidados={datos.cuidados.map((c) => c.cuidado)}
                hoy={hoy}
                enviando={enviando}
                onCambiarRiego={cambiarRiego}
              />
            )}

            {conocida && <ConsejosDeAhora planta={planta} ficha={conocida.ficha} hoy={hoy} />}

            {planta.notas && (
              <section className="tarjeta order-6 lg:order-none">
                <h2 className="text-sm text-stone-500">Vuestras notas</h2>
                <p className="whitespace-pre-line">{planta.notas}</p>
              </section>
            )}

            <button
              type="button"
              onClick={() => ir(`/casa/plantas/${planta.id}/editar`)}
              className={`order-7 lg:order-none ${botonSecundario}`}
            >
              ✏️ Editar planta (foto, tipo, sitio…)
            </button>
          </div>
        </div>
      )}
    </main>
  )
}

// ---------------------------------------------------------------------
// La lámina: la foto, el nombre y su nombre científico
// ---------------------------------------------------------------------

function Lamina({
  planta,
  foto,
  conocida,
}: {
  planta: Planta
  foto?: string
  conocida: Conocimiento
}) {
  const wiki = usePaginaDePlanta(planta)
  const ficha = conocida?.ficha
  const estacion = infoEstacion(estacionDe(hoyComoTexto()))
  return (
    <header className="order-1 rounded-3xl bg-[#fffdf7] p-4 lg:order-none shadow-[0_1px_2px_rgb(60_40_20/0.04),0_10px_24px_-14px_rgb(60_40_20/0.22)] ring-1 ring-[#e9dfc9]">
      <div className="rounded-2xl ring-1 ring-[#efe6d2] ring-offset-4 ring-offset-[#fffdf7]">
        <FotoPlanta planta={planta} enlace={foto} tamano="grande" />
      </div>
      {!foto && wiki?.imagenGrande && (
        <p className="mt-2 text-right text-xs text-stone-500">
          Foto de su especie:{' '}
          <a href={wiki.creditoFoto ?? wiki.enlace} target="_blank" rel="noreferrer" className="underline">
            Wikimedia Commons
          </a>
        </p>
      )}
      <div className="mt-3 text-center">
        <h1 className="text-3xl font-extrabold text-plantas-tinta">{planta.nombre}</h1>
        {ficha?.cientifico && (
          <p className="font-serif text-lg text-stone-600 italic">{ficha.cientifico}</p>
        )}
        <p className="text-sm text-stone-500">
          {[ficha && ficha.comun !== planta.nombre ? ficha.comun : !ficha ? planta.tipo : null, ficha?.familia].filter(Boolean).join(' · ')}
        </p>
        {ficha?.origen && <p className="text-sm text-stone-500">🌍 {ficha.origen}</p>}
        <button type="button" onClick={() => ir(`/casa/plantas/libro/${planta.id}`)} className="mt-2 text-sm font-semibold text-plantas-tinta">
          📖 Verla en vuestro libro
        </button>
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {planta.ubicacion && <Etiqueta className="bg-stone-100 text-stone-700">📍 {planta.ubicacion}</Etiqueta>}
          <Etiqueta className="bg-plantas text-plantas-tinta">
            {estacion.dibujo} {estacion.texto}
          </Etiqueta>
        </div>
      </div>
      {ficha && (
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="De un vistazo">
          <DeUnVistazo dibujo="💧" titulo={`Riego en ${estacion.texto.toLowerCase()}`} valor={textoRiego(ficha.riego[estacion.valor]).replace(' (o menos)', '')} />
          <DeUnVistazo dibujo="☀️" titulo="Luz" valor={LUZ_CORTA[ficha.luz]} />
          <DeUnVistazo dibujo="🌡️" titulo="Aguanta hasta" valor={`${ficha.minima} °C`} />
          <DeUnVistazo dibujo="💦" titulo="Humedad" valor={HUMEDAD_CORTA[ficha.humedad]} />
        </dl>
      )}
    </header>
  )
}

function DeUnVistazo({ dibujo, titulo, valor }: { dibujo: string; titulo: string; valor: string }) {
  return (
    <div className="rounded-xl bg-plantas/60 px-2 py-2 text-center">
      <dt className="text-xs text-stone-600">
        <span aria-hidden="true">{dibujo}</span> {titulo}
      </dt>
      <dd className="text-sm font-semibold text-plantas-tinta first-letter:uppercase">{valor}</dd>
    </div>
  )
}

// ---------------------------------------------------------------------
// Lo que el libro propone cambiar en vuestros cuidados (según la estación)
// ---------------------------------------------------------------------

function SugerenciasDelLibro({
  planta,
  ficha,
  cuidados,
  hoy,
  enviando,
  onCambiarRiego,
}: {
  planta: Planta
  ficha: Ficha
  cuidados: Cuidado[]
  hoy: string
  enviando: boolean
  onCambiarRiego: (cuidado: Cuidado, dias: number) => void
}) {
  const estacion = infoEstacion(estacionDe(hoy))
  const mes = Number(hoy.slice(5, 7))
  const riego = cuidados.find((c) => c.tipo === 'riego')
  const sugerido = riego ? riegoSugerido(ficha, hoy, riego.frecuencia_dias) : null
  const ideal = ficha.riego[estacionDe(hoy)]
  const tieneAbono = cuidados.some((c) => c.tipo === 'abono')
  const tocaAbono = ficha.abono && (enLosMeses(mes, ficha.abono.desde, ficha.abono.hasta) || enLosMeses((mes % 12) + 1, ficha.abono.desde, ficha.abono.hasta))

  const filas: ReactNode[] = []
  if (riego && sugerido) {
    filas.push(
      <li key="riego" className="flex flex-col gap-2">
        <p>
          💧 En {estacion.texto.toLowerCase()}, esta planta se riega más o menos <strong>{textoRiego(sugerido)}</strong>, y
          la tenéis {textoRiego(riego.frecuencia_dias)}.
        </p>
        <button type="button" disabled={enviando} onClick={() => onCambiarRiego(riego, sugerido)} className={botonPrincipal}>
          Cambiar el riego a {textoRiego(sugerido)}
        </button>
      </li>,
    )
  }
  if (!riego) {
    filas.push(
      <li key="sin-riego" className="flex flex-col gap-2">
        <p>💧 Aún no tiene riego apuntado. Ahora le va bien {textoRiego(ideal)}.</p>
        <button type="button" onClick={() => ir(`/casa/plantas/${planta.id}/cuidados/nuevo/riego/${ideal}`)} className={botonSecundario}>
          + Añadir el riego ({textoRiego(ideal)})
        </button>
      </li>,
    )
  }
  if (ficha.abono && tocaAbono && !tieneAbono) {
    filas.push(
      <li key="abono" className="flex flex-col gap-2">
        <p>🌱 Agradece abono {textoRiego(ficha.abono.cada)}, de {nombreDelMes(ficha.abono.desde)} a {nombreDelMes(ficha.abono.hasta)}.</p>
        <button type="button" onClick={() => ir(`/casa/plantas/${planta.id}/cuidados/nuevo/abono/${ficha.abono!.cada}`)} className={botonSecundario}>
          + Añadir el abono
        </button>
      </li>,
    )
  }
  if (filas.length === 0) return null
  return (
    <section className="tarjeta order-3 bg-linear-to-b from-plantas/60 to-white lg:order-none">
      <TituloSeccion dibujo="💡" titulo="Os proponemos" subtitulo={`Para esta estación (${estacion.texto.toLowerCase()})`} color="plantas" />
      <ul className="mt-3 flex flex-col gap-4 text-stone-700">{filas}</ul>
    </section>
  )
}

// ---------------------------------------------------------------------
// Qué toca ahora (estación) y en su sitio
// ---------------------------------------------------------------------

function ListaConsejos({ consejos }: { consejos: Consejo[] }) {
  return (
    <ul className="mt-3 flex flex-col gap-2">
      {consejos.map((c) => (
        <li
          key={c.texto}
          className={`flex gap-3 rounded-2xl p-3 text-sm ${c.aviso ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200' : 'bg-stone-50 text-stone-700'}`}
        >
          <span aria-hidden="true" className="text-lg leading-5">{c.dibujo}</span>
          <span>{c.texto}</span>
        </li>
      ))}
    </ul>
  )
}

function ConsejosDeAhora({ planta, ficha, hoy }: { planta: Planta; ficha: Ficha; hoy: string }) {
  const { estacion, sitio } = consejosDeAhora(ficha, hoy, planta.ubicacion)
  const info = infoEstacion(estacionDe(hoy))
  const ordenador = useEsOrdenador()
  const avisos = [...estacion, ...sitio].filter((c) => c.aviso).length
  return (
    <>
      <Desplegable
        id="planta-ahora"
        dibujo={info.dibujo}
        abiertoAlEmpezar={ordenador || avisos > 0}
        titulo={`Ahora, en ${info.texto.toLowerCase()}`}
        resumen={avisos > 0 ? `⚠️ ${avisos === 1 ? '1 cosa importante' : `${avisos} cosas importantes`}` : `${estacion.length} consejos para esta época`}
        color="plantas"
        className="order-4 lg:order-none"
      >
        <ListaConsejos consejos={estacion} />
      </Desplegable>
      <Desplegable
        id="planta-sitio"
        dibujo="📍"
        abiertoAlEmpezar={ordenador}
        titulo={planta.ubicacion ? `En su sitio: ${planta.ubicacion.toLowerCase()}` : 'En su sitio'}
        resumen={planta.ubicacion ? (sitio.length > 0 ? `${sitio.length} ${sitio.length === 1 ? 'consejo' : 'consejos'}` : 'Está bien ahí') : 'Dinos dónde está'}
        color="plantas"
        className="order-4 lg:order-none"
      >
        {sitio.length > 0 && <ListaConsejos consejos={sitio} />}
        {sitio.length === 0 && planta.ubicacion && (
          <p className="mt-3 text-sm text-stone-600">
            {sitioDe(planta.ubicacion) === 'fuera' ? 'Fuera' : 'Dentro de casa'} le va bien. {TEXTO_LUZ[ficha.luz]}
          </p>
        )}
        {!planta.ubicacion && (
          <div className="mt-3 flex flex-col gap-2 text-sm text-stone-600">
            <p>Si nos dices dónde está (el salón, la terraza, el baño…), te diremos qué tener en cuenta ahí.</p>
            <button type="button" onClick={() => ir(`/casa/plantas/${planta.id}/editar`)} className={botonSecundario}>
              📍 Decir dónde está
            </button>
          </div>
        )}
      </Desplegable>
    </>
  )
}

// ---------------------------------------------------------------------
// La ficha del libro
// ---------------------------------------------------------------------

function Dato({ dibujo, titulo, children }: { dibujo: string; titulo: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 py-3">
      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-plantas text-lg">
        {dibujo}
      </span>
      <div className="min-w-0 flex-1 text-sm text-stone-700">
        <h3 className="font-semibold text-stone-900">{titulo}</h3>
        {children}
      </div>
    </div>
  )
}

function FichaDelLibro({
  planta,
  conocida,
  hoy,
  onOtraVez,
}: {
  planta: Planta
  conocida: NonNullable<Conocimiento>
  hoy: string
  onOtraVez: () => void
}) {
  const { ficha, deLaIA } = conocida
  const estacionHoy = estacionDe(hoy)
  const mes = Number(hoy.slice(5, 7))
  const ordenador = useEsOrdenador()
  const [buscando, setBuscando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function otraVez() {
    if (!deLaIA) return
    setBuscando(true)
    setError(null)
    const resultado = await buscarFichaConIA(planta.id, (ficha as { para?: string }).para ?? ficha.comun)
    setBuscando(false)
    if (resultado.error) return setError(resultado.error)
    onOtraVez()
  }

  return (
    <Desplegable
      id="planta-ficha"
      dibujo="📖"
      abiertoAlEmpezar={ordenador}
      titulo="Su ficha"
      resumen={deLaIA ? `${ficha.comun} · ✨ la ha buscado la IA` : `${ficha.comun} · cómo cuidarla`}
      color="plantas"
      className="order-5 lg:order-none"
    >
      <div className="mt-2 divide-y divide-stone-100">
        <Dato dibujo="☀️" titulo="Luz">{TEXTO_LUZ[ficha.luz]}</Dato>
        <Dato dibujo="💧" titulo="Riego">
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ESTACIONES.map((e) => {
              const ahora = e.valor === estacionHoy
              return (
                <li
                  key={e.valor}
                  className={`rounded-xl p-2 text-center ${ahora ? 'bg-plantas font-semibold text-plantas-tinta ring-2 ring-plantas-tinta/30' : 'bg-stone-50'}`}
                >
                  <span className="block text-base" aria-hidden="true">{e.dibujo}</span>
                  <span className="block text-xs">{e.texto}{ahora && ' (ahora)'}</span>
                  <span className="block">{textoRiego(ficha.riego[e.valor])}</span>
                </li>
              )
            })}
          </ul>
          <p className="mt-2">{ficha.comoRegar ?? 'Riega cuando la tierra de arriba esté seca, y sin dejar agua en el plato.'}</p>
        </Dato>
        <Dato dibujo="🌱" titulo="Abono">{textoAbono(ficha.abono)}</Dato>
        <Dato dibujo="🌡️" titulo="Temperatura">{textoMinima(ficha.minima)}</Dato>
        <Dato dibujo="💦" titulo="Humedad">{TEXTO_HUMEDAD[ficha.humedad]}</Dato>
        {ficha.trasplante && <Dato dibujo="🪴" titulo="Trasplante">{ficha.trasplante}</Dato>}
        {ficha.poda && <Dato dibujo="✂️" titulo="Poda">{ficha.poda}</Dato>}
        <Dato dibujo="⭐" titulo="El truco">{ficha.consejo}</Dato>
        <Dato dibujo="📅" titulo="Su año">
          <SuAnio ficha={ficha} mes={mes} />
        </Dato>
      </div>

      <DeLaWikipedia planta={planta} />

      {deLaIA && (
        <div className="mt-3 rounded-2xl bg-stone-50 p-3 text-sm text-stone-600">
          <p>✨ Esta ficha la ha escrito la IA y puede equivocarse. Si algo no te cuadra, fíate de la etiqueta de la tienda o de tu vivero.</p>
          {error && <p role="alert" className={`mt-2 ${avisoError}`}>{error}</p>}
          <button type="button" onClick={otraVez} disabled={buscando} className="mt-2 font-semibold text-marca">
            {buscando ? '✨ Buscando…' : '↻ Buscar otra vez'}
          </button>
        </div>
      )}
      {!deLaIA && (
        <p className="mt-3 text-xs text-stone-500">
          Los días de riego son orientativos: la regla de oro es tocar la tierra.
        </p>
      )}
    </Desplegable>
  )
}

// Los 12 meses: cuándo florece y cuándo se abona.
function SuAnio({ ficha, mes }: { ficha: Ficha; mes: number }) {
  const meses = Array.from({ length: 12 }, (_, i) => i + 1)
  const flor = (m: number) => ficha.flor && enLosMeses(m, ficha.flor[0], ficha.flor[1])
  const abono = (m: number) => ficha.abono && enLosMeses(m, ficha.abono.desde, ficha.abono.hasta)
  return (
    <div className="mt-2">
      <ol className="grid grid-cols-12 gap-0.5" aria-label="Su año, mes a mes">
        {meses.map((m) => (
          <li
            key={m}
            className={`flex flex-col items-center gap-0.5 rounded-md py-1 ${m === mes ? 'bg-plantas ring-1 ring-plantas-tinta/40' : ''}`}
            aria-label={`${nombreDelMes(m)}${flor(m) ? ', flor' : ''}${abono(m) ? ', abono' : ''}${m === mes ? ' (ahora)' : ''}`}
          >
            <span aria-hidden="true" className={`text-xs ${m === mes ? 'font-bold text-plantas-tinta' : 'text-stone-500'}`}>
              {INICIALES_MESES[m - 1]}
            </span>
            <span aria-hidden="true" className={`h-1.5 w-full rounded-full ${flor(m) ? 'bg-pink-300' : 'bg-transparent'}`} />
            <span aria-hidden="true" className={`h-1.5 w-full rounded-full ${abono(m) ? 'bg-lime-500' : 'bg-transparent'}`} />
          </li>
        ))}
      </ol>
      <p className="mt-1.5 flex flex-wrap gap-3 text-xs text-stone-500">
        {ficha.flor && (
          <span className="flex items-center gap-1">
            <span aria-hidden="true" className="h-1.5 w-4 rounded-full bg-pink-300" /> Flor ({nombreDelMes(ficha.flor[0])} a {nombreDelMes(ficha.flor[1])})
          </span>
        )}
        {ficha.abono && (
          <span className="flex items-center gap-1">
            <span aria-hidden="true" className="h-1.5 w-4 rounded-full bg-lime-500" /> Abono
          </span>
        )}
        {!ficha.flor && !ficha.abono && <span>Sin flor ni abono que destacar.</span>}
      </p>
    </div>
  )
}

// La descripción de la Wikipedia (ya la ha pedido la lámina: está guardada en el móvil).
function DeLaWikipedia({ planta }: { planta: Planta }) {
  const [abierta, setAbierta] = useState(false)
  const contexto = usePaginaDePlanta(planta)
  if (!contexto?.extracto) return null
  return (
    <div className="mt-3 rounded-2xl bg-[#fffdf7] p-3 ring-1 ring-[#efe6d2]">
      <button type="button" aria-expanded={abierta} onClick={() => setAbierta(!abierta)} className="flex w-full items-center justify-between text-left text-sm font-semibold text-stone-700">
        <span>📚 Qué dice la Wikipedia</span>
        <span aria-hidden="true" className={abierta ? 'rotate-180' : ''}>▾</span>
      </button>
      {abierta && (
        <div className="mt-2 text-sm text-stone-700">
          <p>{contexto.extracto}</p>
          <a href={contexto.enlace} target="_blank" rel="noreferrer" className="mt-1 inline-block font-semibold text-marca">
            Leer más en la Wikipedia →
          </a>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// No está en el libro: ✨ que la busque la IA
// ---------------------------------------------------------------------

function BuscarConIA({ planta, onEncontrada }: { planta: Planta; onEncontrada: () => void }) {
  const texto = (planta.tipo?.trim() || planta.nombre.trim()).slice(0, 80)
  const [buscando, setBuscando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function buscar() {
    setBuscando(true)
    setError(null)
    const resultado = await buscarFichaConIA(planta.id, texto)
    setBuscando(false)
    if (resultado.error) return setError(resultado.error)
    onEncontrada()
  }

  return (
    <section className="tarjeta order-4 lg:order-none">
      <TituloSeccion dibujo="🌿" titulo="¿Cómo se cuida?" subtitulo={`Aún no conocemos «${texto}»`} color="plantas" />
      <p className="mt-3 text-sm text-stone-600">
        La IA puede buscar cómo se cuida: su luz, el riego en cada estación, el abono y el frío que aguanta. Se guarda en la
        planta para las dos. Solo se le manda «{texto}».
      </p>
      {!planta.tipo && (
        <p className="mt-2 text-sm text-stone-600">
          💡 Si «{planta.nombre}» es un mote, escribe antes qué planta es en{' '}
          <button type="button" onClick={() => ir(`/casa/plantas/${planta.id}/editar`)} className="font-semibold text-marca underline">
            Editar
          </button>{' '}
          (lo que pone en la etiqueta de la tienda).
        </p>
      )}
      {error && <p role="alert" className={`mt-3 ${avisoError}`}>{error}</p>}
      <button type="button" onClick={buscar} disabled={buscando} className={`mt-4 ${botonPrincipal}`}>
        {buscando ? '✨ Buscando sus cuidados…' : '✨ Buscar sus cuidados con la IA'}
      </button>
    </section>
  )
}
