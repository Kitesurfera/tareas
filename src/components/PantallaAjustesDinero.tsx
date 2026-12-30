import { useState, type ReactNode } from 'react'
import { probarAviso } from '../lib/avisos'
import { segunPais } from '../lib/pais'
import { comoTexto, conMayuscula, dinero, leerImporte, MAX_GANADO, MAX_IMPORTE, mesDe, mesDeLasCuentas, nombreMes, nombreMesConAnio, numeroMes, sumarAlMes, type Correccion, type CuentaMes, type DatosDinero } from '../lib/dinero'
import { mensajeDeError } from '../lib/errores'
import { hoyComoTexto } from '../lib/fechas'
import { volver } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { avisarDineroCambiado, cuentasHastaHoy, FALTA_SQL, mesParaEmpezar, useDinero, type EstadoDinero } from '../lib/useDinero'
import { avisoError, botonPrincipal, botonSecundario, campoBase, estiloChip } from './estilos'
import { CampoDinero, IngresosDelMes } from './IngresosDelMes'
import { Avatar } from './Piezas'

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

type Listo = Extract<EstadoDinero, { estado: 'listo' }>

// #/dinero/ajustes: todo lo que se puede cambiar del dinero, los ahorros de
// cada una y los meses anteriores.
export function PantallaAjustesDinero({ hogarId }: { hogarId: string }) {
  const cuentas = useDinero()
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-3xl lg:px-10">
      <header>
        <button type="button" onClick={() => volver('/vencimientos')} className="mb-3 text-sm font-medium text-marca">
          ← Dinero
        </button>
        <h1 className="text-2xl font-bold">⚙️ Ajustes y resumen</h1>
      </header>
      {cuentas.estado === 'cargando' && <p className="text-stone-500">Cargando…</p>}
      {cuentas.estado === 'error' && <p role="alert" className={avisoError}>{cuentas.mensaje}</p>}
      {cuentas.estado === 'falta-sql' && <p role="alert" className={avisoError}>{FALTA_SQL}</p>}
      {cuentas.estado === 'listo' && <Formulario hogarId={hogarId} cuentas={cuentas} />}
      {cuentas.estado === 'listo' && cuentas.empezado && (
        <>
          <MesesAnteriores hogarId={hogarId} datos={cuentas.datos} />
          <ProbarAviso />
        </>
      )}
    </main>
  )
}

function Tarjeta({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="tarjeta flex flex-col gap-4">
      <h2 className="text-lg font-bold">{titulo}</h2>
      {children}
    </section>
  )
}

function Linea({ texto, nota, children }: { texto: string; nota?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="font-medium">{texto}</span>
        {nota && <span className="block text-xs text-stone-500">{nota}</span>}
      </span>
      {children}
    </div>
  )
}

type PersonaEditable = { ahorros: string; efectivo: string; pctCaprichos: string; hucha: string; conReserva: boolean; pct: string; verano: number[]; reserva: string }

