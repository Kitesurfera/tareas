import { useEffect, useState, type ReactNode } from 'react'
import { dibujoDinero } from '../lib/pais'
import { conMayuscula, dinero, fraseCaprichos, fraseCasa, nombreMes, sumarAlMes, type CuentaMes, type DatosDinero } from '../lib/dinero'
import { mensajeDeError } from '../lib/errores'
import { hoyComoTexto } from '../lib/fechas'
import { abrirDesplegable, usePublicarResumen } from '../lib/resumenes'
import { ir } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { avisarDineroCambiado, cuentasHastaHoy, FALTA_SQL, useDinero } from '../lib/useDinero'
import { avisoError, botonPrincipal, botonSecundario } from './estilos'
import { EfectivoDeCadaUna, HuchasDeCaprichos } from './HuchasDinero'
import { IngresosDelMes } from './IngresosDelMes'
import { Avatar, Desplegable } from './Piezas'

// Uno de los números: grande, con su detalle debajo.
function Numero({ dibujo, titulo, valor, frase, children }: { dibujo: string; titulo: string; valor?: ReactNode; frase?: string | null; children?: ReactNode }) {
  return (
    <section className="rounded-2xl bg-stone-50 p-4">
      <h3 className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-semibold text-stone-800">
          <span aria-hidden="true">{dibujo}</span> {titulo}
        </span>
        {valor && <span className="shrink-0 font-redonda text-2xl font-extrabold text-vencimientos-tinta">{valor}</span>}
      </h3>
      {children}
      {frase && <p className="mt-2 text-sm text-stone-600">{frase}</p>}
    </section>
  )
}

// En la pestaña Dinero, arriba: lo que pone cada una en casa, el colchón,
// las huchas de caprichos y el efectivo. «abrir»: al llegar desde el aviso del día 1.
export function SeccionDineroMes({ hogarId, abrir = false }: { hogarId: string; abrir?: boolean }) {
  const cuentas = useDinero()
  const hoy = hoyComoTexto()
  const listo = cuentas.estado === 'listo' && cuentas.empezado ? cuentas.datos : null
  const { ahora, esperando } = listo ? cuentasHastaHoy(listo, hoy) : { ahora: null, esperando: false }
  const pendiente = Boolean(ahora && !esperando && !ahora.completo)

  useEffect(() => {
    if (abrir) abrirDesplegable('dinero-mes')
  }, [abrir])

  const deEste = ahora ? nombreMes(sumarAlMes(ahora.mes, 1)) : ''
  usePublicarResumen(
    'dinero-mes',
    pendiente ? 1 : 0,
    pendiente,
    cuentas.estado === 'cargando' ? undefined : !ahora ? 'Las cuentas' : pendiente ? `Falta ${nombreMes(ahora.mes)}` : conMayuscula(deEste),
  )
  const resumen = !ahora
    ? 'Un número al mes y listo'
    : esperando
      ? `Empezáis el 1 de ${deEste}`
      : ahora.completo
        ? ahora.personas.map((p) => `${p.nombre} pone ${dinero(p.casa)}`).join(' · ')
        : `Falta poner lo de ${nombreMes(ahora.mes)}`

  return (
    <Desplegable
      id="dinero-mes"
      etiqueta="Las cuentas del mes"
      dibujo={dibujoDinero()}
      titulo={ahora ? conMayuscula(deEste) : 'Las cuentas de casa'}
      resumen={resumen}
      resumenAbierto={ahora ? null : undefined}
      resumenBaldosa={ahora ? <strong className="text-lg text-stone-800">{conMayuscula(deEste)}</strong> : undefined}
      color="vencimientos"
    >
      <div className="mt-3 flex flex-col gap-3">
        {cuentas.estado === 'cargando' && <p className="text-sm text-stone-500">Cargando…</p>}
        {cuentas.estado === 'error' && <p role="alert" className={avisoError}>{cuentas.mensaje}</p>}
        {cuentas.estado === 'falta-sql' && <p role="alert" className={avisoError}>{FALTA_SQL}</p>}
        {cuentas.estado === 'listo' && !cuentas.empezado && (
          <>
            <p className="text-sm text-stone-600">El día 1, cada una pone lo que ganó el mes anterior. La app dice cuánto va a casa, al colchón y a caprichos.</p>
            <button type="button" onClick={() => ir('/dinero/ajustes')} className={botonPrincipal}>
              ✨ Empezar
            </button>
          </>
        )}
        {listo && ahora && (
          <>
            {esperando ? <Esperando hogarId={hogarId} hoy={hoy} datos={listo} cuenta={ahora} /> : <ElMes key={ahora.mes} hogarId={hogarId} datos={listo} cuenta={ahora} />}
            <button type="button" onClick={() => ir('/dinero/ajustes')} className="self-center rounded-full px-4 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-100">
              ⚙️ Ajustes y resumen
            </button>
          </>
        )}
      </div>
    </Desplegable>
  )
}

