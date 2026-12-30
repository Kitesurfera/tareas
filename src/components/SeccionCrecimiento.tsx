import { useEffect, useState, type FormEvent } from 'react'
import { mensajeDeError } from '../lib/errores'
import { fechaCorta, hoyComoTexto } from '../lib/fechas'
import { estaEnCamino, formatoCm, leerCm, type Hijo, type Medida } from '../lib/hijos'
import { formatoKg, leerKg } from '../lib/peso'
import { usePublicarResumen } from '../lib/resumenes'
import { supabase } from '../lib/supabase'
import { avisoError, botonPrincipal, botonSecundario, campoBase, estiloChip } from './estilos'
import { GraficaPeso } from './GraficaPeso'
import { Desplegable } from './Piezas'

const EN_LA_LISTA = 4

// 📏 Peso y altura (con uno de los dos basta), con su gráfica.
export function SeccionCrecimiento({ hijo, hogarId }: { hijo: Hijo; hogarId: string }) {
  const [medidas, setMedidas] = useState<Medida[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  const [abierto, setAbierto] = useState(false)
  const [kgTexto, setKgTexto] = useState('')
  const [cmTexto, setCmTexto] = useState('')
  const [fecha, setFecha] = useState(hoyComoTexto)
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [ver, setVer] = useState<'cm' | 'kg'>('cm')
  const [verTodas, setVerTodas] = useState(false)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    supabase
      .from('medidas_hijo')
      .select('id, fecha, kg, cm')
      .eq('hijo_id', hijo.id)
      .order('fecha')
      .then(({ data, error }) => {
        if (!vigente) return
        setError(error ? mensajeDeError(error) : null)
        if (data) setMedidas((data as Medida[]).map((m) => ({ ...m, kg: m.kg === null ? null : Number(m.kg), cm: m.cm === null ? null : Number(m.cm) })))
      })
    return () => {
      vigente = false
    }
  }, [hijo.id, recarga])

  const conCm = (medidas ?? []).filter((m) => m.cm !== null)
  const conKg = (medidas ?? []).filter((m) => m.kg !== null)
  const cm = conCm[conCm.length - 1]
  const kg = conKg[conKg.length - 1]
  const resumen = medidas ? [cm && formatoCm(cm.cm!), kg && formatoKg(kg.kg!)].filter(Boolean).join(' · ') || 'Apuntar' : undefined
  usePublicarResumen('hijo-crece', medidas ? medidas.length : undefined, false, resumen)

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    if (!supabase || !medidas) return
    const nuevoKg = kgTexto.trim() ? leerKg(kgTexto) : undefined
    const nuevoCm = cmTexto.trim() ? leerCm(cmTexto) : undefined
    if (nuevoKg === undefined && nuevoCm === undefined) return setErrorForm('Escribe la altura, el peso o los dos.')
    if (nuevoCm === null) return setErrorForm('Escribe la altura en centímetros, por ejemplo 112.')
    if (nuevoKg === null || (nuevoKg !== undefined && nuevoKg >= 300)) return setErrorForm('Escribe el peso en kilos, por ejemplo 18,5.')
    if (!fecha || fecha > hoyComoTexto() || fecha < hijo.fecha_nacimiento) return setErrorForm(`Elige un día entre su nacimiento y hoy.`)
    setGuardando(true)
    setErrorForm(null)
    const datos = { ...(nuevoKg !== undefined && { kg: nuevoKg }), ...(nuevoCm !== undefined && { cm: nuevoCm }) }
    const yaHabia = medidas.find((m) => m.fecha === fecha)
    const { error } = yaHabia
      ? await supabase.from('medidas_hijo').update(datos).eq('id', yaHabia.id)
      : await supabase.from('medidas_hijo').insert({ hogar_id: hogarId, hijo_id: hijo.id, fecha, ...datos })
    setGuardando(false)
    if (error) return setErrorForm(mensajeDeError(error))
    setKgTexto('')
    setCmTexto('')
    setFecha(hoyComoTexto())
    setAbierto(false)
    setRecarga((n) => n + 1)
  }

  async function borrar(m: Medida) {
    if (!supabase || !window.confirm(`¿Borrar lo apuntado el ${fechaCorta(m.fecha)}?`)) return
    const { error } = await supabase.from('medidas_hijo').delete().eq('id', m.id)
    if (error) return setError(mensajeDeError(error))
    setRecarga((n) => n + 1)
  }

  // La gráfica: de lo elegido, si hay dos o más; si no, de lo otro.
  const cual = ver === 'cm' ? (conCm.length >= 2 ? 'cm' : 'kg') : conKg.length >= 2 ? 'kg' : 'cm'
  const enGrafica = (cual === 'cm' ? conCm : conKg).map((m) => ({ id: m.id, fecha: m.fecha, kg: (cual === 'cm' ? m.cm : m.kg)! }))
  const historial = [...(medidas ?? [])].reverse()

  return (
    <Desplegable id="hijo-crece" dibujo="📏" titulo="Peso y altura" resumen={resumen === 'Apuntar' ? 'Sin apuntar' : resumen} resumenBaldosa={null} color="vencimientos">
      <div className="mt-2 flex flex-col gap-3">
        {error && <p role="alert" className={avisoError}>{error}</p>}
        {(cm || kg) && (
          <dl className="grid grid-cols-2 gap-2 text-center">
            {[
              { que: 'Altura', valor: cm && formatoCm(cm.cm!), dia: cm?.fecha },
              { que: 'Peso', valor: kg && formatoKg(kg.kg!), dia: kg?.fecha },
            ].map(({ que, valor, dia }) => (
              <div key={que} className="rounded-2xl bg-vencimientos/60 p-3">
                <dt className="text-sm text-stone-600">{que}</dt>
                <dd className="text-xl font-bold text-vencimientos-tinta">{valor ?? '—'}</dd>
                {dia && <dd className="text-xs text-stone-500">{fechaCorta(dia)}</dd>}
              </div>
            ))}
          </dl>
        )}
        {medidas?.length === 0 && (
          <p className="text-sm text-stone-600">{estaEnCamino(hijo.fecha_nacimiento) ? 'Cuando nazca, aquí veréis cómo crece.' : 'Apunta lo que pesa y mide en cada revisión y verás cómo crece.'}</p>
        )}
        {conCm.length >= 2 && conKg.length >= 2 && (
          <div className="flex gap-2">
            <button type="button" aria-pressed={cual === 'cm'} onClick={() => setVer('cm')} className={estiloChip(cual === 'cm', true)}>
              Altura
            </button>
            <button type="button" aria-pressed={cual === 'kg'} onClick={() => setVer('kg')} className={estiloChip(cual === 'kg', true)}>
              Peso
            </button>
          </div>
        )}
        {enGrafica.length >= 2 && (
          <GraficaPeso key={`${cual}${enGrafica.length}`} pesos={enGrafica} nombreMascota={hijo.nombre} {...(cual === 'cm' && { que: 'de la altura', formato: formatoCm })} />
        )}

        {medidas && !abierto && !estaEnCamino(hijo.fecha_nacimiento) && (
          <button type="button" onClick={() => setAbierto(true)} className={botonSecundario}>
            + Apuntar peso y altura
          </button>
        )}
        {abierto && (
          <form onSubmit={guardar} className="flex flex-col gap-3 rounded-2xl bg-stone-50 p-4">
            <div className="flex flex-wrap gap-3">
              <label className="flex min-w-24 flex-1 flex-col gap-1 text-sm font-medium text-stone-700">
                Altura (cm)
                <input inputMode="decimal" autoComplete="off" placeholder="112" value={cmTexto} onChange={(e) => setCmTexto(e.target.value)} className={`w-full ${campoBase}`} />
              </label>
              <label className="flex min-w-24 flex-1 flex-col gap-1 text-sm font-medium text-stone-700">
                Peso (kg)
                <input inputMode="decimal" autoComplete="off" placeholder="18,5" value={kgTexto} onChange={(e) => setKgTexto(e.target.value)} className={`w-full ${campoBase}`} />
              </label>
              <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm font-medium text-stone-700">
                Día
                <input type="date" value={fecha} min={hijo.fecha_nacimiento} max={hoyComoTexto()} onChange={(e) => setFecha(e.target.value)} className={`w-full ${campoBase}`} />
              </label>
            </div>
            {errorForm && <p role="alert" className={avisoError}>{errorForm}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setAbierto(false)
                  setErrorForm(null)
                }}
                className={`${botonSecundario} flex-1`}
              >
                Cancelar
              </button>
              <button type="submit" disabled={guardando} className={`${botonPrincipal} flex-1`}>
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        )}

        {historial.length > 0 && (
          <ul className="divide-y divide-stone-100">
            {(verTodas ? historial : historial.slice(0, EN_LA_LISTA)).map((m) => (
              <li key={m.id} className="flex items-center gap-2 py-2 text-sm">
                <span className="flex-1 text-stone-600">{fechaCorta(m.fecha)}</span>
                <span className="font-medium tabular-nums">{[m.cm && formatoCm(m.cm), m.kg && formatoKg(m.kg)].filter(Boolean).join(' · ')}</span>
                <button type="button" onClick={() => borrar(m)} aria-label={`Borrar lo del ${fechaCorta(m.fecha)}`} className="px-2 text-lg text-stone-400">
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        {historial.length > EN_LA_LISTA && (
          <button type="button" onClick={() => setVerTodas(!verTodas)} className="self-start text-sm font-medium text-marca">
            {verTodas ? 'Ver menos' : `Ver las ${historial.length}`}
          </button>
        )}
      </div>
    </Desplegable>
  )
}