function Formulario({ hogarId, cuentas }: { hogarId: string; cuentas: Listo }) {
  const { datos, empezado, existe, ahorrosDeAntes } = cuentas
  const hoy = hoyComoTexto()
  // Lo que calcula la app ahora mismo (al empezar, cero).
  const ahora = empezado ? cuentasHastaHoy(datos, hoy).ahora : null
  const [antes] = useState(() => ({
    colchon: ahora ? comoTexto(ahora.colchon) : '',
    huchaComun: ahora ? comoTexto(ahora.huchaComun) : '',
    personas: Object.fromEntries(
      datos.personas.map((p): [string, PersonaEditable] => {
        const perfil = datos.perfiles.find((x) => x.miembro_id === p.id)
        return [
          p.id,
          {
            ahorros: ahora ? comoTexto(ahora.ahorros[p.id]) : ahorrosDeAntes[p.id] ? comoTexto(ahorrosDeAntes[p.id]) : '',
            efectivo: ahora ? comoTexto(ahora.efectivo[p.id]) : '',
            pctCaprichos: perfil?.porcentaje_caprichos ? String(perfil.porcentaje_caprichos) : '',
            hucha: ahora ? comoTexto(ahora.huchas[p.id]) : '',
            conReserva: (perfil?.porcentaje_reserva ?? 0) > 0,
            pct: String(perfil?.porcentaje_reserva || 25),
            verano: perfil?.meses_verano.length ? perfil.meses_verano : segunPais([6, 7, 8, 9], [12, 1, 2, 3]),
            reserva: ahora ? comoTexto(ahora.reservas[p.id]) : '',
          },
        ]
      }),
    ),
  }))
  const [casa, setCasa] = useState(empezado ? comoTexto(datos.ajustes.gasto_casa) : '')
  const [mesesColchon, setMesesColchon] = useState(comoTexto(datos.ajustes.meses_colchon))
  const [bolsa, setBolsa] = useState(comoTexto(datos.ajustes.bolsa_comun))
  const [colchon, setColchon] = useState(antes.colchon)
  const [huchaComun, setHuchaComun] = useState(antes.huchaComun)
  const [personas, setPersonas] = useState(antes.personas)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cambiar = (id: string, cambios: Partial<PersonaEditable>) => setPersonas((todas) => ({ ...todas, [id]: { ...todas[id], ...cambios } }))
  const objetivo = Math.round((leerImporte(casa) ?? 0) * (leerImporte(mesesColchon) ?? 0))

  async function guardar() {
    if (!supabase) return
    const cliente = supabase
    const gasto_casa = leerImporte(casa)
    const meses_colchon = leerImporte(mesesColchon)
    const bolsa_comun = leerImporte(bolsa || '0')
    if (gasto_casa === null || gasto_casa <= 0 || gasto_casa > MAX_IMPORTE) return setError('Pon lo que cuesta la casa al mes.')
    if (meses_colchon === null || meses_colchon < 0 || meses_colchon > 24) return setError('El colchón puede ser de 0 a 24 meses.')
    if (bolsa_comun === null || bolsa_comun < 0 || bolsa_comun > MAX_IMPORTE) return setError('Revisa los caprichos conjuntos.')

    // Lo que hay de verdad: se apunta la diferencia con lo calculado.
    const empieza = empezado ? mesDe(datos.ajustes.empieza) : mesParaEmpezar(hoy)
    // Si las cuentas aún no han empezado, se apunta en el mes de ahora: así
    // vale igual aunque luego se empiece antes.
    const delCalendario = mesDeLasCuentas(hoy)
    const mes = ahora && ahora.mes < delCalendario ? ahora.mes : delCalendario
    // Se compara con lo que saldrá con los ajustes nuevos: si a la vez cambia
    // el gasto de casa, las cuentas de este mes también cambian.
    const perfiles = datos.personas.map((p) => {
      const x = personas[p.id]
      return { miembro_id: p.id, porcentaje_reserva: x.conReserva ? Number(x.pct) || 0 : 0, porcentaje_caprichos: Number(x.pctCaprichos) || 0, meses_verano: x.conReserva ? x.verano : [] }
    })
    const delMes = { gasto_casa, meses_colchon, bolsa_comun }
    const saldra = empezado
      ? cuentasHastaHoy(
          {
            ...datos,
            ajustes: { ...datos.ajustes, ...delMes },
            perfiles,
            meses: Object.fromEntries(Object.entries(datos.meses).map(([m, a]) => [m, m >= delCalendario ? delMes : a])),
            ingresos: datos.ingresos.map((i) => {
              const perfil = perfiles.find((x) => x.miembro_id === i.miembro_id)
              return i.mes < delCalendario || !perfil ? i : { ...i, porcentaje_caprichos: perfil.porcentaje_caprichos, porcentaje_reserva: perfil.meses_verano.includes(numeroMes(i.mes)) ? perfil.porcentaje_reserva : 0 }
            }),
          },
          hoy,
        ).ahora
      : null
    const correcciones: Correccion[] = []
    const comparar = (que: Correccion['que'], miembro_id: string | null, nuevo: string, viejo: string, calculado: number, nombre: string): string | null => {
      if (empezado && nuevo === viejo) return null
      const n = leerImporte(nuevo || '0')
      if (n === null || n < 0 || n > MAX_GANADO) return `Revisa ${nombre}.`
      const importe = Math.round((n - calculado) * 100) / 100
      if (importe !== 0) correcciones.push({ que, miembro_id, mes, antes: !ahora?.completo, importe })
      return null
    }
    let fallo = comparar('colchon', null, colchon, antes.colchon, saldra?.colchon ?? 0, 'lo que hay en el colchón')
    fallo ??= comparar('caprichos_comunes', null, huchaComun, antes.huchaComun, saldra?.huchaComun ?? 0, 'lo que hay en la hucha conjunta')
    for (const p of datos.personas) {
      const x = personas[p.id]
      const pct = Number(x.pct)
      const pctCaprichos = Number(x.pctCaprichos)
      fallo ??= comparar('ahorros', p.id, x.ahorros, antes.personas[p.id].ahorros, saldra?.ahorros[p.id] ?? 0, `los ahorros de ${p.nombre}`)
      fallo ??= comparar('efectivo', p.id, x.efectivo, antes.personas[p.id].efectivo, saldra?.efectivo[p.id] ?? 0, `el efectivo de ${p.nombre}`)
      // El efectivo es una parte de los ahorros: no puede haber más.
      if (x.efectivo !== antes.personas[p.id].efectivo && (leerImporte(x.efectivo || '0') ?? 0) > (leerImporte(x.ahorros || '0') ?? 0))
        fallo ??= `Los ahorros de ${p.nombre} incluyen su efectivo: tienen que ser al menos ${dinero(leerImporte(x.efectivo) ?? 0)}.`
      fallo ??= comparar('caprichos', p.id, x.hucha, antes.personas[p.id].hucha, saldra?.huchas[p.id] ?? 0, `la hucha de ${p.nombre}`)
      if (!(Number.isInteger(pctCaprichos) && pctCaprichos >= 0 && pctCaprichos <= 100)) fallo ??= `El % de caprichos de ${p.nombre} va de 0 a 100.`
      fallo ??= comparar('reserva', p.id, x.reserva, antes.personas[p.id].reserva, saldra?.reservas[p.id] ?? 0, `la reserva de ${p.nombre}`)
      if (x.conReserva && !(Number.isInteger(pct) && pct >= 1 && pct <= 100)) fallo ??= `El % de la reserva de ${p.nombre} va de 1 a 100.`
      if (x.conReserva && (x.verano.length === 0 || x.verano.length === 12)) fallo ??= `Elige los meses en los que ${p.nombre} aparta (de 1 a 11).`
    }
    if (fallo) return setError(fallo)

    setGuardando(true)
    setError(null)
    // Primero cada persona y lo que hay; lo último, el gasto de casa: hasta
    // entonces las cuentas no han empezado, y si algo falla se puede repetir.
    for (const { miembro_id, ...perfil } of perfiles) {
      const { error } = datos.perfiles.some((y) => y.miembro_id === miembro_id)
        ? await cliente.from('perfiles_dinero').update(perfil).eq('miembro_id', miembro_id)
        : await cliente.from('perfiles_dinero').insert({ hogar_id: hogarId, miembro_id, ...perfil })
      if (error) return fallar(error)
    }
    if (!empezado) {
      const { error } = await cliente.from('correcciones_dinero').delete().eq('hogar_id', hogarId)
      if (error) return fallar(error)
    }
    if (correcciones.length > 0) {
      const { error } = await cliente.from('correcciones_dinero').insert(correcciones.map((c) => ({ ...c, mes: `${c.mes}-01`, hogar_id: hogarId })))
      if (error) return fallar(error)
    }
    const ajustes = { gasto_casa, meses_colchon, bolsa_comun, empieza: `${empieza}-01` }
    const { error } = existe
      ? await cliente.from('ajustes_dinero').update(ajustes).eq('hogar_id', hogarId)
      : await cliente.from('ajustes_dinero').insert({ hogar_id: hogarId, ...ajustes })
    if (error) return fallar(error)
    avisarDineroCambiado()
    volver('/vencimientos')
  }

  function fallar(e: Parameters<typeof mensajeDeError>[0]) {
    setGuardando(false)
    setError(mensajeDeError(e))
    // Por si una parte sí se guardó: que no se apunte dos veces.
    avisarDineroCambiado()
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        void guardar()
      }}
    >
      <Tarjeta titulo="🏠 Casa, colchón y caprichos">
        <Linea texto="Gasto de casa al mes" nota="Todo junto, con seguros y suscripciones.">
          <CampoDinero etiqueta="Gasto de casa al mes" texto={casa} onCambio={setCasa} />
        </Linea>
        <Linea texto="Meses de colchón" nota={`Objetivo: ${dinero(objetivo)}`}>
          <input className={`${campoBase} w-20 py-2 text-center`} inputMode="decimal" aria-label="Meses de colchón" value={mesesColchon} onChange={(e) => setMesesColchon(e.target.value)} />
        </Linea>
        <Linea texto="Hay ahora en el colchón">
          <CampoDinero etiqueta="Hay ahora en el colchón" texto={colchon} onCambio={setColchon} />
        </Linea>
        <Linea texto="Caprichos conjuntos" nota="Lo que va cada mes a la hucha de las dos.">
          <CampoDinero etiqueta="Caprichos conjuntos al mes" texto={bolsa} onCambio={setBolsa} />
        </Linea>
        {empezado && (
          <Linea texto="Hay ahora en la hucha conjunta">
            <CampoDinero etiqueta="Hay ahora en la hucha conjunta" texto={huchaComun} onCambio={setHuchaComun} />
          </Linea>
        )}
      </Tarjeta>

      {datos.personas.map((p) => {
        const x = personas[p.id]
        return (
          <section key={p.id} className="tarjeta flex flex-col gap-4">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Avatar id={p.id} nombre={p.nombre} pequeno /> {p.nombre}
            </h2>
            <Linea texto="Ahorros ahora" nota="Todos: banco y efectivo, sin el colchón.">
              <CampoDinero etiqueta={`Ahorros de ${p.nombre}`} texto={x.ahorros} onCambio={(t) => cambiar(p.id, { ahorros: t })} />
            </Linea>
            <Linea texto="💵 De ellos, en efectivo">
              <CampoDinero etiqueta={`Efectivo de ${p.nombre}`} texto={x.efectivo} onCambio={(t) => cambiar(p.id, { efectivo: t })} />
            </Linea>
            <Linea texto="🎈 A sus caprichos" nota="De lo que gana cada mes.">
              <span className="flex shrink-0 items-center gap-2">
                <input
                  className={`${campoBase} w-20 py-2 text-center`}
                  inputMode="numeric"
                  placeholder="0"
                  aria-label={`Porcentaje para caprichos de ${p.nombre}`}
                  value={x.pctCaprichos}
                  onChange={(e) => cambiar(p.id, { pctCaprichos: e.target.value })}
                />
                %
              </span>
            </Linea>
            {empezado && (
              <Linea texto="Hay ahora en su hucha">
                <CampoDinero etiqueta={`Hucha de ${p.nombre}`} texto={x.hucha} onCambio={(t) => cambiar(p.id, { hucha: t })} />
              </Linea>
            )}
            <label className="flex items-center justify-between gap-3">
              <span className="font-medium">🧊 Reserva para el invierno</span>
              <input type="checkbox" aria-label={`Reserva para el invierno de ${p.nombre}`} className="h-6 w-6 accent-marca" checked={x.conReserva} onChange={(e) => cambiar(p.id, { conReserva: e.target.checked })} />
            </label>
            {x.conReserva && (
              <>
                <Linea texto="Aparta" nota="De lo que gana en estos meses:">
                  <span className="flex items-center gap-2">
                    <input className={`${campoBase} w-20 py-2 text-center`} inputMode="numeric" aria-label={`Porcentaje que aparta ${p.nombre}`} value={x.pct} onChange={(e) => cambiar(p.id, { pct: e.target.value })} />%
                  </span>
                </Linea>
                <div role="group" aria-label={`Meses en los que aparta ${p.nombre}`} className="grid grid-cols-4 gap-1.5 min-[380px]:grid-cols-6">
                  {MESES.map((m, i) => {
                    const activo = x.verano.includes(i + 1)
                    return (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={activo}
                        onClick={() => cambiar(p.id, { verano: activo ? x.verano.filter((n) => n !== i + 1) : [...x.verano, i + 1].sort((a, b) => a - b) })}
                        className={`${estiloChip(activo, true)} px-0`}
                      >
                        {m}
                      </button>
                    )
                  })}
                </div>
              </>
            )}
            {(x.conReserva || Boolean(ahora?.reservas[p.id])) && (
              <Linea texto="Hay ahora en la reserva" nota="El resto del año pone un poco cada mes.">
                <CampoDinero etiqueta={`Reserva de ${p.nombre}`} texto={x.reserva} onCambio={(t) => cambiar(p.id, { reserva: t })} />
              </Linea>
            )}
          </section>
        )
      })}

      {error && <p role="alert" className={avisoError}>{error}</p>}
      <button type="submit" disabled={guardando} className={botonPrincipal}>
        {guardando ? 'Guardando…' : empezado ? 'Guardar' : 'Guardar y empezar'}
      </button>
    </form>
  )
}

