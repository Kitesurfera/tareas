import { useState } from 'react'
import { DIBUJO_ETAPA, etapaDe } from '../lib/hijos'

// Foto redonda. Sin foto (o si no carga), un dibujo según su edad.
export function FotoHijo({ hijo, enlace, tamano = 'pequena' }: { hijo: { nombre: string; fecha_nacimiento: string }; enlace?: string; tamano?: 'pequena' | 'grande' }) {
  const medidas = tamano === 'grande' ? 'h-24 w-24 text-5xl' : 'h-12 w-12 text-2xl'
  const [enlaceRoto, setEnlaceRoto] = useState<string | null>(null)
  if (enlace && enlace !== enlaceRoto) {
    return <img src={enlace} alt={`Foto de ${hijo.nombre}`} onError={() => setEnlaceRoto(enlace)} className={`${medidas} shrink-0 rounded-full object-cover`} />
  }
  return (
    <span aria-hidden="true" className={`${medidas} flex shrink-0 items-center justify-center rounded-full bg-coral-suave`}>
      {hijo.fecha_nacimiento ? DIBUJO_ETAPA[etapaDe(hijo.fecha_nacimiento)] : '🧒'}
    </span>
  )
}
