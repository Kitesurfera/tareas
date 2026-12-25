import { useEffect, useState } from 'react'
import { mensajeDeError } from '../lib/errores'
import { esperarCuidado } from '../lib/plantas'
import { cuandoToca, diasHasta, hoyComoTexto } from '../lib/fechas'
import { enlacesDeFotos } from '../lib/fotos'
import { conocerPlanta, estacionDe, infoEstacion, riegoSugerido, textoRiego } from '../lib/libroBotanico'
import { ir } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { infoCuidado, nombreDeCuidado, type Cuidado, type Planta, type Tarea } from '../lib/tipos'
import { usePublicarResumen } from '../lib/resumenes'
import type { Nombres } from '../lib/useNombres'
import { ConfirmarHecho } from './ConfirmarHecho'
import { avisoError, botonSecundario } from './estilos'
import { FotoPlanta } from './FotoPlanta'
import { BotonHecho, Desplegable, Encargada, Vacio } from './Piezas'
import { TierraHumeda } from './TierraHumeda'

type Fila = {
  planta: Planta
  // El cuidado que toca antes, con su tarea pendiente.
  proximo?: { cuidado: Cuidado; tarea: Tarea }
  // Si el libro dice que en esta estación el riego debería ser otro.
  ajuste?: { cuidado: Cuidado; dias: number }
}

function colorDeFecha(fecha: string): string {
  const dias = diasHasta(fecha)
  if (dias < 0) return 'text-red-700'
  if (dias <= 1) return 'text-amber-700'
  return 'text-stone-600'
}

