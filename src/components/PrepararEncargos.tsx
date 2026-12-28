import { useEffect, useRef, useState } from 'react'
import type { NotaEncargo } from '../lib/accesos'
import { APARTADOS_GUIA } from '../lib/encargos'
import { mensajeDeError } from '../lib/errores'
import { ir } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { UBICACIONES, type Planta } from '../lib/tipos'
import { avisoError, botonPrincipal, campo } from './estilos'
import { FotoPlanta } from './FotoPlanta'

// El lado de la casa: lo que conviene dejar listo para quien os ayuda.

// La foto que mandó con su nota (al tocarla, en grande).
export function FotoDeNota({ nota, enlaces }: { nota: NotaEncargo; enlaces: Record<string, string> }) {
  const [grande, setGrande] = useState(false)
  const enlace = nota.foto_ruta ? enlaces[nota.foto_ruta] : undefined
  if (!enlace) return null
  return (
    <button type="button" onClick={() => setGrande(!grande)} aria-label={grande ? 'Ver la foto en pequeño' : 'Ver la foto en grande'} className="mt-2 block">
      <img
        src={enlace}
        alt={`Foto de ${nota.autora}`}
        className={grande ? 'w-full rounded-2xl' : 'h-24 w-24 rounded-xl object-cover ring-1 ring-stone-900/5'}
      />
    </button>
  )
}

type PlantaIncompleta = Pick<Planta, 'id' | 'nombre' | 'tipo' | 'ubicacion' | 'foto_ruta' | 'ficha'>

