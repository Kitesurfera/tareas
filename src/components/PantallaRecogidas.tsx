import { useState, type FormEvent } from 'react'
import {
  aMedias,
  anadirSinClase,
  anuladosDelDia,
  borrarDe,
  comoLaSemanaPasada,
  cosasDelDia,
  DIBUJO_HORARIO,
  enLista,
  guardarReparto,
  horariosDelDia,
  sinDecidir,
  textoTrayecto,
  todoPara,
  trayectosDelDia,
  trayectosDeLaSemana,
  useCole,
  yaPaso,
  type DatosCole,
  type Horario,
  type Quien,
  type Reparto,
  type SinClase,
  type Trayecto,
} from '../lib/cole'
import { colorDePersona } from '../lib/colores'
import { hoyComoTexto, sumarDias } from '../lib/fechas'
import type { Hijo } from '../lib/hijos'
import { ir, volver } from '../lib/ruta'
import { diasDeLaSemana, lunesDe, nombreDeLaSemana, nombreDelDia, semanaInicial } from '../lib/semana'
import type { Miembro } from '../lib/tipos'
import { useNombres, type Nombres } from '../lib/useNombres'
import { diaMes, textoPeriodo, useViajes } from '../lib/viajes'
import { avisoError, botonPrincipal, botonSecundario, campo, estiloChip } from './estilos'
import { Etiqueta, TituloSeccion, Vacio } from './Piezas'

const otrasDeSiempre = () => ['Abuela', 'Abuelo', 'El autobús', 'Va sin nadie']

