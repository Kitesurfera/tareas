import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { calcularMeses, dinero, leerImporte, MAX_IMPORTE, nombreMes, repartirGasto, type DatosDinero } from '../lib/dinero'
import { hoyComoTexto } from '../lib/fechas'
import { cuentasHastaHoy, FALTA_SQL, useDinero } from '../lib/useDinero'
import { avisoError } from './estilos'
import { CampoDinero } from './IngresosDelMes'
import { Avatar } from './Piezas'

const chip = (elegido: boolean) =>
  `rounded-full border px-3 py-1.5 text-sm font-medium ${elegido ? 'border-marca bg-marca text-white' : 'border-stone-200 bg-white text-stone-700'}`

const porcentaje = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} %`

// No hay emoji de calculadora digital (🧮 es un ábaco): dibujada a mano.
function Calculadorita({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect x="5" y="2" width="22" height="28" rx="4.5" fill="#334155" />
      <rect x="8.5" y="5.5" width="15" height="6.5" rx="1.5" fill="#bbf7d0" />
      <path d="M17 7.5h3.5v1.4L18.6 11" fill="none" stroke="#166534" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      {[15, 19.75, 24.5].map((y) =>
        [8.5, 14, 19.5].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="4" height="3.2" rx="1" fill={x === 19.5 ? '#fb923c' : '#f8fafc'} />),
      )}
    </svg>
  )
}

// El botón que flota encima del 🧠, solo en la pestaña Dinero: cuánto pone
// cada una en un gasto puntual, según lo que ganó. Solo calcula: no guarda
// nada ni toca las cuentas del mes.
export function BotonCalculadora() {
  const [abierta, setAbierta] = useState(false)
  const boton = useRef<HTMLButtonElement>(null)
  const cerrar = () => {
    setAbierta(false)
    boton.current?.focus()
  }

  return (
    <>
      <button
        ref={boton}
        type="button"
        onClick={() => setAbierta(true)}
        aria-label="Repartir un gasto"
        title="Repartir un gasto según lo que ganó cada una"
        className="fixed right-4 bottom-[calc(10.5rem+env(safe-area-inset-bottom))] z-20 flex h-14 w-14 items-center justify-center rounded-full bg-vencimientos text-2xl shadow-[0_10px_24px_-8px_rgb(30_64_120/0.5)] ring-2 ring-white transition hover:brightness-105 active:scale-95 md:right-6 md:bottom-[5.75rem]"
      >
        <Calculadorita className="h-8 w-8" />
      </button>
      {abierta && createPortal(<Ventana onCerrar={cerrar} />, document.body)}
    </>
  )
}

function Ventana({ onCerrar }: { onCerrar: () => void }) {
  const cuentas = useDinero()
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onCerrar])

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-stone-900/40 backdrop-blur-[2px] md:items-center md:p-6" onClick={onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-repartir"
        className="flex max-h-[92svh] w-full max-w-lg animate-aparecer flex-col gap-4 overflow-y-auto rounded-t-[2rem] bg-crema p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-[2rem]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="titulo-repartir" className="flex items-center gap-2 text-xl font-extrabold text-vencimientos-tinta">
              <Calculadorita className="h-6 w-6" /> Repartir un gasto
            </h2>
            <p className="text-sm text-stone-600">Cada una pone según lo que ganó. Solo calcula, no guarda nada.</p>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-stone-500 shadow-sm">
            ✕
          </button>
        </div>
        {cuentas.estado === 'cargando' && <p className="text-sm text-stone-500">Cargando…</p>}
        {cuentas.estado === 'error' && <p role="alert" className={avisoError}>{cuentas.mensaje}</p>}
        {cuentas.estado === 'falta-sql' && <p role="alert" className={avisoError}>{FALTA_SQL}</p>}
        {cuentas.estado === 'listo' &&
          (cuentas.datos.personas.length < 2 ? (
            <p className="rounded-2xl bg-white p-4 text-sm text-stone-600">Aún no hay nadie más en casa con quien repartir. Invita a alguien desde Ajustes.</p>
          ) : (
            <Calculadora datos={cuentas.datos} hasta={cuentasHastaHoy(cuentas.datos, hoyComoTexto()).ahora.mes} />
          ))}
      </div>
    </div>
  )
}

function Calculadora({ datos, hasta }: { datos: DatosDinero; hasta: string }) {
  const [gasto, setGasto] = useState('')
  const [pagadora, setPagadora] = useState<string | null>(null)
  const [aMano, setAMano] = useState<Record<string, string>>({})

  // Los últimos meses con los números de todas, el más reciente primero.
  const meses = calcularMeses(datos, hasta)
    .filter((c) => c.completo && c.mes <= hasta && c.personas.every((p) => p.ingreso !== null))
    .slice(-3)
    .reverse()
  const [elegido, setElegido] = useState<string | null>(null)
  const mes = meses.find((c) => c.mes === elegido) ?? meses[0]

  // Si aún no hay ningún mes completo, se ponen aquí (sin guardarlos).
  const bases = mes
    ? mes.personas.map((p) => ({ id: p.id, nombre: p.nombre, base: Math.round(((p.ingreso ?? 0) - p.apartado) * 100) / 100 }))
    : datos.personas.map((p) => ({ id: p.id, nombre: p.nombre, base: leerImporte(aMano[p.id] ?? '') ?? -1 }))
  const importe = leerImporte(gasto)
  const valido = importe !== null && importe > 0 && importe <= MAX_IMPORTE && bases.every((b) => b.base >= 0)
  const partes = valido ? repartirGasto(importe, bases) : null
  const suma = Math.round(bases.reduce((s, b) => s + b.base, 0) * 100) / 100
  const paga = partes?.find((p) => p.id === pagadora)
  const aparta = mes?.personas.some((p) => p.apartado > 0)

  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center gap-3">
        <span className="min-w-0 flex-1 font-medium">¿Cuánto cuesta?</span>
        <CampoDinero etiqueta="Cuánto cuesta" texto={gasto} onCambio={setGasto} />
      </label>

      {meses.length > 1 && (
        <div role="group" aria-label="Con lo ganado en" className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-stone-600">Con lo ganado en</span>
          {meses.map((c) => (
            <button key={c.mes} type="button" aria-pressed={c.mes === mes.mes} onClick={() => setElegido(c.mes)} className={chip(c.mes === mes.mes)}>
              {nombreMes(c.mes)}
            </button>
          ))}
        </div>
      )}
      {mes ? (
        <p className="text-sm text-stone-600">
          {aparta ? 'Sin lo apartado para el invierno, en' : 'En'} {nombreMes(mes.mes)}: {bases.map((b) => `${b.nombre} ${dinero(b.base)}`).join(' · ')}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-stone-600">¿Cuánto ganó cada una ese mes? Aquí no se guarda.</p>
          {datos.personas.map((p) => (
            <div key={p.id} className="flex items-center gap-3">
              <Avatar id={p.id} nombre={p.nombre} pequeno />
              <span className="min-w-0 flex-1 truncate">{p.nombre}</span>
              <CampoDinero etiqueta={`Lo que ganó ${p.nombre}, para calcular`} texto={aMano[p.id] ?? ''} onCambio={(t) => setAMano({ ...aMano, [p.id]: t })} />
            </div>
          ))}
        </div>
      )}

      {partes && (
        <>
          <ul aria-label="Reparto" className="flex flex-col gap-2 rounded-xl bg-white p-3">
            {partes.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <Avatar id={p.id} nombre={p.nombre} pequeno />
                <span className="min-w-0 flex-1">
                  {p.nombre} pone <span className="text-sm text-stone-500">{porcentaje(p.porcentaje)}</span>
                </span>
                <strong className="text-lg">{dinero(p.pone)}</strong>
              </li>
            ))}
          </ul>
          <div role="group" aria-label="¿Ya lo ha pagado alguien?" className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-stone-600">¿Ya lo ha pagado alguien?</span>
            {partes.map((p) => (
              <button key={p.id} type="button" aria-pressed={p.id === pagadora} onClick={() => setPagadora(p.id === pagadora ? null : p.id)} className={chip(p.id === pagadora)}>
                {p.nombre}
              </button>
            ))}
          </div>
          {paga && (
            <ul className="rounded-xl bg-marca-suave px-3 py-2 text-sm">
              {partes.filter((p) => p.id !== paga.id && p.pone > 0).map((p) => (
                <li key={p.id}>
                  {p.nombre} le pasa <strong>{dinero(p.pone)}</strong> a {paga.nombre}.
                </li>
              ))}
              {partes.every((p) => p.id === paga.id || p.pone === 0) && <li>Nadie tiene que pasarle nada.</li>}
            </ul>
          )}
          <details className="text-sm text-stone-600">
            <summary className="cursor-pointer font-semibold">Cómo se calcula</summary>
            {suma > 0 ? (
              <>
                <p className="mt-2">Gasto × lo que ganó cada una ÷ lo que ganasteis entre todas</p>
                <ul className="mt-1 flex flex-col gap-1">
                  {partes.map((p) => (
                    <li key={p.id}>
                      {p.nombre}: {dinero(importe ?? 0)} × {dinero(p.base)} ÷ {dinero(suma)} = <strong>{dinero(p.pone)}</strong>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-2">Ese mes no entró nada, así que va a partes iguales.</p>
            )}
          </details>
        </>
      )}
    </div>
  )
}
