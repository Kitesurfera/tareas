import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Mascota } from './tipos'

// Nombre, id y especie de las mascotas del hogar (para listas y selectores,
// y para avisar de las plantas tóxicas).
export function useMascotasDelHogar() {
  const [mascotas, setMascotas] = useState<Pick<Mascota, 'id' | 'nombre' | 'especie'>[] | null>(null)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    supabase
      .from('mascotas')
      .select('id, nombre, especie')
      .order('creado_en')
      .then(({ data }) => {
        if (vigente) setMascotas((data ?? []) as Pick<Mascota, 'id' | 'nombre' | 'especie'>[])
      })
    return () => {
      vigente = false
    }
  }, [])

  return mascotas
}
