import { useEffect, useState } from 'react'
import { estadoCaducidad, infoTipoDocumento, type Documento } from '../lib/documentos'
import { mensajeDeError } from '../lib/errores'
import { palabras } from '../lib/pais'
import type { Hijo } from '../lib/hijos'
import { usePublicarResumen } from '../lib/resumenes'
import { ir } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { avisoError, botonSecundario } from './estilos'
import { Desplegable, Etiqueta } from './Piezas'

// 📂 Sus documentos: los mismos de «Documentos», los que son suyos.
export function SeccionPapelesHijo({ hijo }: { hijo: Hijo }) {
  const [documentos, setDocumentos] = useState<Documento[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!supabase) return
    let vigente = true
    supabase
      .from('documentos')
      .select('*')
      .eq('hijo_id', hijo.id)
      .order('titulo')
      .then(({ data, error }) => {
        if (!vigente) return
        setError(error ? mensajeDeError(error) : null)
        if (data) setDocumentos(data as Documento[])
      })
    return () => {
      vigente = false
    }
  }, [hijo.id])
  const n = documentos?.length ?? 0
  const texto = documentos ? (n === 0 ? 'Añadir' : n === 1 ? '1 documento' : `${n} documentos`) : undefined
  usePublicarResumen('hijo-papeles', documentos ? n : undefined, false, texto)

  return (
    <Desplegable id="hijo-papeles" dibujo="📂" titulo="Papeles" resumen={n === 0 ? 'DNI, vacunas, informes…' : texto} resumenBaldosa={null} color="ajustes">
      <div className="mt-2 flex flex-col gap-3">
        {error && <p role="alert" className={avisoError}>{error}</p>}
        {documentos && n === 0 && <p className="text-sm text-stone-600">Su DNI, la {palabras().cartilla}, informes… con foto o PDF, siempre a mano. Si caducan, la app avisa antes.</p>}
        {n > 0 && (
          <ul className="divide-y divide-stone-100">
            {documentos!.map((d) => {
              const estado = estadoCaducidad(d.caduca_el)
              return (
                <li key={d.id}>
                  <button type="button" onClick={() => ir(`/documentos/${d.id}`)} className="flex w-full items-center gap-3 py-2.5 text-left">
                    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ajustes text-xl">{infoTipoDocumento(d.tipo).dibujo}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{d.titulo}</span>
                      {estado && <Etiqueta className={estado.clase}>{estado.texto}</Etiqueta>}
                    </span>
                    <span aria-hidden="true" className="text-stone-300">›</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <button type="button" onClick={() => ir(`/documentos/nuevo/hijo/${hijo.id}`)} className={botonSecundario}>
          + Añadir documento
        </button>
      </div>
    </Desplegable>
  )
}
