import { useState } from 'react'
import { colorDePersona } from '../lib/colores'
import { calcularMeses, dinero, mesDe, nombreMes, nombreMesConAnio, nombreMesCorto, sumarAlMes, type CuentaMes } from '../lib/dinero'
import { hoyComoTexto } from '../lib/fechas'
import { volver } from '../lib/ruta'
import { useDinero } from '../lib/useDinero'
import { avisoError } from './estilos'
import { Avatar, Etiqueta } from './Piezas'

// #/dinero/anio: los próximos 12 meses (con flechas para ver otros):
// lo previsto de cada una, lo que aporta a casa, la reserva de invierno y
// cómo crece el colchón.
export function PantallaAnioDinero() {
  const dineroHogar = useDinero()
  const hoy = hoyComoTexto()
  const mesHoy = mesDe(hoy)
  const [desde, setDesde] = useState(mesHoy)
  const datos = dineroHogar.estado === 'listo' ? dineroHogar.datos : null
  const hasta = sumarAlMes(desde, 11)
  const primero = datos ? mesDe(datos.ajustes.empieza) : mesHoy
  const cuentas = datos && hasta >= primero ? calcularMeses(datos, hasta, hoy) : []
  const ventana = Array.from({ length: 12 }, (_, i) => sumarAlMes(desde, i)).map((mes) => ({ mes, cuenta: cuentas.find((c) => c.mes === mes) ?? null }))
  const conCuentas = ventana.flatMap((v) => (v.cuenta ? [v.cuenta] : []))

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-6xl lg:px-10 lg:py-10">
      <button type="button" onClick={() => volver('/vencimientos')} className="self-start text-sm font-medium text-marca">
        ← Dinero
      </button>
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-vencimientos-tinta">📅 El año</h1>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setDesde(sumarAlMes(desde, -12))}
            disabled={sumarAlMes(desde, -1) < primero}
            aria-label="Los 12 meses anteriores"
            className="flex h-10 w-10 items-center justify-center rounded-full text-xl text-vencimientos-tinta disabled:text-stone-300"
          >
            ‹
          </button>
          <span className="text-sm font-semibold text-stone-600">
            {nombreMesCorto(desde)} {desde.slice(2, 4)} – {nombreMesCorto(hasta)} {hasta.slice(2, 4)}
          </span>
          <button
            type="button"
            onClick={() => setDesde(sumarAlMes(desde, 12))}
            disabled={desde >= sumarAlMes(mesHoy, 24)}
            aria-label="Los 12 meses siguientes"
            className="flex h-10 w-10 items-center justify-center rounded-full text-xl text-vencimientos-tinta disabled:text-stone-300"
          >
            ›
          </button>
        </div>
      </header>

      {dineroHogar.estado === 'cargando' && <p className="text-stone-400">Cargando…</p>}
      {dineroHogar.estado === 'error' && <p role="alert" className={avisoError}>{dineroHogar.mensaje}</p>}
      {(dineroHogar.estado === 'sin-empezar' || dineroHogar.estado === 'falta-sql') && (
        <p className="text-stone-500">Primero empieza las cuentas en la pestaña Dinero.</p>
      )}

      {datos && conCuentas.length > 0 && (
        <div className="contents lg:grid lg:grid-cols-2 lg:gap-6">
          <Resumen cuentas={conCuentas} />
          <div className="contents lg:flex lg:flex-col lg:gap-6">
            <GraficaIngresos cuentas={conCuentas} />
            <GraficaColchon cuentas={conCuentas} />
          </div>
        </div>
      )}

      {datos && (
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ventana.map(({ mes, cuenta }) => (
            <li key={mes}>{cuenta ? <TarjetaMes cuenta={cuenta} /> : <MesSinCuentas mes={mes} />}</li>
          ))}
        </ol>
      )}
    </main>
  )
}