// 🪴 Las plantas a las que les falta el sitio o la foto. El sitio se pone
// aquí mismo; la foto, en su formulario.
export function PlantasPorCompletar() {
  const [plantas, setPlantas] = useState<PlantaIncompleta[] | null>(null)
  const [sitios, setSitios] = useState<Record<string, string>>({})
  const [guardando, setGuardando] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    supabase
      .from('plantas')
      .select('*')
      .order('nombre')
      .then(({ data }) => {
        if (vigente) setPlantas(((data ?? []) as PlantaIncompleta[]).filter((p) => !p.ubicacion?.trim() || !p.foto_ruta))
      })
    return () => {
      vigente = false
    }
  }, [])

  if (!plantas || plantas.length === 0) return null

  async function guardar(planta: PlantaIncompleta) {
    const sitio = sitios[planta.id]?.trim()
    if (!supabase || !sitio) return
    setGuardando(planta.id)
    setError(null)
    const { error } = await supabase.from('plantas').update({ ubicacion: sitio }).eq('id', planta.id)
    setGuardando(null)
    if (error) return setError(mensajeDeError(error))
    setPlantas((antes) =>
      (antes ?? []).map((p) => (p.id === planta.id ? { ...p, ubicacion: sitio } : p)).filter((p) => !p.ubicacion || !p.foto_ruta),
    )
  }

  return (
    <section className="tarjeta" aria-label="Plantas por completar">
      <h2 className="font-semibold">🪴 Que las encuentre a la primera</h2>
      <p className="mt-1 text-sm text-stone-600">
        {plantas.length === 1 ? 'A esta planta le falta' : `A estas ${plantas.length} plantas les falta`} el sitio o la foto. Con «Salón, junto a la
        ventana» sabrá exactamente cuál es.
      </p>
      <datalist id="sitios-de-plantas">
        {UBICACIONES.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>
      <ul className="mt-2 divide-y divide-stone-100">
        {plantas.map((planta) => (
          <li key={planta.id} className="flex flex-col gap-2 py-3">
            <div className="flex items-center gap-3">
              <FotoPlanta planta={planta} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{planta.nombre}</span>
                <span className="block text-sm text-stone-500">
                  {[planta.ubicacion && `📍 ${planta.ubicacion}`, !planta.foto_ruta && 'Sin foto vuestra'].filter(Boolean).join(' · ')}
                </span>
              </span>
              {!planta.foto_ruta && (
                <button
                  type="button"
                  onClick={() => ir(`/casa/plantas/${planta.id}/editar`)}
                  aria-label={`Poner foto a ${planta.nombre}`}
                  className="min-h-11 shrink-0 rounded-full bg-marca-suave/70 px-3 text-sm font-semibold text-marca ring-1 ring-marca/15"
                >
                  📷 Foto
                </button>
              )}
            </div>
            {!planta.ubicacion?.trim() && (
              <div className="flex gap-2">
                <input
                  className={campo}
                  list="sitios-de-plantas"
                  maxLength={40}
                  aria-label={`Dónde está ${planta.nombre}`}
                  placeholder="¿Dónde está?"
                  value={sitios[planta.id] ?? ''}
                  onChange={(e) => setSitios({ ...sitios, [planta.id]: e.target.value })}
                />
                <button
                  type="button"
                  disabled={guardando !== null || !sitios[planta.id]?.trim()}
                  onClick={() => void guardar(planta)}
                  className="shrink-0 rounded-full bg-marca px-4 text-sm font-semibold text-white disabled:opacity-40"
                >
                  {guardando === planta.id ? '…' : 'Guardar'}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className={avisoError}>{error}</p>}
    </section>
  )
}

// 📖 Un texto de la casa para quien os ayuda.
export function GuiaDeLaCasa() {
  // null = cargando.
  const [guardada, setGuardada] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null)
  const caja = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    supabase
      .from('guias_casa')
      .select('*')
      .maybeSingle()
      .then(({ data, error }) => {
        if (!vigente) return
        if (error) return setEstado({ ok: false, texto: 'No se ha podido cargar la guía de la casa.' })
        const t = (data as { texto: string } | null)?.texto ?? ''
        setGuardada(t)
        setTexto(t)
      })
    return () => {
      vigente = false
    }
  }, [])

  async function guardar() {
    if (!supabase) return
    setGuardando(true)
    setEstado(null)
    const { data: hogar } = await supabase.rpc('mi_hogar_id')
    const { error } = await supabase.from('guias_casa').upsert({ hogar_id: hogar as string, texto: texto.trim() })
    setGuardando(false)
    if (error) return setEstado({ ok: false, texto: mensajeDeError(error) })
    setGuardada(texto.trim())
    setTexto(texto.trim())
    setEstado({ ok: true, texto: 'Guardada ✓' })
  }

  function anadir(apartado: string) {
    setEstado(null)
    setTexto((antes) => `${antes.trimEnd()}${antes.trim() ? '\n\n' : ''}${apartado}: `)
    caja.current?.focus()
  }

  return (
    <section className="tarjeta flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">📖 Guía de la casa</h2>
        <p className="mt-1 text-sm text-stone-600">
          Lo que tendríais que explicarle por teléfono. La ve quien tenga un acceso, solo durante sus fechas. Los teléfonos se pueden tocar para llamar.
        </p>
      </div>
      {guardada !== null && (
        <>
          <div className="flex flex-wrap gap-2">
            {APARTADOS_GUIA.filter((a) => !texto.includes(a)).map((a) => (
              <button key={a} type="button" onClick={() => anadir(a)} className="rounded-full bg-white px-3 py-1.5 text-sm font-medium text-stone-700 ring-1 ring-stone-300">
                + {a}
              </button>
            ))}
          </div>
          <textarea
            ref={caja}
            aria-label="Guía de la casa"
            className={`${campo} min-h-32`}
            rows={Math.min(16, texto.split('\n').length + 2)}
            maxLength={4000}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value)
              setEstado(null)
            }}
            placeholder="💧 Regadera: debajo del fregadero"
          />
          <p className="text-sm text-stone-500">🔒 Mejor no apuntéis aquí contraseñas ni el código de la alarma.</p>
        </>
      )}
      {estado && (
        <p role={estado.ok ? 'status' : 'alert'} className={estado.ok ? 'text-sm font-medium text-marca' : avisoError}>
          {estado.texto}
        </p>
      )}
      {guardada !== null && texto.trim() !== guardada && (
        <button type="button" disabled={guardando} onClick={() => void guardar()} className={botonPrincipal}>
          {guardando ? 'Guardando…' : 'Guardar guía'}
        </button>
      )}
    </section>
  )
}