function Colchon({ cuenta }: { cuenta: CuentaMes }) {
  const parte = cuenta.objetivo > 0 ? Math.max(0, Math.min(1, cuenta.colchon / cuenta.objetivo)) : 1
  return (
    <Numero
      dibujo="🐷"
      titulo="Colchón"
      valor={
        <>
          {dinero(cuenta.colchon)} <span className="text-sm font-semibold text-stone-600">de {dinero(cuenta.objetivo)}</span>
        </>
      }
    >
      <span className="mt-2 block h-3 w-full overflow-hidden rounded-full bg-stone-200">
        <span className="block h-full rounded-full bg-marca" style={{ width: `${parte * 100}%` }} />
      </span>
    </Numero>
  )
}

// Todo listo, pero las cuentas empiezan el mes que viene.
function Esperando({ hogarId, hoy, datos, cuenta }: { hogarId: string; hoy: string; datos: DatosDinero; cuenta: CuentaMes }) {
  const [error, setError] = useState<string | null>(null)
  async function empezarYa() {
    if (!supabase) return
    const { error } = await supabase.from('ajustes_dinero').update({ empieza: `${hoy.slice(0, 7)}-01` }).eq('hogar_id', hogarId)
    if (error) return setError(mensajeDeError(error))
    avisarDineroCambiado()
  }
  return (
    <>
      <p className="text-sm text-stone-600">
        Todo listo. El 1 de {nombreMes(sumarAlMes(cuenta.mes, 1))} ponéis lo que ganasteis en {nombreMes(cuenta.mes)}.
      </p>
      <Colchon cuenta={cuenta} />
      <Efectivo hogarId={hogarId} datos={datos} cuenta={cuenta} />
      {error && <p role="alert" className={avisoError}>{error}</p>}
      <button type="button" onClick={empezarYa} className={botonSecundario}>
        Empezar ya con {nombreMes(hoy.slice(0, 7))}
      </button>
    </>
  )
}

function Efectivo({ hogarId, datos, cuenta }: { hogarId: string; datos: DatosDinero; cuenta: CuentaMes }) {
  return (
    <Numero dibujo="💵" titulo="En efectivo">
      <EfectivoDeCadaUna hogarId={hogarId} datos={datos} cuenta={cuenta} />
    </Numero>
  )
}

function ElMes({ hogarId, datos, cuenta }: { hogarId: string; datos: DatosDinero; cuenta: CuentaMes }) {
  const [editando, setEditando] = useState(false)
  const mes = nombreMes(cuenta.mes)
  const puestos = cuenta.personas.filter((p) => p.ingreso !== null)
  const faltan = cuenta.personas.filter((p) => p.ingreso === null)
  // Si la otra persona pone lo suyo mientras tanto, los campos se actualizan.
  const clave = cuenta.personas.map((p) => p.ingreso ?? '-').join('/')

  return (
    <>
      {!cuenta.completo || editando ? (
        <section className="rounded-2xl bg-vencimientos/60 p-4">
          <h3 className="mb-3 font-semibold text-vencimientos-tinta">¿Cuánto ganasteis en {mes}?</h3>
          <IngresosDelMes key={clave} hogarId={hogarId} mes={cuenta.mes} datos={datos} boton={puestos.length ? 'Guardar' : 'Calcular'} alGuardar={() => setEditando(false)} />
          {puestos.length > 0 && faltan.length > 0 && <p className="mt-3 text-sm text-stone-600">Falta lo de {faltan.map((p) => p.nombre).join(' y ')}.</p>}
        </section>
      ) : (
        <button type="button" onClick={() => setEditando(true)} className="flex items-center gap-2 rounded-2xl px-1 py-1 text-left text-sm text-stone-600">
          <span className="flex-1">
            Ganado en {mes}: {cuenta.personas.map((p) => `${p.nombre} ${dinero(p.ingreso ?? 0)}`).join(' · ')}
          </span>
          <span className="shrink-0 font-semibold text-marca">Cambiar</span>
        </button>
      )}

      <Numero dibujo="🏠" titulo="Casa" valor={dinero(cuenta.ajustes.gasto_casa)} frase={fraseCasa(cuenta)}>
        {cuenta.completo && (
          <ul className="mt-3 flex flex-col gap-2">
            {cuenta.personas.map((p) => (
              <li key={p.id} className="flex items-start gap-2">
                <Avatar id={p.id} nombre={p.nombre} pequeno />
                <span className="min-w-0 flex-1">
                  {p.nombre} pone
                  {p.deReserva > 0 && <span className="block text-xs text-stone-500">🧊 {dinero(p.deReserva)} de su reserva</span>}
                  {p.apartado > 0 && <span className="block text-xs text-stone-500">🧊 y aparta {dinero(p.apartado)} para el invierno</span>}
                </span>
                <strong className="text-lg">{dinero(p.casa)}</strong>
              </li>
            ))}
          </ul>
        )}
      </Numero>
      <Colchon cuenta={cuenta} />
      <Numero dibujo="🎈" titulo="Caprichos" frase={fraseCaprichos(cuenta)}>
        <HuchasDeCaprichos hogarId={hogarId} datos={datos} cuenta={cuenta} />
      </Numero>
      <Efectivo hogarId={hogarId} datos={datos} cuenta={cuenta} />
    </>
  )
}
