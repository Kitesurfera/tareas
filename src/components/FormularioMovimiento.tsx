import { useEffect, useState, type FormEvent } from 'react'
import {
  calcularMeses,
  CATEGORIAS_CASA,
  CATEGORIAS_INGRESO,
  CATEGORIAS_TRABAJO,
  dinero,
  leerImporte,
  mesDe,
  repartirExtra,
  repartoDeAjustes,
  type Reparto,
  type TipoMovimiento,
} from '../lib/dinero'
import { mensajeDeError } from '../lib/errores'
import { hoyComoTexto } from '../lib/fechas'
import { reemplazar, volver } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { avisarDineroCambiado, useDinero } from '../lib/useDinero'
import { useMiembros } from '../lib/useMiembros'
import { avisoError, botonPrincipal, campo, estiloChip } from './estilos'

const TITULOS: Record<TipoMovimiento, { nuevo: string; editar: string; dibujo: string }> = {
  pago_casa: { nuevo: 'Pago de casa', editar: 'Editar pago de casa', dibujo: '🛒' },
  ingreso: { nuevo: 'Ingreso', editar: 'Editar ingreso', dibujo: '💶' },
  gasto_trabajo: { nuevo: 'Gasto de trabajo', editar: 'Editar gasto de trabajo', dibujo: '✈️' },
  colchon: { nuevo: 'Colchón', editar: 'Editar colchón', dibujo: '🐷' },
  ahorros: { nuevo: 'Tu saldo real', editar: 'Editar saldo real', dibujo: '🏦' },
}

type Fila = {
  id: string
  miembro_id: string
  tipo: TipoMovimiento
  categoria: string | null
  importe: number
  fecha: string
  concepto: string | null
  extra: boolean
  reparto: Reparto | null
}

// #/dinero/nuevo/<tipo>(/<importe>) y #/dinero/movimientos/<id>
// (#/dinero/extra es un ingreso extra, con su reparto).
export function PantallaMovimiento({
  hogarId,
  miUserId,
  tipo: tipoNuevo,
  id,
  importeInicial,
  extraInicial = false,
}: {
  hogarId: string
  miUserId: string
  tipo?: TipoMovimiento
  id?: string
  importeInicial?: string
  extraInicial?: boolean
}) {
  const [fila, setFila] = useState<Fila | null | undefined>(id ? undefined : null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase || !id) return
    let vigente = true
    supabase
      .from('movimientos_dinero')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!vigente) return
        if (error) return setError(mensajeDeError(error))
        setFila(data ? ({ ...data, importe: Number(data.importe) } as Fila) : null)
      })
    return () => {
      vigente = false
    }
  }, [id])

  if (error) return <Aviso texto={error} />
  if (id && fila === undefined) return <Aviso texto="Cargando…" />
  if (id && !fila) return <Aviso texto="No encontramos este movimiento." />
  const tipo = fila?.tipo ?? tipoNuevo ?? 'pago_casa'
  return <Formulario key={id ?? tipo} hogarId={hogarId} miUserId={miUserId} tipo={tipo} fila={fila ?? undefined} importeInicial={importeInicial} extraInicial={extraInicial} />
}

function Aviso({ texto }: { texto: string }) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md items-center justify-center px-5 text-center text-stone-500 md:max-w-2xl md:px-6 lg:max-w-xl lg:px-10">
      {texto}
    </main>
  )
}

