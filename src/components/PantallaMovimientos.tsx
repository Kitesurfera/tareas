import { useState } from 'react'
import { dinero, infoCategoria, mesDe, nombreMesConAnio, type Movimiento, type TipoMovimiento } from '../lib/dinero'
import { fechaCorta } from '../lib/fechas'
import { ir, volver } from '../lib/ruta'
import { useDinero } from '../lib/useDinero'
import { avisoError, estiloChip } from './estilos'
import { Avatar, Vacio } from './Piezas'

const FILTROS: { valor: TipoMovimiento | 'todos'; texto: string }[] = [
  { valor: 'todos', texto: 'Todo' },
  { valor: 'pago_casa', texto: '🛒 Casa' },
  { valor: 'ingreso', texto: '💶 Ingresos' },
  { valor: 'gasto_trabajo', texto: '✈️ Trabajo' },
  { valor: 'colchon', texto: '🐷 Colchón' },
  { valor: 'ahorros', texto: '🏦 Saldos' },
]

// Cómo se ve el importe: lo que entra, en verde; lo que sale, en negro.
function importeVisible(m: Movimiento): { texto: string; clase: string } {
  if (m.tipo === 'ingreso') return { texto: `+${dinero(m.importe)}`, clase: 'text-marca' }
  if (m.tipo === 'ahorros') return { texto: `= ${dinero(m.importe)}`, clase: 'text-stone-600' }
  if (m.tipo === 'colchon') return { texto: m.importe > 0 ? `+${dinero(m.importe)}` : dinero(m.importe), clase: m.importe > 0 ? 'text-marca' : 'text-stone-800' }
  return { texto: `−${dinero(m.importe)}`, clase: 'text-stone-800' }
}

// #/dinero/movimientos: todo lo apuntado, por meses (lo último, primero).
export function PantallaMovimientos() {
  const dineroHogar = useDinero()
  const [filtro, setFiltro] = useState<TipoMovimiento | 'todos'>('todos')
  const datos = dineroHogar.estado === 'listo' ? dineroHogar.datos : null
  const nombre = (id: string) => datos?.personas.find((p) => p.id === id)?.nombre ?? '—'
  const lista = (datos?.movimientos ?? []).filter((m) => filtro === 'todos' || m.tipo === filtro).slice().reverse()
  const meses = [...new Set(lista.map((m) => mesDe(m.fecha)))]

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-3xl lg:px-10 lg:py-10">
      <button type="button" onClick={() => volver('/vencimientos')} className="self-start text-sm font-medium text-marca">
        ← Dinero
      </button>
      <h1 className="text-2xl font-extrabold text-vencimientos-tinta">📋 Movimientos</h1>

      {dineroHogar.estado === 'cargando' && <p className="text-stone-400">Cargando…</p>}
      {dineroHogar.estado === 'error' && <p role="alert" className={avisoError}>{dineroHogar.mensaje}</p>}
      {(dineroHogar.estado === 'sin-empezar' || dineroHogar.estado === 'falta-sql') && (
        <p className="text-stone-500">Primero empieza las cuentas en la pestaña Dinero.</p>
      )}

      {datos && (
        <>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Qué se ve">
            {FILTROS.map((f) => (
              <button key={f.valor} type="button" aria-pressed={filtro === f.valor} onClick={() => setFiltro(f.valor)} className={`shrink-0 ${estiloChip(filtro === f.valor, true)}`}>
                {f.texto}
              </button>
            ))}
          </div>

          {lista.length === 0 && (
            <div className="tarjeta">
              <Vacio dibujo="📋" color="vencimientos">
                Aún no hay nada apuntado. Usa los botones de «Este mes» (🛒 Pago de casa, 💶 Ingreso…).
              </Vacio>
            </div>
          )}

          {meses.map((mes) => (
            <section key={mes} className="tarjeta px-5 py-3">
              <h2 className="pt-1 text-sm font-semibold text-stone-500 first-letter:uppercase">{nombreMesConAnio(mes)}</h2>
              <ul className="divide-y divide-stone-100">
                {lista
                  .filter((m) => mesDe(m.fecha) === mes)
                  .map((m) => {
                    const info = infoCategoria(m.tipo, m.categoria)
                    const visible = importeVisible(m)
                    return (
                      <li key={m.id}>
                        <button type="button" onClick={() => ir(`/dinero/movimientos/${m.id}`)} className="flex w-full items-center gap-3 py-3 text-left">
                          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-vencimientos text-xl">
                            {m.extra ? '✨' : info.dibujo}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{m.concepto || info.texto}</span>
                            <span className="flex items-center gap-1.5 text-xs text-stone-500">
                              <Avatar id={m.miembro_id} nombre={nombre(m.miembro_id)} pequeno />
                              {nombre(m.miembro_id)} · {fechaCorta(m.fecha)}
                              {m.extra && ' · extra'}
                            </span>
                          </span>
                          <span className={`shrink-0 font-semibold ${visible.clase}`}>{visible.texto}</span>
                        </button>
                      </li>
                    )
                  })}
              </ul>
            </section>
          ))}
        </>
      )}
    </main>
  )
}
