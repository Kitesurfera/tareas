import { useState } from 'react'
import { juntarSitios, separarSitios, type ParaVer } from './paraVer'

export type LoEscrito = Pick<ParaVer, 'titulo' | 'anio' | 'plataformas' | 'notas'>

export type EstadoCampos = { titulo: string; anio: string; sitios: string[]; otro: string; notas: string }

// Lo que se escribe a mano de una película o serie (al añadirla o al cambiarla).
export function useCamposParaVer(inicial: Partial<LoEscrito>) {
  const [estado, setEstado] = useState<EstadoCampos>(() => ({
    titulo: inicial.titulo ?? '',
    anio: inicial.anio ? String(inicial.anio) : '',
    sitios: inicial.plataformas ?? [],
    otro: '',
    notas: inicial.notas ?? '',
  }))
  const numero = Number(estado.anio)
  const valor: LoEscrito = {
    titulo: estado.titulo.trim(),
    anio: estado.anio && numero >= 1880 && numero <= 2100 ? numero : null,
    plataformas: juntarSitios([...estado.sitios, ...separarSitios(estado.otro)]),
    notas: estado.notas.trim() || null,
  }
  return { estado, setEstado, valor }
}
