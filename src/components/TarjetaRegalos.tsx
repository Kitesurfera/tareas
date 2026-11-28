import { hoyComoTexto } from '../lib/fechas'
import { TIPOS_FECHA, cuandoFalta, proximasFechas, useRegalos } from '../lib/regalos'
import { ir } from '../lib/ruta'

// En la pestaña Tareas: el acceso a «🎁 Regalos», con la próxima fecha.
export function TarjetaRegalos() {
  const { datos } = useRegalos()
  const proxima = datos ? proximasFechas(datos.fechas, hoyComoTexto())[0] : undefined

  return (
    <button
      type="button"
      onClick={() => ir('/regalos')}
      // En el móvil, una baldosa al lado de Plantillas; desde la tablet, en fila.
      className="tarjeta flex flex-col items-start gap-2 p-4 text-left transition hover:brightness-[0.99] active:scale-[0.99] md:flex-row md:items-center md:gap-3 md:p-5"
    >
      <span aria-hidden="true" className="flex h-11 w-11 shrink-0 -rotate-6 items-center justify-center rounded-2xl bg-tareas text-2xl">
        🎁
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">Regalos</span>
        <span className="line-clamp-2 text-sm text-stone-600 md:line-clamp-1">
          {proxima
            ? `${TIPOS_FECHA[proxima.fecha.tipo].dibujo} ${proxima.fecha.titulo} · ${cuandoFalta(proxima.dias).toLowerCase()}`
            : 'Fechas especiales, listas de deseos e ideas'}
        </span>
      </span>
      <span aria-hidden="true" className="hidden text-xl text-stone-400 md:block">
        ›
      </span>
    </button>
  )
}