// En la pestaña Casa: las plantas (con su foto), qué les toca antes y «Hecho».
export function SeccionPlantas({ nombres }: { nombres: Nombres }) {
  const [filas, setFilas] = useState<Fila[] | null>(null)
  // Los riegos que ya tocan (hoy o de antes), para marcarlos de una vez.
  const [riegos, setRiegos] = useState<{ planta: Planta; tarea: Tarea }[]>([])
  const [fotos, setFotos] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  const [marcando, setMarcando] = useState<string | null>(null) // id de la tarea
  const [enviando, setEnviando] = useState(false)
  const [verAjustes, setVerAjustes] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const hoy = hoyComoTexto()

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    Promise.all([
      supabase.from('plantas').select('*').order('nombre'),
      supabase.from('cuidados').select('*'),
      supabase.from('tareas').select('*').not('cuidado_id', 'is', null).eq('completada', false),
    ]).then(async ([plantas, cuidados, tareas]) => {
      if (!vigente) return
      const fallo = plantas.error ?? cuidados.error ?? tareas.error
      if (fallo) return setError(mensajeDeError(fallo))
      const listaCuidados = cuidados.data as Cuidado[]
      const pendientes = (tareas.data as Tarea[]).sort((a, b) =>
        (a.fecha_limite ?? '9999').localeCompare(b.fecha_limite ?? '9999'),
      )
      const hoyAhora = hoyComoTexto()
      const lista = (plantas.data as Planta[]).map((planta): Fila => {
        const tarea = pendientes.find((t) => t.planta_id === planta.id)
        const cuidado = tarea && listaCuidados.find((c) => c.id === tarea.cuidado_id)
        const conocida = conocerPlanta(planta)
        const riego = listaCuidados.find((c) => c.planta_id === planta.id && c.tipo === 'riego')
        const dias = conocida && riego ? riegoSugerido(conocida.ficha, hoyAhora, riego.frecuencia_dias) : null
        return {
          planta,
          proximo: tarea && cuidado ? { tarea, cuidado } : undefined,
          ajuste: riego && dias ? { cuidado: riego, dias } : undefined,
        }
      })
      // Primero las que necesitan algo antes.
      lista.sort((a, b) =>
        (a.proximo?.tarea.fecha_limite ?? '9999').localeCompare(b.proximo?.tarea.fecha_limite ?? '9999'),
      )
      setFilas(lista)
      setRiegos(
        pendientes.flatMap((tarea) => {
          const planta = (plantas.data as Planta[]).find((p) => p.id === tarea.planta_id)
          const esRiego = listaCuidados.some((c) => c.id === tarea.cuidado_id && c.tipo === 'riego')
          return planta && esRiego && tarea.fecha_limite && diasHasta(tarea.fecha_limite) <= 0 ? [{ planta, tarea }] : []
        }),
      )
      const rutas = lista.map((f) => f.planta.foto_ruta).filter((r): r is string => Boolean(r))
      if (rutas.length > 0) {
        const enlaces = await enlacesDeFotos(rutas)
        if (vigente) setFotos(enlaces)
      }
    })
    return () => {
      vigente = false
    }
  }, [recarga])

  async function confirmarHecho(tarea: Tarea, fecha: string) {
    if (!supabase) return
    setEnviando(true)
    setError(null)
    const { error } = await supabase.rpc('completar_tarea', { tarea_id: tarea.id, hecha_el: fecha })
    setEnviando(false)
    if (error) return setError(mensajeDeError(error))
    setMarcando(null)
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

  // Varias plantas regadas hoy, de una vez.
  async function regar(tareas: Tarea[]) {
    if (!supabase) return
    setEnviando(true)
    setError(null)
    setMensaje(null)
    let hechas = 0
    for (const tarea of tareas) {
      const { error } = await supabase.rpc('completar_tarea', { tarea_id: tarea.id, hecha_el: hoyComoTexto() })
      if (error) {
        setError(mensajeDeError(error))
        break
      }
      hechas++
    }
    setEnviando(false)
    if (hechas > 0) setMensaje(hechas === 1 ? '💧 ¡Regada! Ya tiene su próxima fecha.' : `💧 ¡Regadas las ${hechas}! Cada una ya tiene su próxima fecha.`)
    setRecarga((n) => n + 1)
  }

  // Cambia el riego de una o de todas las plantas a lo que dice el libro.
  async function ajustar(ajustes: NonNullable<Fila['ajuste']>[]) {
    if (!supabase || ajustes.length === 0) return
    setEnviando(true)
    setError(null)
    for (const a of ajustes) {
      const { error } = await supabase.from('cuidados').update({ frecuencia_dias: a.dias }).eq('id', a.cuidado.id)
      if (error) {
        setEnviando(false)
        return setError(mensajeDeError(error))
      }
    }
    setEnviando(false)
    setMensaje(ajustes.length === 1 ? '¡Listo! Riego cambiado.' : `¡Listo! Riego cambiado en ${ajustes.length} plantas.`)
    setVerAjustes(false)
    setRecarga((n) => n + 1)
  }

  const estacion = infoEstacion(estacionDe(hoy))
  const conAjuste = (filas ?? []).filter((f) => f.ajuste)
  const atrasadas = (filas ?? []).filter((f) => f.proximo?.tarea.fecha_limite && diasHasta(f.proximo.tarea.fecha_limite) <= 0).length
  const algunaPasada = (filas ?? []).some((f) => f.proximo?.tarea.fecha_limite && diasHasta(f.proximo.tarea.fecha_limite) < 0)
  usePublicarResumen('casa-plantas', filas ? atrasadas : undefined, algunaPasada, filas ? (filas.length === 0 ? 'Ninguna aún' : atrasadas > 0 ? `${atrasadas} para hoy` : 'Al día ✓') : undefined)
  const resumen =
    filas === null
      ? 'Riego, abono, trasplantes…'
      : filas.length === 0
        ? 'Aún no hay ninguna'
        : [
            `${filas.length} ${filas.length === 1 ? 'planta' : 'plantas'}`,
            atrasadas > 0 && `💧 ${atrasadas} para hoy`,
            conAjuste.length > 0 && `${estacion.dibujo} ${conAjuste.length} por ajustar`,
          ]
            .filter(Boolean)
            .join(' · ')

  return (
    <Desplegable id="casa-plantas" dibujo="🪴" titulo="Plantas" resumen={resumen} resumenBaldosa={null} color="plantas">
      {error && <p role="alert" className={`mt-3 ${avisoError}`}>{error}</p>}
      {mensaje && (
        <p role="status" className="mt-3 rounded-xl bg-marca-suave p-3 text-sm text-marca">
          {mensaje}
        </p>
      )}
      {filas === null && !error && <p className="mt-3 text-sm text-stone-400">Cargando…</p>}
      {filas?.length === 0 && (
        <Vacio dibujo="🌱" color="plantas">
          Añade vuestras plantas y la app os recordará cuándo regar, abonar o trasplantar cada una, y a quién
          le toca. Con su ficha del libro, sabréis cómo cuidarla en cada estación.
        </Vacio>
      )}

      {riegos.length > 1 && <RegarVarias key={riegos.map((r) => r.tarea.id).join()} riegos={riegos} nombres={nombres} enviando={enviando} onRegar={regar} />}

      {/* Cambia la estación: el riego de algunas plantas ya no es el que necesitan. */}
      {conAjuste.length > 0 && (
        <div className="mt-3 rounded-2xl bg-plantas p-3 text-sm text-plantas-tinta">
          <p>
            {estacion.dibujo} <strong>Es {estacion.texto.toLowerCase()}</strong>:{' '}
            {conAjuste.length === 1
              ? `${conAjuste[0].planta.nombre} necesita otro riego.`
              : `${conAjuste.length} plantas necesitan otro riego.`}
          </p>
          {!verAjustes ? (
            <button type="button" onClick={() => setVerAjustes(true)} className="mt-1 font-semibold underline">
              Ver qué cambia
            </button>
          ) : (
            <div className="mt-2 flex flex-col gap-2">
              <ul className="flex flex-col gap-1">
                {conAjuste.map((f) => (
                  <li key={f.planta.id}>
                    💧 {f.planta.nombre}: de {textoRiego(f.ajuste!.cuidado.frecuencia_dias)} a <strong>{textoRiego(f.ajuste!.dias)}</strong>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={enviando} onClick={() => ajustar(conAjuste.map((f) => f.ajuste!))} className="rounded-full bg-linear-to-b from-marca to-[#0b5f58] px-4 py-2 text-sm font-semibold text-white shadow-[0_6px_14px_-6px_rgb(15_118_110/0.6)] disabled:opacity-60">
                  {enviando ? 'Cambiando…' : conAjuste.length === 1 ? 'Cambiarlo' : `Cambiar las ${conAjuste.length}`}
                </button>
                <button type="button" onClick={() => setVerAjustes(false)} className="px-3 py-2 text-sm text-stone-600">
                  Ahora no
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {filas && filas.length > 0 && (
        <ul className="mt-2 divide-y divide-stone-100">
          {filas.map(({ planta, proximo }) => {
            const abierto = proximo && marcando === proximo.tarea.id
            const info = proximo && infoCuidado(proximo.cuidado.tipo)
            const encargada =
              proximo && nombres.encargada(proximo.tarea.responsable_id, proximo.tarea.fecha_limite, proximo.tarea)
            const asignada = proximo ? nombres.responsable(proximo.tarea.responsable_id) : null
            return (
              <li key={planta.id} className="py-3">
                <div className="flex items-center gap-2 md:gap-3">
                  <button
                    type="button"
                    onClick={() => ir(`/casa/plantas/${planta.id}`)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <FotoPlanta planta={planta} enlace={planta.foto_ruta ? fotos[planta.foto_ruta] : undefined} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        {planta.nombre}
                        {planta.ubicacion && <span className="font-normal text-stone-500"> · {planta.ubicacion}</span>}
                      </span>
                      {proximo && info && proximo.tarea.fecha_limite ? (
                        <>
                          <span className="block text-sm text-stone-500">
                            {info.dibujo}{' '}
                            {/* En el móvil, el dibujo ya dice qué es (salvo en «otro»). */}
                            <span className={proximo.cuidado.tipo === 'otro' ? '' : 'max-md:sr-only'}>{nombreDeCuidado(proximo.cuidado)} · </span>
                            <span className={`font-medium ${colorDeFecha(proximo.tarea.fecha_limite)}`}>{cuandoToca(proximo.tarea.fecha_limite)}</span>
                          </span>
                          {/* Quien se encarga va a la derecha; aquí, solo si hay algo que contar (un viaje…). */}
                          {encargada !== asignada && <span className="block text-sm text-stone-600">{encargada}</span>}
                          {!encargada && <span className="block text-sm text-stone-500">Sin responsable</span>}
                        </>
                      ) : (
                        <span className="block text-sm text-stone-500">Sin cuidados apuntados</span>
                      )}
                    </span>
                  </button>
                  {proximo && asignada && (
                    <Encargada id={proximo.tarea.responsable_id} nombre={nombres.nombreDe(proximo.tarea.responsable_id) ?? asignada} quien={asignada} />
                  )}
                  {proximo && !abierto && (
                    <BotonHecho
                      toca={Boolean(proximo.tarea.fecha_limite && diasHasta(proximo.tarea.fecha_limite) <= 0)}
                      onClick={() => setMarcando(proximo.tarea.id)}
                    />
                  )}
                </div>
                {abierto && proximo && (
                  <ConfirmarHecho
                    enviando={enviando}
                    onConfirmar={(fecha) => confirmarHecho(proximo.tarea, fecha)}
                    onCancelar={() => setMarcando(null)}
                  >
                    <TierraHumeda cuidado={proximo.cuidado} enviando={enviando} onEsperar={(dias) => esperar(proximo.cuidado, dias)} />
                  </ConfirmarHecho>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <div className={`mt-4 grid gap-2 ${filas && filas.length > 0 ? 'grid-cols-2' : ''}`}>
        {filas && filas.length > 0 && (
          <button type="button" onClick={() => ir('/casa/plantas/libro')} className={botonSecundario}>
            📖 Nuestro libro
          </button>
        )}
        <button type="button" onClick={() => ir('/casa/plantas/nueva')} className={botonSecundario}>
          + Añadir planta
        </button>
      </div>
    </Desplegable>
  )
}

// 💧 Cuando toca regar varias: se marcan todas de una vez. De entrada, las
// vuestras de hoy; las que lleva otra persona se pueden añadir con un toque.
function RegarVarias({
  riegos,
  nombres,
  enviando,
  onRegar,
}: {
  riegos: { planta: Planta; tarea: Tarea }[]
  nombres: Nombres
  enviando: boolean
  onRegar: (tareas: Tarea[]) => void
}) {
  const [abierto, setAbierto] = useState(false)
  // null = aún no se ha tocado nada: las tuyas y las que no son de nadie.
  const [elegidas, setElegidas] = useState<string[] | null>(null)
  const deEntrada = riegos.filter(({ tarea }) => !tarea.responsable_id || nombres.esMia(tarea.responsable_id, tarea.fecha_limite)).map((r) => r.tarea.id)
  const marcadas = elegidas ?? deEntrada
  const seleccion = riegos.filter((r) => marcadas.includes(r.tarea.id)).map((r) => r.tarea)

  return (
    <div className="mt-3 rounded-2xl bg-vencimientos p-3 text-sm text-vencimientos-tinta">
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)} className="flex w-full items-center justify-between gap-2 text-left">
        <span>
          💧 <strong>Toca regar {riegos.length} plantas</strong>
          <span className="block text-xs">Márcalas todas de una vez</span>
        </span>
        <span aria-hidden="true" className={abierto ? 'rotate-180' : ''}>▾</span>
      </button>
      {abierto && (
        <div className="mt-2 flex flex-col gap-2">
          <ul className="flex flex-col">
            {riegos.map(({ planta, tarea }) => {
              const quien = nombres.responsable(tarea.responsable_id)
              return (
                <li key={tarea.id}>
                  <label className="flex min-h-11 items-center gap-3">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-marca"
                      checked={marcadas.includes(tarea.id)}
                      onChange={(e) => setElegidas(e.target.checked ? [...marcadas, tarea.id] : marcadas.filter((id) => id !== tarea.id))}
                    />
                    <span>
                      <span className="font-medium">{planta.nombre}</span>
                      {planta.ubicacion && ` · ${planta.ubicacion}`}
                      {quien && quien !== 'Tú' && ` · ${quien}`}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          <button
            type="button"
            disabled={enviando || seleccion.length === 0}
            onClick={() => onRegar(seleccion)}
            className="self-start rounded-full bg-linear-to-b from-marca to-[#0b5f58] px-4 py-2 text-sm font-semibold text-white shadow-[0_6px_14px_-6px_rgb(15_118_110/0.6)] disabled:opacity-60"
          >
            {enviando ? 'Apuntando…' : seleccion.length === 1 ? '✅ Regada hoy (1)' : `✅ Regadas hoy (${seleccion.length})`}
          </button>
        </div>
      )}
    </div>
  )
}
