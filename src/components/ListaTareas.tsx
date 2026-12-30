import type { AccionesTarea } from '../lib/useAccionesTarea'
import type { Nombres } from '../lib/useNombres'
import { reemplazar } from '../lib/ruta'
import { esAutomatica, esDeCasa, type Tarea } from '../lib/tipos'
import { ConfirmarHecho } from './ConfirmarHecho'
import { FilaTarea } from './FilaTarea'
import { Confeti } from './Piezas'

type Props = {
  tareas: Tarea[]
  acciones: AccionesTarea
  nombres: Nombres
  // Icono de cada tarea, si no es el de su categoría.
  dibujoDe?: (tarea: Tarea) => string
}

// Lista de tareas con su círculo para marcarlas como hechas.
export function ListaTareas({ tareas, acciones, nombres, dibujoDe }: Props) {
  // El aviso del viaje (o «nadie en casa»), si cambia quién se encarga.
  const notaDe = (tarea: Tarea) => {
    const encargada = nombres.encargada(tarea.responsable_id, tarea.fecha_limite, tarea)
    return encargada !== nombres.responsable(tarea.responsable_id) ? encargada : null
  }
  return (
    <ul className="divide-y divide-stone-100">
      {tareas.map((tarea) => (
        <FilaTarea
          key={tarea.id}
          tarea={tarea}
          nombreResponsable={nombres.responsable(tarea.responsable_id)}
          nombreReal={nombres.nombreDe(tarea.responsable_id)}
          nombrePrestadaDe={tarea.prestada_de && !tarea.completada ? nombres.nombreDe(tarea.prestada_de) : null}
          notaViaje={notaDe(tarea)}
          nombreMascota={nombres.mascota(tarea.mascota_id) ?? nombres.hijo(tarea.hijo_id)}
          nombreQuienLaHizo={nombres.porUsuario(tarea.completada_por)}
          dibujo={dibujoDe?.(tarea)}
          onPulsarCirculo={() => acciones.pulsarCirculo(tarea)}
          onReabrir={
            tarea.completada && !esAutomatica(tarea) ? () => acciones.reabrir(tarea) : undefined
          }
        >
          {acciones.marcando === tarea.id && (
            <ConfirmarHecho
              enviando={acciones.enviando}
              onConfirmar={(fecha) => acciones.completar(tarea, fecha)}
              onCancelar={acciones.cancelarMarcado}
            />
          )}
        </FilaTarea>
      ))}
    </ul>
  )
}

// Lo mismo, pero sin mezclar: primero las tareas y aparte, con su título, las
// rutinas y las plantas de Casa.
export function ListaPorApartado({ tareas, irACasa = false, ...resto }: Props & { irACasa?: boolean }) {
  const deCasa = tareas.filter(esDeCasa)
  const otras = tareas.filter((t) => !esDeCasa(t))
  const titulo = 'text-sm font-bold text-stone-700'
  return (
    <>
      {otras.length > 0 && (
        <div className="mt-3">
          {deCasa.length > 0 && (
            <h4 className={titulo}>
              <span aria-hidden="true">📝</span> Tareas
            </h4>
          )}
          <ListaTareas tareas={otras} {...resto} />
        </div>
      )}
      {deCasa.length > 0 && (
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className={titulo}>
              <span aria-hidden="true">{deCasa.some((t) => t.rutina_id) ? '🧹' : '🪴'}</span> {nombreDeCasa(deCasa)}
            </h4>
            {irACasa && (
              <button type="button" onClick={() => reemplazar('/casa')} className="text-sm font-semibold text-casa-tinta">
                Ir a Casa ›
              </button>
            )}
          </div>
          <ListaTareas tareas={deCasa} {...resto} />
        </div>
      )}
    </>
  )
}

function nombreDeCasa(tareas: Tarea[]): string {
  const rutinas = tareas.some((t) => t.rutina_id)
  const plantas = tareas.some((t) => t.cuidado_id)
  return rutinas && plantas ? 'Rutinas y plantas' : plantas ? 'Plantas' : 'Rutinas de casa'
}

const FRASES_DE_HECHO = ['¡Hecho!', '¡Una menos!', '¡Bien hecho!', '¡Genial!', '¡Listo!']

// Aviso «¡Hecho!» con botón de deshacer (solo en tareas a mano).
export function AvisoRecienHecha({ acciones }: { acciones: AccionesTarea }) {
  const tarea = acciones.recienHecha
  if (!tarea) return null
  // Siempre la misma frase para la misma tarea (sin azar al pintar).
  const suma = [...tarea.id].reduce((total, letra) => total + letra.charCodeAt(0), 0)
  const frase = FRASES_DE_HECHO[suma % FRASES_DE_HECHO.length]
  return (
    <div
      role="status"
      className="relative flex animate-aparecer items-center justify-between gap-3 rounded-2xl bg-coral-suave p-3 text-sm text-coral-tinta"
    >
      <Confeti key={tarea.id} />
      <span>
        <span aria-hidden="true" className="mr-1 inline-block text-base">🎉</span>
        <strong>{frase}</strong> «{tarea.titulo}»
      </span>
      {!esAutomatica(tarea) && (
        <button
          type="button"
          onClick={() => acciones.reabrir(tarea)}
          className="shrink-0 font-semibold underline"
        >
          Deshacer
        </button>
      )}
    </div>
  )
}
