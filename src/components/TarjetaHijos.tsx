import { useEnlacesDeFotos } from '../lib/fotos'
import { edadDeHijo, useHijos } from '../lib/hijos'
import { ir } from '../lib/ruta'
import { avisoError, botonSecundario } from './estilos'
import { FotoHijo } from './FotoHijo'
import { TituloSeccion } from './Piezas'

// En Ajustes: añadir hijos (uno o varios) y cambiar su ficha.
export function TarjetaHijos() {
  const { hijos, error } = useHijos()
  const fotos = useEnlacesDeFotos(hijos?.map((h) => h.foto_ruta) ?? [])
  return (
    <section className="tarjeta">
      <TituloSeccion dibujo="🧒" titulo="Hijos" color="coral" />
      {hijos?.length === 0 && (
        <p className="mt-3 text-sm text-stone-600">
          Su salud, sus vacunas, sus tallas y sus papeles, según la edad. Al añadir uno, sale «🧒 Hijos» en la pestaña Casa.
        </p>
      )}
      {error && <p role="alert" className={`mt-3 ${avisoError}`}>{error}</p>}
      {hijos && hijos.length > 0 && (
        <ul className="mt-2 divide-y divide-stone-100">
          {hijos.map((h) => (
            <li key={h.id}>
              <button type="button" onClick={() => ir(`/hijos/${h.id}/editar`)} className="flex w-full items-center gap-3 py-2.5 text-left">
                <FotoHijo hijo={h} enlace={h.foto_ruta ? fotos[h.foto_ruta] : undefined} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{h.nombre}</span>
                  <span className="block text-sm text-stone-500">{edadDeHijo(h.fecha_nacimiento)}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-marca">Editar</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => ir('/hijos/nuevo')} className={`mt-3 ${botonSecundario}`}>
        + Añadir hijo o hija
      </button>
    </section>
  )
}
