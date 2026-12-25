import type { ReactNode } from 'react'

export type ColorCabecera = 'inicio' | 'tareas' | 'casa' | 'planes' | 'vencimientos' | 'ajustes'

// Las clases van escritas enteras para que Tailwind las encuentre.
const COLORES: Record<ColorCabecera, { fondo: string; tinta: string }> = {
  inicio: { fondo: 'bg-inicio', tinta: 'text-inicio-tinta' },
  tareas: { fondo: 'bg-tareas', tinta: 'text-tareas-tinta' },
  casa: { fondo: 'bg-casa', tinta: 'text-casa-tinta' },
  planes: { fondo: 'bg-planes', tinta: 'text-planes-tinta' },
  vencimientos: { fondo: 'bg-vencimientos', tinta: 'text-vencimientos-tinta' },
  ajustes: { fondo: 'bg-ajustes', tinta: 'text-ajustes-tinta' },
}

type Props = {
  color: ColorCabecera
  titulo: ReactNode
  // Solo se ve desde la tablet.
  subtitulo?: ReactNode
  // Una línea pequeña encima del título (por ejemplo, el nombre del hogar).
  etiqueta?: ReactNode
  // El dibujo de la pestaña.
  dibujo: string
  // Un botón arriba a la derecha (por ejemplo, ⚙️ en el inicio).
  boton?: ReactNode
  // Si el botón también se ve en la tablet y el ordenador: allí el dibujo
  // no se pone (quedaría debajo del botón).
  botonEnOrdenador?: boolean
}

// Cabecera de color de cada pestaña. En el móvil es una franja baja, pegada
// arriba y a los lados (por eso los márgenes negativos), con el dibujo al lado
// del título, para que lo importante quede a la vista. En la tablet es una
// tarjeta y en el ordenador, además, el dibujo flota a la derecha.
export function CabeceraPestana({ color, titulo, subtitulo, etiqueta, dibujo, boton, botonEnOrdenador = false }: Props) {
  const { fondo, tinta } = COLORES[color]
  return (
    <header className={`relative -mx-5 -mt-8 overflow-hidden rounded-b-[1.75rem] px-5 pt-6 pb-4 md:mx-0 md:mt-0 md:rounded-[2rem] md:px-6 md:py-5 lg:px-10 lg:py-9 ${fondo}`}>
      {/* Burbujas de adorno */}
      <span aria-hidden="true" className="absolute -top-16 -right-10 h-40 w-40 rounded-full bg-white/35 lg:-top-20 lg:h-72 lg:w-72" />
      <span
        aria-hidden="true"
        className={`absolute right-14 bottom-7 hidden animate-flotar text-7xl leading-none drop-shadow-sm select-none ${
          botonEnOrdenador ? '' : 'lg:inline-block'
        }`}
      >
        {dibujo}
      </span>

      <div className="relative flex items-center justify-between gap-3">
        <div className={`flex min-w-0 items-center gap-3 ${botonEnOrdenador ? '' : 'lg:pr-32'}`}>
          <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 -rotate-6 items-center justify-center rounded-2xl bg-white/70 text-[1.7rem] ${botonEnOrdenador ? '' : 'lg:hidden'}`}>
            {dibujo}
          </span>
          <div className="min-w-0">
            {etiqueta && <p className={`truncate text-xs font-semibold lg:mb-1 lg:text-sm ${tinta}`}>{etiqueta}</p>}
            <h1 className={`text-2xl leading-tight font-extrabold lg:text-4xl ${tinta}`}>{titulo}</h1>
            {subtitulo && <p className="hidden text-stone-700 md:block lg:mt-1.5 lg:text-lg">{subtitulo}</p>}
          </div>
        </div>
        {boton}
      </div>
    </header>
  )
}
