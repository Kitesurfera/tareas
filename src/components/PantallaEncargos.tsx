import { useEffect, useRef } from 'react'
import type { Encargo } from '../lib/accesos'
import { buscarFicha } from '../lib/encargos'
import { volver } from '../lib/ruta'
import { diaMes } from '../lib/viajes'
import { avisoError } from './estilos'
import { TarjetaAvisos } from './TarjetaAvisos'
import { ConFicha, FichaEncargo, VistaEncargo } from './VistaEncargo'

type Props = {
  encargos: Encargo[] | null
  // Error al aceptar un enlace (por ejemplo, si ya lo usa otra persona).
  errorEnlace: string | null
  recargar: () => void
  // true = esta persona no tiene hogar propio: solo ve sus encargos.
  soloEncargos: boolean
  // La ficha abierta: ['planta', id] o ['mascota', id].
  detalle: string[]
  onCrearHogar?: () => void
  onCerrarSesion?: () => void
}

// #/encargos (y #/encargos/planta/<id>, #/encargos/mascota/<id>): lo que te
// han encargado con un acceso temporal.
export function PantallaEncargos({ encargos, errorEnlace, recargar, soloEncargos, detalle, onCrearHogar, onCerrarSesion }: Props) {
  // Al volver a la app (quizá otro día), lo de hoy se pide otra vez.
  const alVolver = useRef(recargar)
  useEffect(() => {
    alVolver.current = recargar
  })
  useEffect(() => {
    const mirar = () => {
      if (document.visibilityState === 'visible') alVolver.current()
    }
    document.addEventListener('visibilitychange', mirar)
    return () => document.removeEventListener('visibilitychange', mirar)
  }, [])

  const deLaFicha = encargos?.find((e) => buscarFicha(e, detalle))

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-3xl lg:px-10 lg:py-10">
      <ConFicha
        clave={deLaFicha ? detalle[1] : ''}
        ficha={deLaFicha && <FichaEncargo encargo={deLaFicha} base="/encargos" recargar={recargar} detalle={detalle} />}
      >
          {!soloEncargos && (
            <button type="button" onClick={() => volver('/')} className="self-start text-sm font-medium text-marca">
              ← Inicio
            </button>
          )}
          {errorEnlace && <p role="alert" className={avisoError}>{errorEnlace}</p>}
          {encargos === null && <p className="text-center text-stone-400">Cargando…</p>}
          {encargos?.length === 0 && (
            <>
              <h1 className="text-2xl font-extrabold text-marca">🔑 Tus encargos</h1>
              <p className="tarjeta text-center text-stone-500">
                Ahora mismo no tienes ningún encargo. Si alguien te ha mandado un enlace, ábrelo desde este móvil.
              </p>
            </>
          )}
          {encargos?.map((encargo) => (
            <div key={encargo.id} className="flex flex-col gap-5">
              <CabeceraEncargo encargo={encargo} />
              {encargo.activo && <VistaEncargo encargo={encargo} base="/encargos" recargar={recargar} />}
            </div>
          ))}

          <TarjetaAvisos />

          {soloEncargos && (
            <div className="flex flex-col items-center gap-3 text-sm">
              {onCrearHogar && (
                <button type="button" onClick={onCrearHogar} className="font-medium text-marca">
                  ¿Quieres usar Tareas para tu propia casa? Crear mi hogar
                </button>
              )}
              {onCerrarSesion && (
                <button type="button" onClick={onCerrarSesion} className="text-stone-500">
                  Cerrar sesión
                </button>
              )}
            </div>
          )}
      </ConFicha>
    </main>
  )
}

export function CabeceraEncargo({ encargo }: { encargo: Encargo }) {
  return (
    <div>
      <h1 className="text-2xl font-extrabold text-marca">🔑 {encargo.hogar}</h1>
      <p className="text-stone-600">
        {encargo.activo
          ? `Tus encargos hasta el ${diaMes(encargo.hasta)}. ¡Gracias por ayudar! 💚`
          : `Empieza el ${diaMes(encargo.desde)} y dura hasta el ${diaMes(encargo.hasta)}. Ese día verás aquí lo que hay que hacer.`}
      </p>
    </div>
  )
}
