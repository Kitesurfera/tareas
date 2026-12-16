import { Fragment, useState } from 'react'
import {
  alMes,
  CATEGORIAS_CASA,
  dinero,
  leerImporte,
  presupuestoMensual,
  renovacionesAlMes,
  type Cada,
  type DatosDinero,
  type GastoPrevisto,
  type PerfilDinero,
  type PrevistoDinero,
} from '../lib/dinero'
import { mensajeDeError } from '../lib/errores'
import { volver } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { avisarDineroCambiado, useDinero } from '../lib/useDinero'
import { avisoError, botonPrincipal, botonSecundario, campoBase, estiloChip } from './estilos'
import { Avatar, Desplegable } from './Piezas'

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const CADA: { valor: Cada; texto: string }[] = [
  { valor: 'semana', texto: 'a la semana' },
  { valor: 'mes', texto: 'al mes' },
  { valor: 'trimestre', texto: 'al trimestre' },
  { valor: 'anio', texto: 'al año' },
]

// Un campo de euros que deja escribir «1.500» o «52,30» (y avisa si no se entiende).
function CampoEuros({ valor, onCambio, etiqueta, ancho = 'w-28' }: { valor: number; onCambio: (n: number) => void; etiqueta: string; ancho?: string }) {
  const [texto, setTexto] = useState(valor ? String(valor).replace('.', ',') : '')
  const malo = texto.trim() !== '' && (leerImporte(texto) === null || (leerImporte(texto) ?? 0) < 0)
  return (
    <span className={`relative inline-block ${ancho}`}>
      <input
        className={`${campoBase} w-full py-2 pr-7 text-right ${malo ? 'border-red-400' : ''}`}
        inputMode="decimal"
        value={texto}
        placeholder="0"
        aria-label={etiqueta}
        aria-invalid={malo}
        onChange={(e) => {
          setTexto(e.target.value)
          const n = leerImporte(e.target.value)
          onCambio(n !== null && n >= 0 ? n : 0)
        }}
      />
      <span aria-hidden="true" className="absolute top-1/2 right-2.5 -translate-y-1/2 text-stone-400">€</span>
    </span>
  )
}

function CampoNumero({ valor, onCambio, etiqueta, min = 0, max = 100, paso = 1 }: { valor: number; onCambio: (n: number) => void; etiqueta: string; min?: number; max?: number; paso?: number }) {
  return (
    <input
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={paso}
      className={`${campoBase} w-20 py-2 text-center`}
      value={Number.isFinite(valor) ? valor : ''}
      aria-label={etiqueta}
      onChange={(e) => onCambio(Math.max(min, Math.min(max, e.target.valueAsNumber || 0)))}
    />
  )
}

type GastoEditable = GastoPrevisto & { nuevo?: boolean }

// #/dinero/ajustes: todo lo que se puede cambiar del dinero.
export function PantallaAjustesDinero({ hogarId }: { hogarId: string }) {
  const dineroHogar = useDinero()
  if (dineroHogar.estado === 'cargando') return <Aviso texto="Cargando…" />
  if (dineroHogar.estado === 'error') return <Aviso texto={dineroHogar.mensaje} />
  if (dineroHogar.estado === 'falta-sql') return <Aviso texto="Falta ejecutar en Supabase el SQL del dinero (20261216100000_dinero.sql)." />
  if (dineroHogar.estado === 'sin-empezar') return <Aviso texto="Primero empieza las cuentas en la pestaña Dinero." />
  return <Formulario hogarId={hogarId} datos={dineroHogar.datos} />
}

function Aviso({ texto }: { texto: string }) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md items-center justify-center px-5 text-center text-stone-500 md:max-w-2xl md:px-6 lg:max-w-xl lg:px-10">
      {texto}
    </main>
  )
}