// #/recogidas (y /recogidas/<día>): cada semana, quién lleva y quién recoge.
export function PantallaRecogidas({ hogarId, miUserId, dia }: { hogarId: string; miUserId: string; dia?: string }) {
  const hoy = hoyComoTexto()
  const primera = lunesDe(hoy)
  const [lunes, setLunes] = useState(() => (dia && lunesDe(dia) >= primera ? lunesDe(dia) : semanaInicial(hoy)))
  const nombres = useNombres(miUserId)
  const { hijos, miembros } = nombres
  const { datos, error: errorCarga } = useCole(hijos)
  const { viajes } = useViajes()
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // El formulario de «no hay cole», y para qué día.
  const [sinCole, setSinCole] = useState<string | null>(null)
  const listo = hijos && miembros && viajes && datos
  const todos = listo ? trayectosDeLaSemana(datos, hijos, miembros, viajes, lunes) : []
  const faltan = todos.filter((t) => sinDecidir(t) && !yaPaso(t))
  const proximosSinClase = (datos?.sinClase ?? []).filter((s) => s.hasta >= hoy)
  const otras = [...new Set([...(datos?.elecciones ?? []).flatMap((e) => (e.otra ? [e.otra] : [])).reverse(), ...otrasDeSiempre()])].slice(0, 6)

  async function repartir(reparto: Reparto[]) {
    setGuardando(true)
    setError(await guardarReparto(hogarId, reparto))
    setGuardando(false)
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-5xl lg:px-10 lg:py-10">
      <button type="button" onClick={() => volver('/casa')} className="self-start text-sm font-medium text-marca">
        ← Volver
      </button>
      <header>
        <h1 className="text-2xl font-extrabold text-coral-tinta lg:text-3xl">🎒 Quién lleva y recoge</h1>
        <p className="text-stone-600">Se decide cada semana. Si cambia algo de hoy, avisamos a la otra persona.</p>
      </header>

      <div className="flex items-center justify-between rounded-full bg-white px-2 py-1 shadow-sm">
        <button type="button" onClick={() => setLunes((l) => sumarDias(l, -7))} disabled={lunes <= primera} aria-label="Semana anterior" className="rounded-full px-4 py-2 text-xl text-marca disabled:text-stone-300">
          ‹
        </button>
        <span className="text-center leading-tight">
          <span className="block font-semibold">{nombreDeLaSemana(lunes, hoy)}</span>
          <span className="block text-xs text-stone-500">
            Del {diaMes(lunes)} al {diaMes(sumarDias(lunes, 6))}
          </span>
        </span>
        <button type="button" onClick={() => setLunes((l) => sumarDias(l, 7))} aria-label="Semana siguiente" className="rounded-full px-4 py-2 text-xl text-marca">
          ›
        </button>
      </div>

      {(error ?? errorCarga) && <p role="alert" className={avisoError}>{error ?? errorCarga}</p>}
      {!listo && !errorCarga && <p className="text-center text-sm text-stone-400">Cargando…</p>}

      {listo && datos.horarios.length === 0 && (
        <section className="tarjeta">
          <Vacio dibujo="🎒" color="casa">
            Primero, apunta el horario en la ficha de cada hijo.
          </Vacio>
          <div className="mt-3 flex flex-col gap-2">
            {hijos.map((h) => (
              <button key={h.id} type="button" onClick={() => ir(`/hijos/${h.id}/horario/nuevo/cole`)} className={botonSecundario}>
                + Horario de {h.nombre}
              </button>
            ))}
          </div>
        </section>
      )}

      {listo && datos.horarios.length > 0 && (
        <>
          <LoQueFalta datos={datos} todos={todos} faltan={faltan} miembros={miembros} nombres={nombres} guardando={guardando} alRepartir={repartir} />

          <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
            {diasDeLaSemana(lunes).map((fecha) => {
              const delDia = trayectosDelDia(datos, hijos, miembros, viajes, fecha)
              const anulados = anuladosDelDia(datos, fecha)
              const cosas = cosasDelDia(datos, hijos, fecha)
              if (horariosDelDia(datos, fecha).length + anulados.length === 0) return null
              return (
                <section key={fecha} aria-label={nombreDelDia(fecha)} className={`tarjeta ${fecha === hoy ? 'ring-2 ring-marca/30' : ''} ${fecha < hoy ? 'opacity-60' : ''}`}>
                  <h2 className="flex flex-wrap items-center gap-2 font-bold">
                    <span className="font-redonda text-lg">{nombreDelDia(fecha)}</span>
                    {fecha === hoy && <Etiqueta className="bg-marca-suave text-marca">Hoy</Etiqueta>}
                    {fecha === sumarDias(hoy, 1) && <Etiqueta className="bg-inicio text-inicio-tinta">Mañana</Etiqueta>}
                  </h2>
                  <ul className="divide-y divide-stone-100">
                    {delDia.map((t) => (
                      <FilaRepartir key={t.horarios[0] + t.momento} trayecto={t} miembros={miembros} nombres={nombres} otras={otras} guardando={guardando} alElegir={(quien) => repartir([{ trayecto: t, quien }])} />
                    ))}
                  </ul>
                  {delDia.length === 0 && anulados.length === 0 && <p className="mt-1 text-sm text-stone-500">No hay que llevar ni recoger a nadie.</p>}
                  {cosas.map((c) => (
                    <p key={c} className="mt-1 text-sm text-stone-600">
                      🎽 {c}
                    </p>
                  ))}
                  {agrupar(anulados, hijos).map((a) => (
                    <p key={a.que} className="mt-1 text-sm text-stone-500">
                      🏖️ No hay {a.que}: {enLista(a.quienes)}
                    </p>
                  ))}
                  {fecha >= hoy && delDia.length + cosas.length > 0 && sinCole !== fecha && (
                    <button type="button" onClick={() => setSinCole(fecha)} className="mt-2 text-sm font-medium text-stone-500">
                      🏖️ Este día no hay
                    </button>
                  )}
                  {sinCole === fecha && <FormularioSinClase hogarId={hogarId} hijos={hijos} datos={datos} fecha={fecha} alCerrar={() => setSinCole(null)} />}
                </section>
              )
            })}
          </div>
          {todos.length === 0 && diasDeLaSemana(lunes).every((d) => horariosDelDia(datos, d).length + anuladosDelDia(datos, d).length === 0) && (
            <Vacio dibujo="🌿" color="casa">Esta semana no hay nada en el horario.</Vacio>
          )}

          <section className="tarjeta" aria-label="Días sin cole">
            <TituloSeccion dibujo="🏖️" titulo="Vacaciones y festivos" subtitulo="Esos días no sale nada del horario" color="casa" />
            <ListaSinClase dias={proximosSinClase} hijos={hijos} datos={datos} />
            {sinCole === 'nuevo' ? (
              <FormularioSinClase hogarId={hogarId} hijos={hijos} datos={datos} alCerrar={() => setSinCole(null)} />
            ) : (
              <button type="button" onClick={() => setSinCole('nuevo')} className={`mt-3 ${botonSecundario}`}>
                + Añadir días
              </button>
            )}
          </section>
        </>
      )}
    </main>
  )
}

