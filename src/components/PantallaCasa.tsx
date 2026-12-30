import { useNombres } from '../lib/useNombres'
import { ListaCompra } from './ListaCompra'
import { SeccionHijos } from './SeccionHijos'
import { SeccionPlantas } from './SeccionPlantas'
import { SeccionRutinas } from './SeccionRutinas'
import { CabeceraPestana } from './CabeceraPestana'
import { Baldosas, Secciones } from './Secciones'
import type { Seccion } from '../lib/secciones'

type Props = {
  hogarId: string
  miUserId: string
}

const SECCIONES: Seccion[] = [
  { id: 'casa-rutinas', dibujo: '🔄', texto: 'Rutinas' },
  { id: 'casa-plantas', dibujo: '🪴', texto: 'Plantas' },
  { id: 'casa-compra', dibujo: '🛒', texto: 'Compra' },
  { id: 'casa-hijos', dibujo: '🧒', texto: 'Hijos', soloSiHay: true },
]

// Pestaña «Casa»: rutinas de la casa, plantas y lista de la compra.
export function PantallaCasa({ hogarId, miUserId }: Props) {
  const nombres = useNombres(miUserId)
  return (
    <Secciones pestana="casa" secciones={SECCIONES}>
      <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-4 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-6xl lg:gap-5 lg:px-10 lg:py-10">
        <CabeceraPestana color="casa" titulo="Casa" subtitulo="Rutinas, plantas y la compra, entre todas." dibujo="🧹" />
        <Baldosas color="casa" etiqueta="Secciones de Casa" />
        {/* En el ordenador: rutinas y plantas a la izquierda; la compra a la
            derecha, siempre a la vista al bajar. */}
        <div className="contents lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
          <div className="contents lg:flex lg:flex-col lg:gap-6">
            <SeccionRutinas nombres={nombres} />
            <SeccionPlantas nombres={nombres} />
          </div>
          <div className="contents lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-6">
            <SeccionHijos nombres={nombres} />
            <ListaCompra hogarId={hogarId} nombres={nombres} />
          </div>
        </div>
      </main>
    </Secciones>
  )
}