function Formulario({ hogarId, datos }: { hogarId: string; datos: DatosDinero }) {
  const [ajustes, setAjustes] = useState(datos.ajustes)
  const perfilDe = (id: string): PerfilDinero =>
    datos.perfiles.find((p) => p.miembro_id === id) ?? { miembro_id: id, ahorros_iniciales: 0, porcentaje_personal: 10, aportacion_invierno: null, meses_verano: [] }
  const [perfiles, setPerfiles] = useState<PerfilDinero[]>(() => datos.personas.map((p) => perfilDe(p.id)))
  const previstoDe = (id: string, mes: number): PrevistoDinero =>
    datos.previstos.find((x) => x.miembro_id === id && x.mes === mes) ?? { miembro_id: id, mes, ingresos: 0, gastos_trabajo: 0 }
  const [previstos, setPrevistos] = useState<PrevistoDinero[]>(() => datos.personas.flatMap((p) => Array.from({ length: 12 }, (_, i) => previstoDe(p.id, i + 1))))
  const [gastos, setGastos] = useState<GastoEditable[]>(datos.presupuesto)
  const [borrados, setBorrados] = useState<string[]>([])
  const [persona, setPersona] = useState(datos.personas[0]?.id ?? '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sumaReparto = ajustes.reparto_casa + ajustes.reparto_colchon + ajustes.reparto_comun + ajustes.reparto_personal
  const gastoMes = presupuestoMensual(gastos)
  const renovaciones = renovacionesAlMes(datos.renovaciones)
  const objetivo = ajustes.meses_colchon * (gastoMes + renovaciones)
  const cambiarPerfil = (id: string, cambios: Partial<PerfilDinero>) => setPerfiles((lista) => lista.map((p) => (p.miembro_id === id ? { ...p, ...cambios } : p)))
  const cambiarPrevisto = (id: string, mes: number, cambios: Partial<PrevistoDinero>) =>
    setPrevistos((lista) => lista.map((x) => (x.miembro_id === id && x.mes === mes ? { ...x, ...cambios } : x)))
  const cambiarGasto = (id: string, cambios: Partial<GastoEditable>) => setGastos((lista) => lista.map((g) => (g.id === id ? { ...g, ...cambios } : g)))

  async function guardar() {
    if (!supabase) return
    if (sumaReparto !== 100) return setError(`El reparto de los ingresos extra tiene que sumar 100 % (ahora suma ${sumaReparto} %).`)
    for (const p of perfiles) {
      const conReserva = p.aportacion_invierno !== null
      if (conReserva && (p.meses_verano.length === 0 || p.meses_verano.length === 12)) {
        const nombre = datos.personas.find((x) => x.id === p.miembro_id)?.nombre
        return setError(`Elige los meses de verano de ${nombre} (entre 1 y 11) o quita su reserva de invierno.`)
      }
    }
    if (gastos.some((g) => !g.nombre.trim())) return setError('Cada gasto de casa necesita un nombre.')
    setGuardando(true)
    setError(null)
    const cliente = supabase
    const peticiones: PromiseLike<{ error: { message?: string } | null }>[] = []
    peticiones.push(
      cliente
        .from('ajustes_dinero')
        .update({
          empieza: ajustes.empieza,
          meses_colchon: ajustes.meses_colchon,
          bolsa_comun: ajustes.bolsa_comun,
          reparto_casa: ajustes.reparto_casa,
          reparto_colchon: ajustes.reparto_colchon,
          reparto_comun: ajustes.reparto_comun,
          reparto_personal: ajustes.reparto_personal,
          actualizado_en: new Date().toISOString(),
        })
        .eq('hogar_id', hogarId),
    )
    for (const p of perfiles) {
      const cambios = {
        ahorros_iniciales: p.ahorros_iniciales,
        porcentaje_personal: p.porcentaje_personal,
        aportacion_invierno: p.aportacion_invierno,
        meses_verano: p.aportacion_invierno !== null ? [...p.meses_verano].sort((a, b) => a - b) : [],
      }
      const existe = datos.perfiles.some((x) => x.miembro_id === p.miembro_id)
      peticiones.push(
        existe
          ? cliente.from('perfiles_dinero').update(cambios).eq('miembro_id', p.miembro_id)
          : cliente.from('perfiles_dinero').insert({ miembro_id: p.miembro_id, hogar_id: hogarId, ...cambios }),
      )
    }
    for (const x of previstos) {
      const antes = datos.previstos.find((y) => y.miembro_id === x.miembro_id && y.mes === x.mes)
      if (antes && antes.ingresos === x.ingresos && antes.gastos_trabajo === x.gastos_trabajo) continue
      peticiones.push(
        antes
          ? cliente.from('previstos_dinero').update({ ingresos: x.ingresos, gastos_trabajo: x.gastos_trabajo }).eq('miembro_id', x.miembro_id).eq('mes', x.mes)
          : cliente.from('previstos_dinero').insert({ ...x, hogar_id: hogarId }),
      )
    }
    gastos.forEach((g, i) => {
      const fila = { nombre: g.nombre.trim(), categoria: g.categoria, importe: g.importe, cada: g.cada, orden: i }
      peticiones.push(g.nuevo ? cliente.from('presupuesto_casa').insert({ hogar_id: hogarId, ...fila }) : cliente.from('presupuesto_casa').update(fila).eq('id', g.id))
    })
    if (borrados.length > 0) peticiones.push(cliente.from('presupuesto_casa').delete().in('id', borrados))

    const resultados = await Promise.all(peticiones)
    setGuardando(false)
    const fallo = resultados.find((r) => r.error)?.error
    if (fallo) return setError(mensajeDeError(fallo))
    avisarDineroCambiado()
    // De vuelta a Dinero (que se recarga con lo guardado).
    volver('/vencimientos')
  }

  const previstosPersona = previstos.filter((x) => x.miembro_id === persona)
  const anual = previstosPersona.reduce((s, x) => ({ ingresos: s.ingresos + x.ingresos, trabajo: s.trabajo + x.gastos_trabajo }), { ingresos: 0, trabajo: 0 })

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 pb-28 md:max-w-2xl md:px-6 lg:max-w-3xl lg:px-10 lg:py-10">
      <button type="button" onClick={() => volver('/vencimientos')} className="self-start text-sm font-medium text-marca">
        ← Dinero
      </button>
      <h1 className="text-2xl font-extrabold text-vencimientos-tinta">⚙️ Ajustes del dinero</h1>
      <p className="-mt-3 text-sm text-stone-600">Todo se puede cambiar cuando queráis. Los cambios cuentan para las dos.</p>

      {/* 👥 Cada una */}
      <Desplegable id="dinero-aj-personas" dibujo="👥" titulo="Cada una" resumen="Ahorros, bolsa personal y reserva de invierno" color="vencimientos">
        <div className="mt-3 flex flex-col gap-4">
          {datos.personas.map((pers) => {
            const p = perfiles.find((x) => x.miembro_id === pers.id)!
            const conReserva = p.aportacion_invierno !== null
            const verano = p.meses_verano.length
            const apartar = conReserva && verano > 0 && verano < 12 ? ((p.aportacion_invierno ?? 0) * (12 - verano)) / verano : 0
            return (
              <section key={pers.id} className="flex flex-col gap-3 rounded-2xl bg-stone-50 p-4">
                <h3 className="flex items-center gap-2 font-semibold">
                  <Avatar id={pers.id} nombre={pers.nombre} pequeno /> {pers.nombre}
                </h3>
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>🏦 Ahorros al empezar las cuentas</span>
                  <CampoEuros valor={p.ahorros_iniciales} onCambio={(n) => cambiarPerfil(pers.id, { ahorros_iniciales: n })} etiqueta={`Ahorros de ${pers.nombre} al empezar`} />
                </label>
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>🎁 Bolsa personal: % de lo que gana</span>
                  <span className="flex items-center gap-1">
                    <CampoNumero valor={p.porcentaje_personal} onCambio={(n) => cambiarPerfil(pers.id, { porcentaje_personal: Math.round(n) })} etiqueta={`Bolsa personal de ${pers.nombre} (%)`} />
                    %
                  </span>
                </label>
                <label className="flex items-center gap-3 text-sm font-medium">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-marca"
                    checked={conReserva}
                    onChange={(e) => cambiarPerfil(pers.id, e.target.checked ? { aportacion_invierno: 50, meses_verano: p.meses_verano.length ? p.meses_verano : [6, 7, 8, 9] } : { aportacion_invierno: null })}
                  />
                  🧊 Reserva de invierno (gana sobre todo en verano)
                </label>
                {conReserva && (
                  <div className="flex flex-col gap-3 rounded-xl bg-white p-3">
                    <div>
                      <p className="mb-1.5 text-sm text-stone-700">Sus meses de verano (cuando gana)</p>
                      <div className="grid grid-cols-6 gap-1">
                        {MESES.map((m, i) => {
                          const activo = p.meses_verano.includes(i + 1)
                          return (
                            <button
                              key={m}
                              type="button"
                              aria-pressed={activo}
                              aria-label={m}
                              onClick={() => cambiarPerfil(pers.id, { meses_verano: activo ? p.meses_verano.filter((x) => x !== i + 1) : [...p.meses_verano, i + 1] })}
                              className={`rounded-lg py-1.5 text-xs font-semibold ${activo ? 'bg-amber-300 text-amber-950' : 'bg-stone-100 text-stone-500'}`}
                            >
                              {m.slice(0, 3)}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    <label className="flex items-center justify-between gap-3 text-sm">
                      <span>Aporta a casa cada mes de invierno</span>
                      <CampoEuros valor={p.aportacion_invierno ?? 0} onCambio={(n) => cambiarPerfil(pers.id, { aportacion_invierno: n })} etiqueta={`Aportación de invierno de ${pers.nombre}`} />
                    </label>
                    {apartar > 0 && (
                      <p className="rounded-lg bg-sky-50 p-2 text-sm text-sky-900">
                        🧊 Cada mes de verano aparta <strong>{dinero(Math.round(apartar * 100) / 100)}</strong> para poner {dinero(p.aportacion_invierno ?? 0)} los {12 - verano} meses de invierno.
                      </p>
                    )}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      </Desplegable>

      {/* 📈 Ingresos previstos */}
      <Desplegable id="dinero-aj-previstos" dibujo="📈" titulo="Ingresos previstos" resumen="Lo que espera ganar cada una, mes a mes" color="vencimientos">
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {datos.personas.map((p) => (
              <button key={p.id} type="button" aria-pressed={persona === p.id} onClick={() => setPersona(p.id)} className={estiloChip(persona === p.id)}>
                {p.nombre}
              </button>
            ))}
          </div>
          <p className="text-xs text-stone-500">«Trabajo» son los gastos de su trabajo (viajes, material…): se restan para saber lo que queda limpio.</p>
          <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-2 gap-y-1.5 text-sm">
            <span className="text-xs font-semibold text-stone-500">Mes</span>
            <span className="w-28 text-center text-xs font-semibold text-stone-500">Ingresos</span>
            <span className="w-28 text-center text-xs font-semibold text-stone-500">Trabajo</span>
            {previstosPersona.map((x) => (
              <Fragment key={`${persona}-${x.mes}`}>
                <span>{MESES[x.mes - 1]}</span>
                <CampoEuros valor={x.ingresos} onCambio={(n) => cambiarPrevisto(persona, x.mes, { ingresos: n })} etiqueta={`Ingresos previstos en ${MESES[x.mes - 1]}`} />
                <CampoEuros valor={x.gastos_trabajo} onCambio={(n) => cambiarPrevisto(persona, x.mes, { gastos_trabajo: n })} etiqueta={`Gastos de trabajo previstos en ${MESES[x.mes - 1]}`} />
              </Fragment>
            ))}
          </div>
          <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
            Al año: entran <strong>{dinero(anual.ingresos)}</strong>, trabajo {dinero(anual.trabajo)} → limpio <strong>{dinero(Math.max(0, anual.ingresos - anual.trabajo))}</strong>
          </p>
        </div>
      </Desplegable>

      {/* 🏠 Gastos de casa */}
      <Desplegable id="dinero-aj-gastos" dibujo="🏠" titulo="Gastos de casa previstos" resumen={`${dinero(Math.round(gastoMes + renovaciones))} al mes`} color="vencimientos">
        <div className="mt-3 flex flex-col gap-2">
          {gastos.map((g) => (
            <div key={g.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-xl bg-stone-50 p-2.5 sm:grid-cols-[auto_1fr_auto_auto_auto]">
              <select
                className={`${campoBase} w-16 px-2 py-2 text-lg`}
                value={g.categoria}
                onChange={(e) => cambiarGasto(g.id, { categoria: e.target.value })}
                aria-label={`Tipo de ${g.nombre || 'gasto'}`}
              >
                {CATEGORIAS_CASA.map((c) => (
                  <option key={c.valor} value={c.valor}>
                    {c.dibujo}
                  </option>
                ))}
              </select>
              <input
                className={`${campoBase} min-w-0 py-2`}
                value={g.nombre}
                maxLength={40}
                onChange={(e) => cambiarGasto(g.id, { nombre: e.target.value })}
                aria-label="Nombre del gasto"
              />
              <button
                type="button"
                onClick={() => {
                  setGastos((lista) => lista.filter((x) => x.id !== g.id))
                  if (!g.nuevo) setBorrados((b) => [...b, g.id])
                }}
                aria-label={`Quitar ${g.nombre}`}
                className="px-2 text-xl text-stone-400 sm:order-last"
              >
                ×
              </button>
              {/* En el móvil, importe y cada cuánto en la segunda línea */}
              <span className="col-span-3 flex items-center gap-2 sm:col-span-1">
                <CampoEuros valor={g.importe} onCambio={(n) => cambiarGasto(g.id, { importe: n })} etiqueta={`Importe de ${g.nombre || 'gasto'}`} ancho="w-28" />
                <select className={`${campoBase} flex-1 py-2`} value={g.cada} onChange={(e) => cambiarGasto(g.id, { cada: e.target.value as Cada })} aria-label={`Cada cuánto: ${g.nombre}`}>
                  {CADA.map((c) => (
                    <option key={c.valor} value={c.valor}>
                      {c.texto}
                    </option>
                  ))}
                </select>
              </span>
              {g.cada !== 'mes' && g.importe > 0 && <span className="col-span-3 text-right text-xs text-stone-500 sm:col-span-5">≈ {dinero(Math.round(alMes(g) * 100) / 100)} al mes</span>}
            </div>
          ))}
          <button
            type="button"
            onClick={() => setGastos((lista) => [...lista, { id: `nuevo-${crypto.randomUUID()}`, nombre: '', categoria: 'otro', importe: 0, cada: 'mes', orden: lista.length, nuevo: true }])}
            className={botonSecundario}
          >
            + Añadir gasto
          </button>
          <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
            Al mes: {dinero(Math.round(gastoMes))}
            {renovaciones > 0 && <> + seguros y suscripciones {dinero(Math.round(renovaciones))} (de la pestaña)</>} ={' '}
            <strong>{dinero(Math.round(gastoMes + renovaciones))}</strong>
          </p>
        </div>
      </Desplegable>

      {/* 🐷 Colchón y caprichos */}
      <Desplegable id="dinero-aj-colchon" dibujo="🐷" titulo="Colchón y caprichos" resumen={`Objetivo ${dinero(Math.round(objetivo))} · bolsa común ${dinero(ajustes.bolsa_comun)}`} color="vencimientos">
        <div className="mt-3 flex flex-col gap-3 text-sm">
          <label className="flex items-center justify-between gap-3">
            <span>🐷 Colchón: meses de gastos de casa</span>
            <CampoNumero valor={ajustes.meses_colchon} onCambio={(n) => setAjustes({ ...ajustes, meses_colchon: n })} etiqueta="Meses de gastos en el colchón" max={24} paso={0.5} />
          </label>
          <p className="-mt-1 text-xs text-stone-500">Objetivo: {dinero(Math.round(objetivo))}. Cuando se llene, la app propone seguir con un poco cada mes.</p>
          <label className="flex items-center justify-between gap-3">
            <span>🎈 Bolsa común para salir juntas (al mes)</span>
            <CampoEuros valor={ajustes.bolsa_comun} onCambio={(n) => setAjustes({ ...ajustes, bolsa_comun: n })} etiqueta="Bolsa común al mes" />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span>📅 Las cuentas empiezan en</span>
            <input
              type="month"
              className={`${campoBase} py-2`}
              value={ajustes.empieza.slice(0, 7)}
              onChange={(e) => e.target.value && setAjustes({ ...ajustes, empieza: `${e.target.value}-01` })}
              aria-label="Mes en que empiezan las cuentas"
            />
          </label>
        </div>
      </Desplegable>

      {/* ✨ Ingresos extra */}
      <Desplegable id="dinero-aj-extra" dibujo="✨" titulo="Reparto de ingresos extra" resumen={`${ajustes.reparto_casa} / ${ajustes.reparto_colchon} / ${ajustes.reparto_comun} / ${ajustes.reparto_personal}`} color="vencimientos">
        <div className="mt-3 flex flex-col gap-2 text-sm">
          {(
            [
              ['reparto_casa', '🏠 Gastos de casa'],
              ['reparto_colchon', '🐷 Colchón (y si está lleno, ahorros)'],
              ['reparto_comun', '🎈 Bolsa común'],
              ['reparto_personal', '🎁 Bolsa personal'],
            ] as const
          ).map(([clave, texto]) => (
            <label key={clave} className="flex items-center justify-between gap-3">
              <span>{texto}</span>
              <span className="flex items-center gap-1">
                <CampoNumero valor={ajustes[clave]} onCambio={(n) => setAjustes({ ...ajustes, [clave]: Math.round(n) })} etiqueta={`${texto} (%)`} />%
              </span>
            </label>
          ))}
          <p className={`text-sm font-medium ${sumaReparto === 100 ? 'text-marca' : 'text-red-700'}`}>
            {sumaReparto === 100 ? '✅ Suman 100 %' : `Suman ${sumaReparto} %: tienen que sumar 100.`}
          </p>
        </div>
      </Desplegable>

      {error && <p role="alert" className={avisoError}>{error}</p>}

      {/* El botón, siempre a mano */}
      <div className="sticky bottom-24 z-10 md:bottom-4">
        <button type="button" onClick={guardar} disabled={guardando} className={botonPrincipal}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </main>
  )
}
