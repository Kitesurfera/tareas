import { useState, type ReactNode } from 'react'
import { colorDePersona } from '../lib/colores'
import { calcularMeses, colchonPorPersona, dinero, leerImporte, mesDe, nombreMes, type CuentaMes, type CuentaPersona, type DatosDinero } from '../lib/dinero'
import { mensajeDeError } from '../lib/errores'
import { fechaCorta, hoyComoTexto } from '../lib/fechas'
import { usePublicarResumen } from '../lib/resumenes'
import { ir } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { avisarDineroCambiado, empezarCuentas, useDinero } from '../lib/useDinero'
import { useMiembros } from '../lib/useMiembros'
import { avisoError, botonPrincipal, campoBase } from './estilos'
import { Avatar, Desplegable, Vacio } from './Piezas'

// Una barra de progreso (de 0 a 1).
export function Barra({ valor, color = 'bg-marca', alto = 'h-2.5' }: { valor: number; color?: string; alto?: string }) {
  return (
    <span className={`block w-full overflow-hidden rounded-full bg-stone-100 ${alto}`}>
      <span className={`block h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(1, valor)) * 100}%` }} />
    </span>
  )
}

function Bloque({ dibujo, titulo, derecha, children }: { dibujo: string; titulo: string; derecha?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-stone-50 p-4">
      <h3 className="flex items-baseline justify-between gap-2 font-semibold text-stone-800">
        <span>
          <span aria-hidden="true">{dibujo}</span> {titulo}
        </span>
        {derecha && <span className="text-sm font-medium text-stone-500">{derecha}</span>}
      </h3>
      <div className="mt-2 flex flex-col gap-2 text-sm text-stone-700">{children}</div>
    </section>
  )
}

function BotonRapido({ ruta, dibujo, texto, principal }: { ruta: string; dibujo: string; texto: string; principal?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => ir(ruta)}
      className={`flex items-center justify-center gap-2 rounded-2xl px-3 py-3 text-sm font-semibold active:scale-[0.98] ${
        principal ? 'bg-linear-to-b from-marca to-[#0b5f58] text-white shadow-[0_6px_14px_-6px_rgb(15_118_110/0.6)]' : 'bg-vencimientos text-vencimientos-tinta'
      }`}
    >
      <span aria-hidden="true" className="text-lg">{dibujo}</span>
      {texto}
    </button>
  )
}

const porcentaje = (x: number) => `${Math.round(x * 100)} %`