// Los meses que ya pasaron, por si hay que corregir algo.
function MesesAnteriores({ hogarId, datos }: { hogarId: string; datos: DatosDinero }) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const { meses } = cuentasHastaHoy(datos, hoyComoTexto())
  const anteriores = meses.slice(0, -1).reverse()
  if (anteriores.length === 0) return null
  const resumen = (c: CuentaMes) =>
    c.completo ? c.personas.map((p) => `${p.nombre} puso ${dinero(p.casa)}`).join(' · ') : `Sin terminar: no cuenta hasta que pongáis lo de ${nombreMes(c.mes)}`
  return (
    <Tarjeta titulo="🗓️ Meses anteriores">
      <ul className="flex flex-col divide-y divide-stone-100">
        {anteriores.map((c) => (
          <li key={c.mes} className="py-3 first:pt-0 last:pb-0">
            <button type="button" aria-expanded={abierto === c.mes} onClick={() => setAbierto(abierto === c.mes ? null : c.mes)} className="flex w-full items-center gap-3 text-left">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{conMayuscula(nombreMesConAnio(sumarAlMes(c.mes, 1)))}</span>
                <span className="block text-sm text-stone-500">{resumen(c)}</span>
              </span>
              <span className="shrink-0 text-sm font-semibold text-marca">{abierto === c.mes ? 'Cerrar' : 'Cambiar'}</span>
            </button>
            {abierto === c.mes && (
              <div className="mt-3">
                <p className="mb-3 text-sm font-medium">Lo que ganasteis en {nombreMes(c.mes)}:</p>
                <IngresosDelMes hogarId={hogarId} mes={c.mes} datos={datos} boton="Guardar" alGuardar={() => setAbierto(null)} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </Tarjeta>
  )
}

function ProbarAviso() {
  const [estado, setEstado] = useState<{ texto: string; mal?: boolean } | null>(null)
  const [enviando, setEnviando] = useState(false)
  async function probar() {
    setEnviando(true)
    try {
      const enviados = await probarAviso('dinero')
      setEstado(enviados > 0 ? { texto: 'Enviado: te llegará en unos segundos.' } : { texto: 'No tienes los avisos activados en ningún móvil. Actívalos en Ajustes (⚙️ del inicio).', mal: true })
    } catch (e) {
      setEstado({ texto: e instanceof Error ? e.message : 'No se ha podido mandar.', mal: true })
    }
    setEnviando(false)
  }
  return (
    <Tarjeta titulo="🔔 Aviso del día 1">
      <p className="text-sm text-stone-600">Os llega a cada una a la hora de su aviso diario, si aún no ha puesto lo suyo.</p>
      <button type="button" onClick={probar} disabled={enviando} className={botonSecundario}>
        {enviando ? 'Enviando…' : 'Probar el aviso'}
      </button>
      {estado && <p role={estado.mal ? 'alert' : 'status'} className={estado.mal ? avisoError : 'text-sm text-stone-600'}>{estado.texto}</p>}
    </Tarjeta>
  )
}