function Resumen({ cuentas }: { cuentas: CuentaMes[] }) {
  const ultima = cuentas[cuentas.length - 1]
  const personas = ultima.personas.map((p) => ({
    ...p,
    entra: cuentas.reduce((s, c) => s + (c.personas.find((x) => x.id === p.id)?.limpio ?? 0) + (c.personas.find((x) => x.id === p.id)?.extra ?? 0), 0),
    aCasa: cuentas.reduce((s, c) => s + (c.personas.find((x) => x.id === p.id)?.parte ?? 0), 0),
  }))
  const casa = cuentas.reduce((s, c) => s + c.gastosCasa, 0)
  const mesesFlojos = cuentas.filter((c) => c.hueco > 0).length
  return (
    <section className="tarjeta flex flex-col gap-3">
      <h2 className="font-bold">En estos 12 meses</h2>
      <ul className="flex flex-col gap-2 text-sm">
        {personas.map((p) => (
          <li key={p.id} className="flex items-center gap-2">
            <Avatar id={p.id} nombre={p.nombre} pequeno />
            <span className="flex-1">
              <strong>{p.nombre}</strong>: entran {dinero(Math.round(p.entra))}, a casa {dinero(Math.round(p.aCasa))}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-stone-600">
        🏠 Casa: {dinero(Math.round(casa))} · 🐷 Colchón al final: <strong>{dinero(Math.round(ultima.colchon))}</strong>
        {mesesFlojos > 0 && ` · 💬 ${mesesFlojos} ${mesesFlojos === 1 ? 'mes flojo' : 'meses flojos'}`}
      </p>
    </section>
  )
}

// Lo que entra cada mes a cada una, en barras de su color.
function GraficaIngresos({ cuentas }: { cuentas: CuentaMes[] }) {
  const maximo = Math.max(1, ...cuentas.flatMap((c) => c.personas.map((p) => p.limpio + p.extra)))
  return (
    <section className="tarjeta">
      <h2 className="font-bold">💰 Lo que entra cada mes</h2>
      <div className="mt-3 flex h-36 items-end gap-1" role="img" aria-label="Gráfica de lo que entra cada mes a cada una">
        {cuentas.map((c) => (
          <div key={c.mes} className="flex h-full flex-1 flex-col justify-end">
            <div className="flex h-full items-end justify-center gap-px">
              {c.personas.map((p) => (
                <span
                  key={p.id}
                  className={`w-full max-w-3 rounded-t-sm ${colorDePersona(p.id)} ${c.real ? '' : 'opacity-60'}`}
                  style={{ height: `${((p.limpio + p.extra) / maximo) * 100}%` }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1" aria-hidden="true">
        {cuentas.map((c) => (
          <span key={c.mes} className={`flex-1 text-center text-[10px] ${c.actual ? 'font-bold text-vencimientos-tinta' : 'text-stone-400'}`}>
            {nombreMesCorto(c.mes).charAt(0).toUpperCase()}
          </span>
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-3 text-xs text-stone-500">
        {cuentas[0].personas.map((p) => (
          <span key={p.id} className="flex items-center gap-1">
            <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${colorDePersona(p.id)}`} /> {p.nombre}
          </span>
        ))}
        <span>(lo previsto, más claro)</span>
      </p>
    </section>
  )
}

// El colchón al final de cada mes, con la línea del objetivo.
function GraficaColchon({ cuentas }: { cuentas: CuentaMes[] }) {
  const ancho = 300
  const alto = 110
  const objetivo = cuentas[cuentas.length - 1].objetivoColchon
  const maximo = Math.max(1, objetivo * 1.15, ...cuentas.map((c) => c.colchon))
  const x = (i: number) => (cuentas.length === 1 ? ancho / 2 : (i * ancho) / (cuentas.length - 1))
  const y = (v: number) => alto - (Math.max(0, v) / maximo) * alto
  const puntos = cuentas.map((c, i) => `${x(i).toFixed(1)},${y(c.colchon).toFixed(1)}`).join(' ')
  return (
    <section className="tarjeta">
      <h2 className="font-bold">🐷 El colchón, mes a mes</h2>
      <svg viewBox={`-6 -6 ${ancho + 12} ${alto + 12}`} className="mt-3 w-full" role="img" aria-label={`El colchón va de ${dinero(cuentas[0].colchon)} a ${dinero(cuentas[cuentas.length - 1].colchon)}; el objetivo es ${dinero(objetivo)}`}>
        <line x1={0} x2={ancho} y1={y(objetivo)} y2={y(objetivo)} className="text-stone-400" stroke="currentColor" strokeDasharray="4 4" strokeWidth={1.5} />
        <polyline points={puntos} fill="none" className="text-marca" stroke="currentColor" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
        {cuentas.map((c, i) => (
          <circle key={c.mes} cx={x(i)} cy={y(c.colchon)} r={c.actual ? 5 : 3} className={c.real ? 'text-marca' : 'text-marca/50'} fill="currentColor" />
        ))}
      </svg>
      <p className="mt-1 flex justify-between text-xs text-stone-500">
        <span>{nombreMesConAnio(cuentas[0].mes)}</span>
        <span>- - - objetivo {dinero(Math.round(objetivo))}</span>
        <span>{nombreMesConAnio(cuentas[cuentas.length - 1].mes)}</span>
      </p>
    </section>
  )
}

function TarjetaMes({ cuenta }: { cuenta: CuentaMes }) {
  const estado = cuenta.actual ? { texto: 'Ahora', clase: 'bg-vencimientos text-vencimientos-tinta' } : cuenta.real ? { texto: 'Pasado', clase: 'bg-stone-100 text-stone-600' } : { texto: 'Previsto', clase: 'bg-amber-50 text-amber-800' }
  return (
    <article className={`tarjeta flex h-full flex-col gap-2 p-4 ${cuenta.actual ? 'ring-2 ring-vencimientos-tinta/30' : ''}`}>
      <header className="flex items-center justify-between">
        <h3 className="font-bold first-letter:uppercase">{nombreMes(cuenta.mes)} <span className="font-normal text-stone-400">{cuenta.mes.slice(0, 4)}</span></h3>
        <Etiqueta className={estado.clase}>{estado.texto}</Etiqueta>
      </header>
      <ul className="flex flex-col gap-1.5 text-sm">
        {cuenta.personas.map((p) => (
          <li key={p.id} className="flex items-start gap-2">
            <Avatar id={p.id} nombre={p.nombre} pequeno />
            <span className="flex-1">
              <span className="flex justify-between gap-2">
                <span>Entra <strong>{dinero(Math.round(p.limpio + p.extra))}</strong></span>
                <span className="text-stone-500">casa {dinero(Math.round(p.parte))}</span>
              </span>
              {(p.apartadoReserva > 0 || p.deReserva > 0) && (
                <span className="block text-xs text-sky-800">
                  🧊 {p.apartadoReserva > 0 ? `aparta ${dinero(Math.round(p.apartadoReserva))}` : `pone ${dinero(Math.round(p.deReserva))}`} · reserva {dinero(Math.round(p.reserva))}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-auto flex justify-between border-t border-stone-100 pt-2 text-sm text-stone-600">
        <span>🏠 {dinero(Math.round(cuenta.gastosCasa))}</span>
        <span>🐷 {dinero(Math.round(cuenta.colchon))}</span>
      </p>
      {cuenta.hueco > 0 && <p className="rounded-xl bg-amber-50 p-2 text-xs text-amber-900">💬 Faltan {dinero(Math.round(cuenta.hueco))}: salen de los ahorros.</p>}
    </article>
  )
}

function MesSinCuentas({ mes }: { mes: string }) {
  return (
    <article className="flex h-full flex-col justify-center rounded-3xl border border-dashed border-stone-300 p-4 text-sm text-stone-400">
      <p className="font-semibold first-letter:uppercase">{nombreMesConAnio(mes)}</p>
      <p>Aún no llevabais las cuentas.</p>
    </article>
  )
}