// En la pestaña Dinero: «💶 Este mes».
export function SeccionDineroMes({ hogarId }: { hogarId: string }) {
  const dineroHogar = useDinero()
  const { miembros } = useMiembros()
  const [empezando, setEmpezando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hoy = hoyComoTexto()
  const mes = mesDe(hoy)
  const listo = dineroHogar.estado === 'listo' ? dineroHogar.datos : null
  const cuenta = listo ? calcularMeses(listo, mes, hoy).at(-1) ?? null : null
  usePublicarResumen('dinero-mes', cuenta ? cuenta.avisos.length : undefined, cuenta?.avisos.some((a) => a.tipo === 'faltan') ?? false)

  async function empezar() {
    if (!miembros) return
    setEmpezando(true)
    setError(null)
    const fallo = await empezarCuentas(hogarId, miembros.map((m) => m.id), hoy)
    setEmpezando(false)
    if (fallo) return setError(fallo)
    ir('/dinero/ajustes')
  }

  const resumen = cuenta
    ? [
        `Casa ${dinero(cuenta.gastosCasa)}`,
        ...cuenta.personas.map((p) => `${p.nombre} ${porcentaje(p.porcentajeParte)}`),
        cuenta.avisos.length > 0 && `💬 ${cuenta.avisos.length} ${cuenta.avisos.length === 1 ? 'aviso' : 'avisos'}`,
      ]
        .filter(Boolean)
        .join(' · ')
    : 'Lo de casa, a medida de lo que gana cada una'

  return (
    <Desplegable
      id="dinero-mes"
      etiqueta="Este mes"
      dibujo="💶"
      titulo={`Este mes · ${nombreMes(mes)}`}
      resumen={resumen}
      resumenAbierto={cuenta ? null : undefined}
      color="vencimientos"
    >
      <div className="mt-3 flex flex-col gap-3">
        {dineroHogar.estado === 'cargando' && <p className="text-sm text-stone-400">Cargando…</p>}
        {dineroHogar.estado === 'error' && <p role="alert" className={avisoError}>{dineroHogar.mensaje}</p>}
        {dineroHogar.estado === 'falta-sql' && (
          <p role="alert" className={avisoError}>
            Falta ejecutar en Supabase el SQL del dinero (20261216100000_dinero.sql).
          </p>
        )}
        {dineroHogar.estado === 'sin-empezar' && (
          <>
            <Vacio dibujo="💶" color="vencimientos">
              Las cuentas de casa para ingresos que no son fijos: cada una aporta en proporción a lo que gana, con un colchón
              común, vuestros ahorros por separado y caprichos sin culpas.
            </Vacio>
            {error && <p role="alert" className={avisoError}>{error}</p>}
            <button type="button" onClick={empezar} disabled={empezando || !miembros} className={botonPrincipal}>
              {empezando ? 'Preparando…' : '✨ Empezar las cuentas'}
            </button>
          </>
        )}
        {listo && cuenta && <ElMes hogarId={hogarId} datos={listo} cuenta={cuenta} hoy={hoy} />}
      </div>
    </Desplegable>
  )
}

function ElMes({ hogarId, datos, cuenta, hoy }: { hogarId: string; datos: DatosDinero; cuenta: CuentaMes; hoy: string }) {
  const sinRellenar = datos.presupuesto.every((g) => g.importe === 0) || datos.previstos.every((p) => p.ingresos === 0)
  const colchonPersonas = colchonPorPersona(datos, mesDe(hoy))
  const faltaColchon = cuenta.objetivoColchon - cuenta.colchon
  const sugeridoColchon = cuenta.personas.reduce((s, p) => s + p.colchonSugerido, 0)
  const porDetras = cuenta.personas.filter((p) => p.saldoEntre < -0.5)

  return (
    <>
      {/* Lo que más se usa: apuntar */}
      <div className="grid grid-cols-2 gap-2">
        <BotonRapido ruta="/dinero/nuevo/pago_casa" dibujo="🛒" texto="Pago de casa" principal />
        <BotonRapido ruta="/dinero/nuevo/ingreso" dibujo="💶" texto="Ingreso" />
        <BotonRapido ruta="/dinero/nuevo/gasto_trabajo" dibujo="✈️" texto="Gasto de trabajo" />
        <BotonRapido ruta="/dinero/nuevo/colchon" dibujo="🐷" texto="Colchón" />
      </div>

      {sinRellenar && (
        <button type="button" onClick={() => ir('/dinero/ajustes')} className="rounded-2xl bg-amber-50 p-3 text-left text-sm text-amber-900 ring-1 ring-amber-200">
          ⚙️ Falta poner lo previsto (ingresos de cada una y gastos de casa) para que las cuentas salgan bien. <strong>Rellenarlo ›</strong>
        </button>
      )}

      {/* Avisos suaves */}
      {cuenta.avisos.length > 0 && (
        <ul className="flex flex-col gap-2">
          {cuenta.avisos.map((a) => (
            <li key={a.texto} className={`rounded-2xl p-3 text-sm ${a.tipo === 'cubre' ? 'bg-stone-50 text-stone-700' : 'bg-amber-50 text-amber-900 ring-1 ring-amber-200'}`}>
              <span aria-hidden="true">{a.tipo === 'cubre' ? '🤝 ' : a.tipo === 'comun' ? '🎈 ' : a.tipo === 'reserva' ? '🧊 ' : '💬 '}</span>
              {a.texto}
            </li>
          ))}
        </ul>
      )}

      <Bloque dibujo="🏠" titulo="Gastos de casa" derecha={`${dinero(cuenta.gastosCasa)} de ${dinero(Math.round(cuenta.gastosPrevistos))}`}>
        <Barra valor={cuenta.gastosPrevistos > 0 ? cuenta.gastosCasa / cuenta.gastosPrevistos : 0} color="bg-vencimientos-tinta" />
        {/* La parte de cada una, en una barra de colores */}
        {cuenta.gastosCasa > 0 && (
          <span className="flex h-3 w-full overflow-hidden rounded-full" aria-hidden="true">
            {cuenta.personas.map((p) => (
              <span key={p.id} className={colorDePersona(p.id)} style={{ width: `${p.porcentajeParte * 100}%` }} />
            ))}
          </span>
        )}
        <ul className="flex flex-col gap-1.5">
          {cuenta.personas.map((p) => (
            <li key={p.id} className="flex items-center gap-2">
              <Avatar id={p.id} nombre={p.nombre} pequeno />
              <span className="flex-1">
                <strong>{p.nombre}</strong>: su parte {dinero(p.parte)} ({porcentaje(p.porcentajeParte)})
              </span>
              <span className="text-stone-500">ha pagado {dinero(p.pagado)}</span>
            </li>
          ))}
        </ul>
        <p className="rounded-xl bg-white p-2.5 text-stone-700">
          ⚖️{' '}
          {porDetras.length === 0
            ? 'Vais en paz: cada una ha pagado lo suyo.'
            : porDetras.map((p) => `A ${p.nombre} le tocan los próximos ${dinero(-p.saldoEntre)} de casa, y quedáis en paz.`).join(' ')}
        </p>
      </Bloque>

      <Bloque dibujo="💰" titulo="Lo que ha entrado (en limpio)">
        <ul className="flex flex-col gap-2">
          {cuenta.personas.map((p) => (
            <li key={p.id} className="flex items-start gap-2">
              <Avatar id={p.id} nombre={p.nombre} pequeno />
              <span className="flex-1">
                <span className="flex justify-between gap-2">
                  <strong>{p.nombre}</strong>
                  <span className="font-semibold">{dinero(p.limpio + p.extra)}</span>
                </span>
                {(p.trabajo > 0 || p.extra > 0) && (
                  <span className="block text-xs text-stone-500">
                    {[p.trabajo > 0 && `entró ${dinero(p.ingresos)} · trabajo −${dinero(p.trabajo)}`, p.extra > 0 && `✨ ${dinero(p.extra)} extra`].filter(Boolean).join(' · ')}
                  </span>
                )}
                {(p.apartadoReserva > 0 || p.deReserva > 0 || p.reserva > 0) && (
                  <span className="block text-xs text-sky-800">
                    🧊 Reserva de invierno: {dinero(p.reserva)}
                    {p.apartadoReserva > 0 && ` (este mes aparta ${dinero(p.apartadoReserva)})`}
                    {p.deReserva > 0 && ` (este mes pone ${dinero(p.deReserva)})`}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Bloque>

      <Bloque dibujo="🎈" titulo="Caprichos">
        <div>
          <p className="flex justify-between">
            <span>Bolsa común (para salir juntas)</span>
            <strong>{dinero(Math.min(cuenta.comunCubierta, cuenta.bolsaComun))} de {dinero(cuenta.bolsaComun)}</strong>
          </p>
          <Barra valor={cuenta.bolsaComun > 0 ? cuenta.comunCubierta / cuenta.bolsaComun : 0} color="bg-planes-tinta" />
        </div>
        <ul className="flex flex-col gap-1">
          {cuenta.personas.map((p) => (
            <li key={p.id} className="flex items-start gap-2">
              <Avatar id={p.id} nombre={p.nombre} pequeno />
              <span className="flex-1">
                Bolsa de {p.nombre}: <strong>{dinero(p.bolsaPersonal)}</strong>
                {p.limpio > 0 && (
                  <span className="block text-xs text-stone-500">
                    En caprichos puede gastar hasta un {porcentaje(p.porcentajeCaprichos)} de lo que ha ganado ({dinero(Math.round(p.caprichosMax))}) sin tocar el colchón.
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Bloque>

      <Bloque dibujo="🐷" titulo="Colchón" derecha={`${dinero(cuenta.colchon)} de ${dinero(cuenta.objetivoColchon)}`}>
        <Barra valor={cuenta.objetivoColchon > 0 ? cuenta.colchon / cuenta.objetivoColchon : 0} color="bg-marca" alto="h-3" />
        <p className="font-medium">
          {faltaColchon > 0.5 ? `Faltan ${dinero(faltaColchon)} para el objetivo.` : `✅ Objetivo cumplido${faltaColchon < -0.5 ? `: sobran ${dinero(-faltaColchon)}` : ''}.`}
        </p>
        <ul className="flex flex-col gap-1">
          {colchonPersonas.map((p) => (
            <li key={p.id} className="flex items-start gap-2">
              <Avatar id={p.id} nombre={p.nombre} pequeno />
              <span className="flex-1">
                <span className="flex justify-between gap-2">
                  <strong>{p.nombre}</strong>
                  <span className={p.falta > 0.5 ? 'text-stone-600' : 'font-medium text-marca'}>
                    {p.falta > 0.5 ? `le faltan ${dinero(Math.round(p.falta))}` : p.falta < -0.5 ? `le sobran ${dinero(Math.round(-p.falta))}` : '✅ lo suyo'}
                  </span>
                </span>
                <span className="block text-xs text-stone-500">
                  ha puesto {dinero(Math.round(p.puesto))} de su parte, {dinero(Math.round(p.suParte))}
                </span>
              </span>
            </li>
          ))}
        </ul>
        {sugeridoColchon >= 1 && (
          <button type="button" onClick={() => ir(`/dinero/nuevo/colchon/${Math.round(sugeridoColchon)}`)} className="rounded-xl bg-white p-2.5 text-left text-stone-700 ring-1 ring-stone-200">
            💡 Con lo de este mes, podríais poner unos {dinero(Math.round(sugeridoColchon))} ({cuenta.personas.filter((p) => p.colchonSugerido >= 1).map((p) => `${p.nombre} ${dinero(Math.round(p.colchonSugerido))}`).join(', ')}). <strong>Apuntarlo ›</strong>
          </button>
        )}
      </Bloque>

      <Bloque dibujo="🏦" titulo="Ahorros de cada una">
        <ul className="flex flex-col gap-2">
          {cuenta.personas.map((p) => (
            <AhorrosDe key={p.id} hogarId={hogarId} persona={p} datos={datos} hoy={hoy} />
          ))}
        </ul>
        <p className="text-xs text-stone-500">
          Los calcula la app (dando por gastadas las bolsas de caprichos). Toca ✏️ para poner lo que tenéis de verdad: desde ese
          día, la cuenta sigue desde ahí. No cuenta el colchón común.
        </p>
      </Bloque>

      <nav aria-label="Más del dinero" className="grid grid-cols-2 gap-2">
        {[
          ['/dinero/anio', '📅', 'El año'],
          ['/dinero/extra', '✨', 'Ingreso extra'],
          ['/dinero/movimientos', '📋', 'Movimientos'],
          ['/dinero/ajustes', '⚙️', 'Ajustes'],
        ].map(([ruta, dibujo, texto]) => (
          <button key={ruta} type="button" onClick={() => ir(ruta)} className="rounded-full bg-white px-3 py-2.5 text-sm font-semibold text-stone-700 ring-1 ring-stone-200">
            <span aria-hidden="true">{dibujo}</span> {texto}
          </button>
        ))}
      </nav>
    </>
  )
}

// Los ahorros de una persona, con ✏️ para poner lo que tiene de verdad hoy
// (se guarda como su «saldo real»; si ya lo puso hoy, se cambia ese).
function AhorrosDe({ hogarId, persona: p, datos, hoy }: { hogarId: string; persona: CuentaPersona; datos: DatosDinero; hoy: string }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const correcciones = datos.movimientos.filter((m) => m.tipo === 'ahorros' && m.miembro_id === p.id)
  const ultima = correcciones[correcciones.length - 1]
  const deHoy = correcciones.find((m) => m.fecha === hoy)

  function abrir() {
    setTexto(String(Math.max(0, Math.round(p.ahorros * 100) / 100)).replace('.', ','))
    setError(null)
    setEditando(true)
  }

  async function guardar() {
    if (!supabase) return
    const importe = leerImporte(texto)
    if (importe === null || importe < 0) return setError('Escribe una cantidad (por ejemplo, 8.500).')
    if (importe > 10000000) return setError('Esa cantidad es demasiado grande.')
    setGuardando(true)
    setError(null)
    const { error } = deHoy
      ? await supabase.from('movimientos_dinero').update({ importe }).eq('id', deHoy.id)
      : await supabase.from('movimientos_dinero').insert({ hogar_id: hogarId, miembro_id: p.id, tipo: 'ahorros', importe, fecha: hoy })
    setGuardando(false)
    if (error) return setError(mensajeDeError(error))
    setEditando(false)
    avisarDineroCambiado()
  }

  return (
    <li className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Avatar id={p.id} nombre={p.nombre} pequeno />
        <span className="flex-1">
          <strong>{p.nombre}</strong>
          {p.reserva > 0 && <span className="block text-xs text-stone-500">de ellos, {dinero(p.reserva)} son su reserva de invierno</span>}
          {ultima && <span className="block text-xs text-stone-500">desde su saldo real del {fechaCorta(ultima.fecha)}</span>}
        </span>
        <span className="font-semibold">{dinero(p.ahorros)}</span>
        {!editando && (
          <button
            type="button"
            onClick={abrir}
            aria-label={`Cambiar los ahorros de ${p.nombre}`}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm ring-1 ring-stone-200"
          >
            ✏️
          </button>
        )}
      </div>
      {editando && (
        <div className="flex flex-col gap-2 rounded-xl bg-white p-3 ring-1 ring-stone-200">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-stone-700">¿Cuánto tiene ahorrado {p.nombre} hoy?</span>
            <span className="relative">
              <input
                className={`${campoBase} w-full pr-9 text-lg font-bold`}
                inputMode="decimal"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                aria-label={`Ahorros de ${p.nombre} hoy`}
                autoFocus
              />
              <span aria-hidden="true" className="absolute top-1/2 right-3 -translate-y-1/2 text-stone-400">€</span>
            </span>
          </label>
          {error && <p role="alert" className={avisoError}>{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={guardar} disabled={guardando} className="flex-1 rounded-full bg-marca px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
            <button type="button" onClick={() => setEditando(false)} className="rounded-full px-4 py-2 text-sm font-medium text-stone-600">
              Cancelar
            </button>
          </div>
        </div>
      )}
    </li>
  )
}
