import { useState, type ReactNode } from 'react'
import { dinero, leerImporte, MAX_IMPORTE, type Correccion, type CuentaMes, type DatosDinero, type Movimiento } from '../lib/dinero'
import { fechaCorta } from '../lib/fechas'
import { ir } from '../lib/ruta'
import { apuntarMovimiento, quitarMovimiento } from '../lib/useDinero'
import { avisoError, botonSecundario } from './estilos'
import { CampoDinero } from './IngresosDelMes'
import { Avatar } from './Piezas'

const VISIBLES = 5

type PropsHucha = {
  hogarId: string
  cuenta: CuentaMes
  que: Correccion['que']
  persona: { id: string; nombre: string } | null
  nombre: string
  hay: number
  detalle?: ReactNode
  movimientos: Movimiento[]
  // Los botones: [texto, signo].
  acciones: [string, 1 | -1][]
  nota?: string
  puedeEnEfectivo?: boolean
}

// Una hucha (o el efectivo de alguien): lo que hay y, al tocarla, un campo
// para apuntar lo que entra o sale y lo último apuntado.
function Hucha({ hogarId, cuenta, que, persona, nombre, hay, detalle, movimientos, acciones, nota, puedeEnEfectivo }: PropsHucha) {
  const [abierta, setAbierta] = useState(false)
  const [texto, setTexto] = useState('')
  const [enEfectivo, setEnEfectivo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function hacer(accion: () => Promise<string | null>): Promise<boolean> {
    setGuardando(true)
    setError(null)
    const fallo = await accion()
    setGuardando(false)
    setError(fallo)
    return !fallo
  }

  async function apuntar(signo: 1 | -1) {
    const n = leerImporte(texto)
    if (n === null || n <= 0 || n > MAX_IMPORTE) return setError('Pon una cantidad (por ejemplo, 30).')
    const bien = await hacer(() =>
      apuntarMovimiento(hogarId, cuenta, { que, miembro_id: persona?.id ?? null, importe: signo * n, en_efectivo: enEfectivo }),
    )
    if (bien) setTexto('')
  }

  return (
    <li className="py-1">
      <button type="button" aria-expanded={abierta} onClick={() => setAbierta(!abierta)} className="flex w-full items-center gap-2 rounded-xl py-1.5 text-left">
        {persona ? (
          <Avatar id={persona.id} nombre={persona.nombre} pequeno />
        ) : (
          <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center">🏡</span>
        )}
        <span className="min-w-0 flex-1">
          {nombre}
          {detalle && <span className="block text-xs text-stone-500">{detalle}</span>}
        </span>
        <strong className="shrink-0 text-lg">{dinero(hay)}</strong>
        <span aria-hidden="true" className={`text-stone-400 transition ${abierta ? 'rotate-180' : ''}`}>⌄</span>
      </button>
      {abierta && (
        <form
          className="mt-1 mb-2 flex flex-col gap-3 rounded-xl bg-white p-3"
          onSubmit={(e) => {
            e.preventDefault()
            // Con la tecla «Ir» solo si no hay duda de qué botón es.
            if (acciones.length === 1) void apuntar(acciones[0][1])
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <CampoDinero etiqueta={`Cantidad (${nombre})`} texto={texto} onCambio={setTexto} ancho="min-w-24 flex-1" />
            {acciones.map(([textoBoton, signo]) => (
              <button key={textoBoton} type="button" disabled={guardando} onClick={() => apuntar(signo)} className={`${botonSecundario} flex-1 !px-3 !py-2 whitespace-nowrap`}>
                {textoBoton}
              </button>
            ))}
          </div>
          {puedeEnEfectivo && (
            <label className="flex items-center gap-2 text-sm text-stone-600">
              <input type="checkbox" className="h-5 w-5 accent-marca" checked={enEfectivo} onChange={(e) => setEnEfectivo(e.target.checked)} />
              Pagado con su efectivo
            </label>
          )}
          {nota && <p className="text-xs text-stone-500">{nota}</p>}
          {error && <p role="alert" className={avisoError}>{error}</p>}
          {movimientos.length > 0 && (
            <ul className="flex flex-col gap-1 border-t border-stone-100 pt-2 text-sm text-stone-600">
              {movimientos.slice(0, VISIBLES).map((m) => (
                <li key={m.id} className="flex items-center gap-2">
                  <span className="flex-1">{fechaCorta(fechaDe(m))}</span>
                  <span>
                    {m.importe > 0 && '+'}
                    {dinero(m.importe)}
                    {m.en_efectivo && que === 'caprichos' && ' 💵'}
                    {m.que === 'caprichos' && que === 'efectivo' && ' 🎈'}
                  </span>
                  <button
                    type="button"
                    disabled={guardando}
                    onClick={() => hacer(() => quitarMovimiento(m.id))}
                    aria-label={`Quitar ${dinero(m.importe)} del ${fechaCorta(fechaDe(m))}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>
      )}
    </li>
  )
}

// El día (en la hora del móvil) en que se apuntó.
function fechaDe(m: Movimiento): string {
  const d = new Date(m.fecha)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const deQuien = (datos: DatosDinero, que: Correccion['que'], id: string | null) => datos.movimientos.filter((m) => m.que === que && m.miembro_id === id)

// 🎈 Las tres huchas de caprichos: la de cada una y la conjunta. Lo que no se
// gasta se queda para el mes siguiente.
export function HuchasDeCaprichos({ hogarId, datos, cuenta }: { hogarId: string; datos: DatosDinero; cuenta: CuentaMes }) {
  const sinElegir = datos.perfiles.every((p) => p.porcentaje_caprichos === 0)
  const ponen = cuenta.personas.filter((p) => p.caprichos > 0)
  return (
    <>
      <ul className="mt-2 flex flex-col divide-y divide-stone-200/70">
        {cuenta.personas.map((p) => (
          <Hucha
            key={p.id}
            hogarId={hogarId}
            cuenta={cuenta}
            que="caprichos"
            persona={p}
            nombre={p.nombre}
            hay={cuenta.huchas[p.id]}
            detalle={p.suCapricho > 0 && `+${dinero(p.suCapricho)} este mes`}
            movimientos={deQuien(datos, 'caprichos', p.id)}
            acciones={[['He gastado', -1]]}
            puedeEnEfectivo
          />
        ))}
        <Hucha
          hogarId={hogarId}
          cuenta={cuenta}
          que="caprichos_comunes"
          persona={null}
          nombre="Conjuntos"
          hay={cuenta.huchaComun}
          detalle={cuenta.caprichos > 0 && `+${dinero(cuenta.caprichos)} este mes: ${ponen.map((p) => `${p.nombre} ${dinero(p.caprichos)}`).join(' · ')}`}
          movimientos={deQuien(datos, 'caprichos_comunes', null)}
          acciones={[['Hemos gastado', -1]]}
        />
      </ul>
      {sinElegir && (
        <button type="button" onClick={() => ir('/dinero/ajustes')} className="mt-2 text-left text-sm font-semibold text-marca">
          Elegid qué % de lo que ganáis va a la hucha de cada una →
        </button>
      )}
    </>
  )
}

// 💵 El efectivo de cada una: una parte de sus ahorros.
export function EfectivoDeCadaUna({ hogarId, datos, cuenta }: { hogarId: string; datos: DatosDinero; cuenta: CuentaMes }) {
  return (
    <ul className="mt-2 flex flex-col divide-y divide-stone-200/70">
      {cuenta.personas.map((p) => (
        <Hucha
          key={p.id}
          hogarId={hogarId}
          cuenta={cuenta}
          que="efectivo"
          persona={p}
          nombre={p.nombre}
          hay={cuenta.efectivo[p.id]}
          detalle={`y ${dinero(Math.max(0, Math.round((cuenta.ahorros[p.id] - cuenta.efectivo[p.id]) * 100) / 100))} en el banco`}
          movimientos={datos.movimientos.filter((m) => m.miembro_id === p.id && (m.que === 'efectivo' || m.en_efectivo))}
          acciones={[
            ['+ Entra', 1],
            ['− Sale', -1],
          ]}
          nota="Entra del banco y sale hacia él: sus ahorros en total no cambian. Lo que cobre en efectivo, ponedlo también el día 1 con lo que ganó."
        />
      ))}
    </ul>
  )
}
