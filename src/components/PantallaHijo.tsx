import { useEffect, useState } from 'react'
import { fechaLarga } from '../lib/fechas'
import { useEnlacesDeFotos } from '../lib/fotos'
import { edadDeHijo, useHijos } from '../lib/hijos'
import { palabras } from '../lib/pais'
import { ir, volver } from '../lib/ruta'
import type { Seccion } from '../lib/secciones'
import { useNombres } from '../lib/useNombres'
import { avisoError, botonSecundario } from './estilos'
import { FotoHijo } from './FotoHijo'
import { SeccionColeHijo } from './SeccionColeHijo'
import { SeccionCrecimiento } from './SeccionCrecimiento'
import { SeccionPapelesHijo } from './SeccionPapelesHijo'
import { SeccionSaludHijo } from './SeccionSaludHijo'
import { SeccionTallas } from './SeccionTallas'
import { Baldosas, Secciones } from './Secciones'

// #/hijos/<id>: lo importante arriba (edad, alergias, pediatra) y sus
// herramientas, como baldosas en el móvil.
export function PantallaHijo({ id, hogarId, miUserId }: { id: string; hogarId: string; miUserId: string }) {
  const { hijos, error } = useHijos()
  const nombres = useNombres(miUserId)
  const hijo = hijos?.find((h) => h.id === id)
  const fotos = useEnlacesDeFotos([hijo?.foto_ruta])
  const [secciones] = useState<Seccion[]>(() => [
    { id: 'hijo-salud', dibujo: '🩺', texto: 'Salud' },
    { id: 'hijo-cole', dibujo: '🎒', texto: 'Cole' },
    { id: 'hijo-tallas', dibujo: '👕', texto: palabras().tallas },
    { id: 'hijo-crece', dibujo: '📏', texto: 'Crece' },
    { id: 'hijo-papeles', dibujo: '📂', texto: 'Papeles' },
  ])
  useEffect(() => {
    if (hijo) document.title = `${hijo.nombre} · Tareas`
    return () => {
      document.title = 'Tareas'
    }
  }, [hijo])

  return (
    <Secciones pestana="hijo" secciones={secciones}>
      <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-4 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-6xl lg:gap-5 lg:px-10 lg:py-10">
        <button type="button" onClick={() => volver('/casa')} className="self-start text-sm font-medium text-marca">
          ← Casa
        </button>
        {error && <p role="alert" className={avisoError}>{error}</p>}
        {hijos === null && !error && <p className="text-center text-stone-400">Cargando…</p>}
        {hijos && !hijo && <p className="text-center text-stone-500">No encontramos esta ficha en tu hogar.</p>}

        {hijo && (
          <>
            <header className="tarjeta flex flex-col gap-3">
              <div className="flex items-center gap-4">
                <FotoHijo hijo={hijo} enlace={hijo.foto_ruta ? fotos[hijo.foto_ruta] : undefined} tamano="grande" />
                <div className="min-w-0 flex-1">
                  <h1 className="text-2xl leading-tight font-extrabold break-words text-coral-tinta lg:text-3xl">{hijo.nombre}</h1>
                  <p className="text-stone-700">{edadDeHijo(hijo.fecha_nacimiento)}</p>
                  <p className="text-sm text-stone-500">🎂 {fechaLarga(hijo.fecha_nacimiento)}</p>
                </div>
              </div>
              {hijo.alergias && (
                <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  <b>⚠️ Alergias:</b> {hijo.alergias}
                </p>
              )}
              {(hijo.pediatra || hijo.pediatra_telefono) && (
                <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-stone-700">
                  <span>👩‍⚕️ {hijo.pediatra ?? 'Pediatra'}</span>
                  {hijo.pediatra_telefono && (
                    <a href={`tel:${hijo.pediatra_telefono.replace(/[^\d+]/g, '')}`} className="rounded-full bg-marca-suave px-3 py-1.5 font-semibold text-marca">
                      📞 {hijo.pediatra_telefono}
                    </a>
                  )}
                </p>
              )}
              {hijo.notas && <p className="text-sm whitespace-pre-line text-stone-600">📝 {hijo.notas}</p>}
            </header>

            <Baldosas color="coral" etiqueta={`Herramientas de ${hijo.nombre}`} />

            <div className="contents lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
              <div className="contents lg:flex lg:flex-col lg:gap-6">
                <SeccionSaludHijo hijo={hijo} hogarId={hogarId} miUserId={miUserId} />
              </div>
              <div className="contents lg:flex lg:flex-col lg:gap-6">
                <SeccionColeHijo hijo={hijo} nombres={nombres} />
                <SeccionTallas hijo={hijo} hogarId={hogarId} />
                <SeccionCrecimiento hijo={hijo} hogarId={hogarId} />
                <SeccionPapelesHijo hijo={hijo} />
              </div>
            </div>

            <button type="button" onClick={() => ir(`/hijos/${hijo.id}/editar`)} className={`${botonSecundario} lg:mx-auto lg:max-w-sm`}>
              Editar ficha
            </button>
          </>
        )}
      </main>
    </Secciones>
  )
}
