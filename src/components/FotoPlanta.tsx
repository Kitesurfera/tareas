import { useState } from 'react'
import { dibujoDePlanta } from '../lib/libroBotanico'
import type { Planta } from '../lib/tipos'
import { usePaginaDePlanta } from '../lib/wikipedia'

type Props = {
  planta: Pick<Planta, 'nombre' | 'tipo' | 'ficha'>
  // El enlace temporal de su foto (si tiene).
  enlace?: string
  tamano?: 'pequena' | 'grande'
}

// La foto de una planta: la vuestra; si no hay, la de su especie (de la
// Wikipedia); y si tampoco, un dibujo según el nombre.
export function FotoPlanta({ planta, enlace, tamano = 'pequena' }: Props) {
  const wiki = usePaginaDePlanta(planta)
  const [rota, setRota] = useState<string | null>(null)
  const grande = tamano === 'grande'
  const medidas = grande ? 'aspect-[4/3] w-full rounded-2xl' : 'h-14 w-14 max-[359px]:h-10 max-[359px]:w-10 rounded-2xl'
  const deWikipedia = grande ? wiki?.imagenGrande : wiki?.imagen
  const src = enlace && enlace !== rota ? enlace : deWikipedia && deWikipedia !== rota ? deWikipedia : null

  if (src) {
    return (
      <img
        src={src}
        alt={enlace === src ? `Foto de ${planta.nombre}` : `${planta.tipo || planta.nombre} (foto de la Wikipedia)`}
        onError={() => setRota(src)}
        // A Wikimedia no se le dice desde qué página se pide la foto.
        referrerPolicy="no-referrer"
        loading="lazy"
        className={`${medidas} shrink-0 bg-plantas object-cover ring-1 ring-stone-900/5`}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={`${medidas} flex shrink-0 items-center justify-center bg-plantas ${grande ? 'text-8xl' : 'text-3xl'}`}
    >
      {dibujoDePlanta(planta.tipo, planta.nombre)}
    </span>
  )
}
