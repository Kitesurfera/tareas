import { useState, type FormEvent } from 'react'
import { mensajeDeError } from '../lib/errores'
import { cuandoToca, fechaCorta } from '../lib/fechas'
import { cambiarHijo, cosasHabituales, etapaDe, tallasViejas, type Hijo } from '../lib/hijos'
import { palabras } from '../lib/pais'
import { usePublicarResumen } from '../lib/resumenes'
import { supabase } from '../lib/supabase'
import { avisoError, botonPrincipal, botonSecundario, campo, estiloChip } from './estilos'
import { Desplegable } from './Piezas'

const CON_TALLA_DE_ROPA = ['Bodies', 'Pantalones', 'Camisetas', 'Remeras', 'Pijama', 'Ropa interior', 'Abrigo', 'Campera', 'Ropa de deporte']

// 👕 Qué talla usa y, de un toque, lo que le hace falta a la compra.
export function SeccionTallas({ hijo, hogarId }: { hijo: Hijo; hogarId: string }) {
  const p = palabras()
  const [editando, setEditando] = useState(false)
  const [ropa, setRopa] = useState(hijo.talla_ropa ?? '')
  const [zapato, setZapato] = useState(hijo.talla_zapato ?? '')
  const [cosa, setCosa] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const hay = Boolean(hijo.talla_ropa || hijo.talla_zapato)
  const viejas = tallasViejas(hijo)
  const resumen = hay ? [hijo.talla_ropa, hijo.talla_zapato].filter(Boolean).join(' · ') : 'Apuntar'
  usePublicarResumen('hijo-tallas', hay ? 1 : 0, false, viejas ? '¿Siguen bien?' : resumen)

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    setGuardando(true)
    const fallo = await cambiarHijo(hijo.id, { talla_ropa: ropa.trim() || null, talla_zapato: zapato.trim() || null })
    setGuardando(false)
    setError(fallo)
    if (!fallo) setEditando(false)
  }

  async function alaCompra(nombre: string) {
    const limpio = nombre.trim()
    if (!supabase || !limpio) return
    const talla = limpio === p.zapatillas ? hijo.talla_zapato : CON_TALLA_DE_ROPA.includes(limpio) ? hijo.talla_ropa : null
    setGuardando(true)
    const { error } = await supabase
      .from('lista_compra')
      .insert({ hogar_id: hogarId, hijo_id: hijo.id, nombre: limpio, cantidad: talla ? `${p.talla.toLowerCase()} ${talla}`.slice(0, 30) : null })
    setGuardando(false)
    setError(error ? mensajeDeError(error) : null)
    if (error) return
    setCosa('')
    setMensaje(`«${limpio}» está en la lista de la compra.`)
  }

  return (
    <Desplegable id="hijo-tallas" dibujo="👕" titulo={`${p.tallas} y cosas`} resumen={hay ? `Ropa y calzado: ${resumen}` : 'Para comprar sin dudar'} resumenBaldosa={null} color="tareas">
      <div className="mt-2 flex flex-col gap-4">
        {editando ? (
          <form onSubmit={guardar} className="flex flex-col gap-3">
            <div className="flex gap-3">
              <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium text-stone-700">
                Ropa
                <input className={campo} value={ropa} onChange={(e) => setRopa(e.target.value)} maxLength={20} placeholder={etapaDe(hijo.fecha_nacimiento) === 'bebe' ? '6-9 meses' : '8'} />
              </label>
              <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium text-stone-700">
                {p.zapato}
                <input className={campo} value={zapato} onChange={(e) => setZapato(e.target.value)} maxLength={20} placeholder="28" />
              </label>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditando(false)} className={`${botonSecundario} flex-1`}>
                Cancelar
              </button>
              <button type="submit" disabled={guardando} className={`${botonPrincipal} flex-1`}>
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-2 text-center">
              {[
                ['Ropa', hijo.talla_ropa],
                [p.zapato, hijo.talla_zapato],
              ].map(([que, talla]) => (
                <div key={que} className="rounded-2xl bg-tareas/60 p-3">
                  <dt className="text-sm text-stone-600">{que}</dt>
                  <dd className="text-xl font-bold break-words text-tareas-tinta">{talla ?? '—'}</dd>
                </div>
              ))}
            </dl>
            {hijo.tallas_el && (
              <p className={`text-sm ${viejas ? 'text-amber-800' : 'text-stone-500'}`}>
                {viejas ? `Apuntadas ${cuandoToca(hijo.tallas_el).toLowerCase()}. ¿Le siguen bien?` : `Apuntadas el ${fechaCorta(hijo.tallas_el)}`}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setRopa(hijo.talla_ropa ?? '')
                setZapato(hijo.talla_zapato ?? '')
                setEditando(true)
              }}
              className={botonSecundario}
            >
              {hay ? `Cambiar ${p.tallas.toLowerCase()}` : `Apuntar ${p.tallas.toLowerCase()}`}
            </button>
          </>
        )}

        <div>
          <h3 className="text-sm font-semibold text-stone-700">🛒 Le hace falta…</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {cosasHabituales(etapaDe(hijo.fecha_nacimiento)).map((c) => (
              <button key={c} type="button" disabled={guardando} onClick={() => alaCompra(c)} className={estiloChip(false, true)}>
                + {c}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void alaCompra(cosa)
            }}
            className="mt-2 flex gap-2"
          >
            <input className={`${campo} min-w-0`} value={cosa} onChange={(e) => setCosa(e.target.value)} maxLength={80} placeholder="Otra cosa" aria-label="Otra cosa que le hace falta" />
            <button type="submit" disabled={guardando || !cosa.trim()} aria-label="Añadir a la compra" className="shrink-0 rounded-xl bg-marca px-4 font-semibold text-white disabled:opacity-50">
              +
            </button>
          </form>
        </div>
        {mensaje && !error && <p role="status" className="rounded-xl bg-marca-suave p-3 text-sm">{mensaje}</p>}
        {error && <p role="alert" className={avisoError}>{error}</p>}
      </div>
    </Desplegable>
  )
}