// «No hay Cole (Fiestas): Lea y Nil», una vez para los hermanos.
function agrupar(anulados: { horario: Horario; sinClase: SinClase }[], hijos: Hijo[]): { que: string; quienes: string[] }[] {
  const grupos = new Map<string, string[]>()
  for (const { horario, sinClase } of anulados) {
    const que = horario.nombre + (sinClase.motivo ? ` (${sinClase.motivo})` : '')
    grupos.set(que, [...(grupos.get(que) ?? []), hijos.find((h) => h.id === horario.hijo_id)?.nombre ?? ''])
  }
  return [...grupos].map(([que, quienes]) => ({ que, quienes }))
}

// Arriba: cuántos faltan y cómo rellenarlos de un toque.
function LoQueFalta({ datos, todos, faltan, miembros, nombres, guardando, alRepartir }: { datos: DatosCole; todos: Trayecto[]; faltan: Trayecto[]; miembros: Miembro[]; nombres: Nombres; guardando: boolean; alRepartir: (r: Reparto[]) => void }) {
  if (todos.length === 0) return null
  if (faltan.length === 0) return <p className="rounded-2xl bg-marca-suave p-3 text-center font-semibold text-marca">✅ Todo repartido</p>
  const igual = comoLaSemanaPasada(datos, faltan)
  // Lo que ya ha pasado no se rellena solo.
  const quedan = todos.filter((t) => !yaPaso(t))
  return (
    <section className="tarjeta" aria-label="Lo que falta">
      <p className="font-semibold">{faltan.length === 1 ? 'Falta 1 por decidir' : `Faltan ${faltan.length} por decidir`}</p>
      {miembros.length > 1 && (
        <>
          <p className="text-sm text-stone-600">Rellena de una vez lo que falta y luego cambia lo que quieras:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {igual.length > 0 && (
              <button type="button" disabled={guardando} onClick={() => alRepartir(igual)} className={estiloChip(true)}>
                🔁 Como la semana pasada
              </button>
            )}
            <button type="button" disabled={guardando} onClick={() => alRepartir(aMedias(quedan, miembros))} className={estiloChip(false)}>
              ⚖️ A medias
            </button>
            {miembros.map((m) => (
              <button key={m.id} type="button" disabled={guardando} onClick={() => alRepartir(todoPara(m.id, faltan))} className={estiloChip(false)}>
                {m.id === nombres.miMiembroId ? 'Todo yo' : `Todo ${m.nombre_visible}`}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

function FilaRepartir({ trayecto: t, miembros, nombres, otras, guardando, alElegir }: { trayecto: Trayecto; miembros: Miembro[]; nombres: Nombres; otras: string[]; guardando: boolean; alElegir: (q: Quien) => void }) {
  const [pidiendo, setPidiendo] = useState(false)
  const [texto, setTexto] = useState('')
  const elegir = (quien: Quien) => {
    setPidiendo(false)
    setTexto('')
    alElegir(quien)
  }
  const fuera = miembros.filter((m) => !t.enCasa.includes(m.id))
  // Volver a tocar a quien está elegida la quita.
  const chip = (activo: boolean) => `inline-flex items-center gap-1.5 ${estiloChip(activo, true)} disabled:opacity-50`
  return (
    <li className="py-3">
      <p className="flex items-baseline gap-2">
        <span className="shrink-0 font-semibold tabular-nums text-coral-tinta">{t.hora}</span>
        <span className="min-w-0 flex-1 font-medium">
          {textoTrayecto(t)}{' '}
          <span className="text-sm font-normal text-stone-500">
            <span aria-hidden="true">{DIBUJO_HORARIO[t.tipo]}</span> {t.nombre}
          </span>
        </span>
        {sinDecidir(t) && !yaPaso(t) && <span role="img" aria-label="Sin decidir" className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-600" />}
      </p>
      <div role="group" aria-label={`Quién va: ${textoTrayecto(t)}, ${t.hora}`} className="mt-2 flex flex-wrap gap-1.5">
        {miembros.map((m) => {
          const activo = t.quien === m.id
          return (
            <button key={m.id} type="button" aria-pressed={activo} disabled={guardando || fuera.includes(m)} onClick={() => elegir({ miembro_id: activo && !t.sola ? null : m.id, otra: null })} className={chip(activo)}>
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ring-1 ring-white ${colorDePersona(m.id)}`} />
              {m.id === nombres.miMiembroId ? 'Yo' : m.nombre_visible}
              {fuera.includes(m) && ' ✈️'}
            </button>
          )
        })}
        {t.otra && (
          <button type="button" aria-pressed="true" disabled={guardando} onClick={() => elegir({ miembro_id: null, otra: null })} className={chip(true)}>
            {t.otra}
          </button>
        )}
        <button type="button" aria-expanded={pidiendo} disabled={guardando} onClick={() => setPidiendo(!pidiendo)} className={chip(false)}>
          Otra persona…
        </button>
      </div>
      {t.elegida && !t.otra && t.quien !== t.elegida && (
        <p className="mt-1.5 text-sm text-amber-800">
          ✈️ {t.elegida === nombres.miMiembroId ? 'Ese día estás de viaje' : `${nombres.nombreDe(t.elegida)} está de viaje ese día`}
          {t.sola ? '' : ': elige a otra persona'}
        </p>
      )}
      {pidiendo && (
        <div className="mt-2 rounded-2xl bg-stone-50 p-3">
          <div className="flex flex-wrap gap-1.5">
            {otras.map((o) => (
              <button key={o} type="button" onClick={() => elegir({ miembro_id: null, otra: o })} className={estiloChip(false, true)}>
                {o}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (texto.trim()) elegir({ miembro_id: null, otra: texto.trim() })
            }}
            className="mt-2 flex gap-2"
          >
            <input className={`${campo} min-w-0`} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={40} placeholder="Su nombre" aria-label="Quién va" autoComplete="off" />
            <button type="submit" disabled={!texto.trim()} className="shrink-0 rounded-xl bg-marca px-4 font-semibold text-white disabled:opacity-50">
              Vale
            </button>
          </form>
        </div>
      )}
    </li>
  )
}

// Las vacaciones apuntadas: los hermanos con las mismas fechas, juntos.
function ListaSinClase({ dias, hijos, datos }: { dias: SinClase[]; hijos: Hijo[]; datos: DatosCole }) {
  const [error, setError] = useState<string | null>(null)
  const grupos = new Map<string, { ids: string[]; quienes: string[]; dia: SinClase; que: string | null }>()
  for (const s of dias) {
    const que = datos.horarios.find((h) => h.id === s.horario_id)?.nombre ?? null
    const clave = `${s.desde}|${s.hasta}|${s.motivo ?? ''}|${que ?? ''}`
    const g = grupos.get(clave) ?? { ids: [], quienes: [], dia: s, que }
    g.ids.push(s.id)
    g.quienes.push(hijos.find((h) => h.id === s.hijo_id)?.nombre ?? '')
    grupos.set(clave, g)
  }
  if (grupos.size === 0) return null
  return (
    <>
      <ul className="mt-2 divide-y divide-stone-100">
        {[...grupos.values()].map((g) => (
          <li key={g.ids[0]} className="flex items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{g.dia.motivo ?? (g.que ? `No hay ${g.que}` : 'No hay nada')}</span>
              <span className="block text-sm text-stone-500">
                {enLista(g.quienes)} · {textoPeriodo(g.dia)}
                {g.dia.motivo && g.que && ` · solo ${g.que}`}
              </span>
            </span>
            <button type="button" onClick={async () => setError(await borrarDe('dias_sin_clase', g.ids))} className="shrink-0 rounded-full bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-600">
              Quitar
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className={avisoError}>{error}</p>}
    </>
  )
}

function FormularioSinClase({ hogarId, hijos, datos, fecha, alCerrar }: { hogarId: string; hijos: Hijo[]; datos: DatosCole; fecha?: string; alCerrar: () => void }) {
  // Solo los que tienen horario (si es para un día, ese día).
  const deEse = fecha ? horariosDelDia(datos, fecha) : datos.horarios
  const opciones = hijos.filter((h) => deEse.some((x) => x.hijo_id === h.id))
  const [quienes, setQuienes] = useState<string[]>(() => opciones.map((h) => h.id))
  // «» = no hay nada; si no, el nombre de lo que no hay («Cole»).
  const [que, setQue] = useState('')
  const [desde, setDesde] = useState(fecha ?? '')
  const [hasta, setHasta] = useState(fecha ?? '')
  const [motivo, setMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cosas = [...new Set(deEse.filter((h) => quienes.includes(h.hijo_id)).map((h) => h.nombre))]

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    const ultimo = hasta || desde
    if (quienes.length === 0) return setError('Elige a quién.')
    if (ultimo < desde) return setError('El último día tiene que ser después del primero.')
    if (ultimo > sumarDias(desde, 150)) return setError('Como mucho, 5 meses seguidos.')
    const base = { desde, hasta: ultimo, motivo: motivo.trim() || null }
    const filas = quienes.flatMap((hijo_id): Omit<SinClase, 'id'>[] =>
      que === '' ? [{ ...base, hijo_id, horario_id: null }] : deEse.filter((h) => h.hijo_id === hijo_id && h.nombre === que).map((h) => ({ ...base, hijo_id, horario_id: h.id })),
    )
    setGuardando(true)
    const fallo = await anadirSinClase(hogarId, filas)
    setGuardando(false)
    if (fallo) setError(fallo)
    else alCerrar()
  }

  return (
    <form onSubmit={guardar} aria-label="Días sin cole" className="mt-3 flex flex-col gap-3 rounded-2xl bg-stone-50 p-3">
      {opciones.length > 1 && (
        <div role="group" aria-label="Quién no va" className="flex flex-wrap gap-1.5">
          {opciones.map((h) => {
            const si = quienes.includes(h.id)
            return (
              <button key={h.id} type="button" aria-pressed={si} onClick={() => setQuienes(si ? quienes.filter((x) => x !== h.id) : [...quienes, h.id])} className={estiloChip(si, true)}>
                {h.nombre}
              </button>
            )
          })}
        </div>
      )}
      {cosas.length > 1 && (
        <div role="group" aria-label="Qué no hay" className="flex flex-wrap gap-1.5">
          {['', ...cosas].map((c) => (
            <button key={c} type="button" aria-pressed={que === c} onClick={() => setQue(c)} className={estiloChip(que === c, true)}>
              {c === '' ? 'No hay nada' : `Solo ${c}`}
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium text-stone-700">
          Primer día
          <input type="date" className={campo} value={desde} onChange={(e) => setDesde(e.target.value)} required />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium text-stone-700">
          Último día
          <input type="date" className={campo} value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
        </label>
      </div>
      <input className={campo} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={60} placeholder="Motivo (opcional): Navidad, festivo…" aria-label="Motivo" autoComplete="off" />
      {error && <p role="alert" className={avisoError}>{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={alCerrar} className={`${botonSecundario} flex-1`}>
          Cancelar
        </button>
        <button type="submit" disabled={guardando} className={`${botonPrincipal} flex-1`}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}
