import { hoyComoTexto } from '../lib/fechas'
import { cuandoFalta, proximasFechas, useRegalos } from '../lib/regalos'
import { ir } from '../lib/ruta'
import { Baldosa } from './Secciones'

// En la pestaña Tareas: el acceso a «🎁 Regalos», con la próxima fecha.
export function TarjetaRegalos() {
  const { datos } = useRegalos()
  const proxima = datos ? proximasFechas(datos.fechas, hoyComoTexto())[0] : undefined

  return (
    <Baldosa
      dibujo="🎁"
      titulo="Regalos"
      linea={proxima ? `${cuandoFalta(proxima.dias).replace('Dentro de', 'En')}: ${proxima.fecha.titulo}` : 'Fechas, deseos e ideas'}
      color="tareas"
      enFila
      onClick={() => ir('/regalos')}
    />
  )
}
