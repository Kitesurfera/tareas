import { useEffect, useState } from 'react'
import type { Encargo } from '../lib/accesos'
import { mensajeDeError } from '../lib/errores'
import { hoyComoTexto } from '../lib/fechas'
import { buscarFicha } from '../lib/encargos'
import { volver } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { diaMes } from '../lib/viajes'
import { CabeceraEncargo } from './PantallaEncargos'
import { avisoError } from './estilos'
import { ConFicha, FichaEncargo, VistaEncargo } from './VistaEncargo'

// #/accesos/<id>/ver: «👀 Ver lo que ve» quien os ayuda. Es su misma pantalla
// con sus mismos datos, pero aquí no se puede marcar ni mandar nada.
export function PantallaVistaPrevia({ id, detalle }: { id: string; detalle: string[] }) {
  const [estado, setEstado] = useState<{ encargo?: Encargo; error?: string } | null>(null)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    supabase.rpc('ver_como_quien_ayuda', { el_acceso: id }).then(({ data, error }) => {
      if (vigente) setEstado(error ? { error: mensajeDeError(error) } : { encargo: data as Encargo })
    })
    return () => {
      vigente = false
    }
  }, [id])

  const encargo = estado?.encargo
  const base = `/accesos/${id}/ver`
  const conFicha = encargo && buscarFicha(encargo, detalle)
  const nada = () => {}

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-3xl lg:px-10 lg:py-10">
      <div className="rounded-2xl bg-ajustes p-4 text-sm text-ajustes-tinta">
        <p>
          👀 <strong>Así lo ve{encargo ? ` ${encargo.nombre}` : ''}</strong>
          {encargo && encargo.desde > hoyComoTexto() && ` el primer día (${diaMes(encargo.desde)})`}. Aquí los botones de guardar no hacen nada.
        </p>
        <button type="button" onClick={() => volver('/accesos')} className="mt-1 font-semibold underline">
          {conFicha ? '← Volver' : '← Salir de la vista previa'}
        </button>
      </div>
      {!estado && <p className="text-center text-stone-400">Cargando…</p>}
      {estado?.error && <p role="alert" className={avisoError}>{estado.error}</p>}
      {encargo && (
        <ConFicha
          clave={conFicha ? detalle[1] : ''}
          ficha={conFicha && <FichaEncargo encargo={encargo} base={base} soloMirar recargar={nada} detalle={detalle} />}
        >
          <CabeceraEncargo encargo={encargo} />
          <VistaEncargo encargo={encargo} base={base} soloMirar recargar={nada} />
        </ConFicha>
      )}
    </main>
  )
}