function Formulario({
  hogarId,
  miUserId,
  tipo,
  fila,
  importeInicial,
  extraInicial,
}: {
  hogarId: string
  miUserId: string
  tipo: TipoMovimiento
  fila?: Fila
  importeInicial?: string
  extraInicial: boolean
}) {
  const { miembros } = useMiembros()
  const dineroHogar = useDinero()
  const editando = Boolean(fila)
  const yo = miembros?.find((m) => m.user_id === miUserId)?.id ?? null
  const categorias = tipo === 'pago_casa' ? CATEGORIAS_CASA : tipo === 'ingreso' ? CATEGORIAS_INGRESO : tipo === 'gasto_trabajo' ? CATEGORIAS_TRABAJO : []
  const [categoria, setCategoria] = useState<string | null>(fila?.categoria ?? categorias[0]?.valor ?? null)
  const [importeTexto, setImporteTexto] = useState(fila ? String(Math.abs(fila.importe)).replace('.', ',') : (importeInicial ?? ''))
  const [sacar, setSacar] = useState(fila ? fila.importe < 0 : false)
  const [quien, setQuien] = useState<string | null>(fila?.miembro_id ?? null)
  const [fecha, setFecha] = useState(fila?.fecha ?? hoyComoTexto())
  const [concepto, setConcepto] = useState(fila?.concepto ?? '')
  const [extra, setExtra] = useState(fila?.extra ?? extraInicial)
  const [reparto, setReparto] = useState<Reparto | null>(fila?.reparto ?? null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const persona = quien ?? yo
  const importe = leerImporte(importeTexto)
  const datos = dineroHogar.estado === 'listo' ? dineroHogar.datos : null
  const repartoUsado = reparto ?? (datos ? repartoDeAjustes(datos.ajustes) : { casa: 25, colchon: 50, comun: 10, personal: 15 })
  const sumaReparto = repartoUsado.casa + repartoUsado.colchon + repartoUsado.comun + repartoUsado.personal
  // Lo que le falta al colchón ahora (para el reparto de lo extra).
  const faltaColchon = (() => {
    if (!datos) return 0
    const hoy = hoyComoTexto()
    const ahora = calcularMeses(datos, mesDe(hoy), hoy).at(-1)
    return ahora ? Math.max(0, ahora.objetivoColchon - ahora.colchon) : 0
  })()
  const vistaReparto = tipo === 'ingreso' && extra && importe && importe > 0 && sumaReparto === 100 ? repartirExtra(importe, repartoUsado, editando ? 0 : faltaColchon) : null
  const titulos = TITULOS[tipo]

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    if (!supabase) return
    if (!persona) return setError('Elige de quién es.')
    if (importe === null || importe < 0 || (tipo !== 'ahorros' && importe === 0)) return setError('Escribe un importe (por ejemplo, 52,30).')
    if (importe > 10000000) return setError('Ese importe es demasiado grande.')
    if (!fecha) return setError('Elige la fecha.')
    if (categorias.length > 0 && !categoria) return setError('Elige qué es.')
    if (tipo === 'ingreso' && extra && sumaReparto !== 100) return setError(`Los porcentajes del reparto tienen que sumar 100 (ahora suman ${sumaReparto}).`)
    setGuardando(true)
    setError(null)
    const datosFila = {
      miembro_id: persona,
      categoria: categorias.length > 0 ? categoria : null,
      importe: tipo === 'colchon' && sacar ? -importe : importe,
      fecha,
      concepto: concepto.trim() || null,
      extra: tipo === 'ingreso' && extra,
      reparto: tipo === 'ingreso' && extra ? repartoUsado : null,
    }
    const { error } = fila
      ? await supabase.from('movimientos_dinero').update(datosFila).eq('id', fila.id)
      : await supabase.from('movimientos_dinero').insert({ hogar_id: hogarId, tipo, ...datosFila })
    if (error) {
      setGuardando(false)
      return setError(mensajeDeError(error))
    }
    // Lo extra que va al colchón, también se apunta en el colchón.
    if (!fila && vistaReparto && vistaReparto.colchon > 0) {
      const { error: errorColchon } = await supabase.from('movimientos_dinero').insert({
        hogar_id: hogarId,
        miembro_id: persona,
        tipo: 'colchon',
        importe: vistaReparto.colchon,
        fecha,
        concepto: 'De un ingreso extra',
      })
      if (errorColchon) {
        setGuardando(false)
        return setError(`El ingreso se ha guardado, pero no lo del colchón: ${mensajeDeError(errorColchon)}`)
      }
    }
    avisarDineroCambiado()
    if (fila) volver('/dinero/movimientos')
    else reemplazar('/vencimientos')
  }

  async function borrar() {
    if (!supabase || !fila) return
    if (!window.confirm('¿Borrar este movimiento? No se puede deshacer.')) return
    setGuardando(true)
    const { error } = await supabase.from('movimientos_dinero').delete().eq('id', fila.id)
    if (error) {
      setGuardando(false)
      return setError(mensajeDeError(error))
    }
    avisarDineroCambiado()
    volver('/dinero/movimientos')
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-xl lg:px-10 lg:py-10">
      <button type="button" onClick={() => volver('/vencimientos')} className="self-start text-sm font-medium text-marca">
        ← Cancelar
      </button>
      <h1 className="text-2xl font-extrabold text-vencimientos-tinta">
        <span aria-hidden="true">{tipo === 'ingreso' && extra ? '✨' : titulos.dibujo}</span>{' '}
        {editando ? titulos.editar : tipo === 'ingreso' && extra ? 'Ingreso extra' : titulos.nuevo}
      </h1>

      <form onSubmit={guardar} className="tarjeta flex flex-col gap-5">
        {categorias.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-medium text-stone-700">¿Qué es?</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {categorias.map((c) => (
                <button
                  key={c.valor}
                  type="button"
                  aria-pressed={categoria === c.valor}
                  onClick={() => setCategoria(c.valor)}
                  className={`flex flex-col items-center gap-0.5 rounded-2xl px-2 py-2.5 text-xs font-semibold ring-1 transition ${
                    categoria === c.valor ? 'bg-vencimientos text-vencimientos-tinta ring-vencimientos-tinta/40' : 'bg-white text-stone-700 ring-stone-200'
                  }`}
                >
                  <span aria-hidden="true" className="text-2xl">{c.dibujo}</span>
                  {c.texto}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {tipo === 'colchon' && (
          <div className="grid grid-cols-2 gap-1 rounded-full bg-stone-200 p-1" role="group" aria-label="Poner o sacar">
            {[
              [false, '🐷 Poner'],
              [true, '💸 Sacar'],
            ].map(([valor, texto]) => (
              <button
                key={String(valor)}
                type="button"
                aria-pressed={sacar === valor}
                onClick={() => setSacar(valor as boolean)}
                className={`rounded-full px-3 py-2 text-sm font-medium ${sacar === valor ? 'bg-white text-marca shadow-sm' : 'text-stone-600'}`}
              >
                {texto as string}
              </button>
            ))}
          </div>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-stone-700">
            {tipo === 'ahorros' ? '¿Cuánto tienes ahorrado hoy en el banco?' : 'Importe'}
          </span>
          <span className="relative">
            <input
              className={`${campo} pr-10 text-2xl font-bold`}
              inputMode="decimal"
              value={importeTexto}
              onChange={(e) => setImporteTexto(e.target.value)}
              placeholder="0"
              aria-label="Importe en euros"
              required
            />
            <span aria-hidden="true" className="absolute top-1/2 right-4 -translate-y-1/2 text-xl text-stone-400">
              €
            </span>
          </span>
          {tipo === 'ahorros' && (
            <span className="text-xs text-stone-500">Desde hoy, tus ahorros se calculan a partir de esta cifra (sin contar el colchón común).</span>
          )}
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium text-stone-700">
            {tipo === 'pago_casa' ? '¿Quién ha pagado?' : tipo === 'colchon' ? '¿Quién?' : '¿De quién?'}
          </legend>
          <div className="flex flex-wrap gap-2">
            {(miembros ?? []).map((m) => (
              <button key={m.id} type="button" aria-pressed={persona === m.id} onClick={() => setQuien(m.id)} className={estiloChip(persona === m.id)}>
                {m.nombre_visible}
                {m.user_id === miUserId && ' (tú)'}
              </button>
            ))}
          </div>
        </fieldset>

        {tipo === 'ingreso' && (
          <label className="flex items-center gap-3 rounded-xl bg-stone-50 p-3 font-medium">
            <input type="checkbox" className="h-5 w-5 accent-marca" checked={extra} onChange={(e) => setExtra(e.target.checked)} />
            ✨ Es un ingreso extra (no estaba previsto)
          </label>
        )}

        {tipo === 'ingreso' && extra && (
          <fieldset className="flex flex-col gap-3 rounded-2xl bg-vencimientos/50 p-4">
            <legend className="sr-only">Reparto del ingreso extra</legend>
            <p className="text-sm font-semibold text-vencimientos-tinta">Así se reparte</p>
            {(
              [
                ['casa', '🏠', 'Casa'],
                ['colchon', '🐷', 'Colchón *'],
                ['comun', '🎈', 'Bolsa común'],
                ['personal', '🎁', 'Su bolsa'],
              ] as const
            ).map(([clave, dibujo, texto]) => (
              <div key={clave} className="flex items-center gap-2 text-sm">
                <span aria-hidden="true" className="text-lg">{dibujo}</span>
                <span className="flex-1">{texto}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1 text-center"
                  value={repartoUsado[clave]}
                  onChange={(e) => setReparto({ ...repartoUsado, [clave]: Math.max(0, Math.min(100, Math.round(e.target.valueAsNumber || 0))) })}
                  aria-label={`${texto}: porcentaje`}
                />
                <span className="w-3 text-stone-500">%</span>
                <strong className="w-20 text-right">
                  {vistaReparto ? dinero(clave === 'colchon' ? vistaReparto.colchon + vistaReparto.ahorros : vistaReparto[clave]) : '—'}
                </strong>
              </div>
            ))}
            <p className="text-xs text-stone-500">* Cuando el colchón está lleno, esa parte se queda en sus ahorros.</p>
            {sumaReparto !== 100 && <p className="text-sm font-medium text-red-700">Suman {sumaReparto} %: tienen que sumar 100.</p>}
            {vistaReparto && vistaReparto.ahorros > 0 && (
              <p className="text-xs text-stone-600">
                🐷 Al colchón solo {dinero(vistaReparto.colchon)} (con eso se llena); {dinero(vistaReparto.ahorros)} se quedan en tus ahorros.
              </p>
            )}
            {vistaReparto && vistaReparto.colchon > 0 && !editando && (
              <p className="text-xs text-stone-600">Al guardarlo, lo del colchón se apunta solo.</p>
            )}
          </fieldset>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-stone-700">Fecha</span>
          <input type="date" className={campo} value={fecha} onChange={(e) => setFecha(e.target.value)} min="2000-01-01" max="2099-12-31" required />
        </label>

        {tipo !== 'ahorros' && (
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-stone-700">
              Nota <span className="font-normal text-stone-400">(opcional)</span>
            </span>
            <input
              className={campo}
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
              maxLength={80}
              placeholder={tipo === 'ingreso' ? 'Segunda en la final' : tipo === 'gasto_trabajo' ? 'Viaje a la competición' : ''}
            />
          </label>
        )}

        {error && <p role="alert" className={avisoError}>{error}</p>}

        <button type="submit" disabled={guardando || !miembros} className={botonPrincipal}>
          {guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Apuntar'}
        </button>
      </form>

      {editando && (
        <button type="button" onClick={borrar} disabled={guardando} className="self-center px-4 py-2 text-sm font-medium text-red-700">
          Borrar movimiento
        </button>
      )}
    </main>
  )
}
