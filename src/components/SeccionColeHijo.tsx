import { DIBUJO_HORARIO, horaCorta, sinDecidir, textoDias, trayectosDelDia, trayectosDeLaSemana, useCole, yaPaso, type Horario } from '../lib/cole'
import { fechaCorta, hoyComoTexto } from '../lib/fechas'
import { etapaDe, type Hijo } from '../lib/hijos'
import { usePublicarResumen } from '../lib/resumenes'
import { ir } from '../lib/ruta'
import { semanaInicial } from '../lib/semana'
import type { Nombres } from '../lib/useNombres'
import { useViajes } from '../lib/viajes'
import { avisoError, botonSecundario } from './estilos'
import { Desplegable, Vacio } from './Piezas'

function FilaHorario({ h }: { h: Horario }) {
  // «Hay que llevar y recoger (martes y jueves)»: los días, solo si no son todos.
  const cuales = (dias: number[]) => (dias.length === h.dias.length ? '' : ` (${textoDias(dias)})`)
  const [llevar, recoger] = [h.llevar_dias.length > 0, h.recoger_dias.length > 0]
  const van =
    llevar && recoger
      ? `Hay que llevar${cuales(h.llevar_dias)} y recoger${cuales(h.recoger_dias)}`
      : llevar
        ? `Hay que llevar${cuales(h.llevar_dias)}`
        : recoger
          ? `Hay que recoger${cuales(h.recoger_dias)}`
          : 'Va y vuelve sin nadie'
  const acabado = h.hasta !== null && h.hasta < hoyComoTexto()
  return (
    <li>
      <button type="button" onClick={() => ir(`/hijos/${h.hijo_id}/horario/${h.id}`)} className={`flex w-full items-start gap-3 py-3 text-left ${acabado ? 'opacity-60' : ''}`}>
        <span aria-hidden="true" className="text-2xl leading-none">{DIBUJO_HORARIO[h.tipo]}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{h.nombre}</span>
          <span className="block text-sm text-stone-600">
            {textoDias(h.dias)}, de {horaCorta(h.entra)} a {horaCorta(h.sale)}
          </span>
          <span className="block text-sm text-stone-500">{van}</span>
          {h.lleva && <span className="block text-sm text-stone-500">🎽 Lleva: {h.lleva}</span>}
          {h.lugar && <span className="block text-sm break-words text-stone-500">📍 {h.lugar}</span>}
          {acabado && <span className="block text-sm text-stone-500">Terminó el {fechaCorta(h.hasta!)}</span>}
        </span>
        <span aria-hidden="true" className="text-stone-300">›</span>
      </button>
    </li>
  )
}

// 🎒 En su ficha: el horario del cole y sus actividades.
export function SeccionColeHijo({ hijo, nombres }: { hijo: Hijo; nombres: Nombres }) {
  const { datos, error } = useCole(nombres.hijos)
  const { viajes } = useViajes()
  const horarios = datos?.horarios.filter((h) => h.hijo_id === hijo.id)
  const hoy = hoyComoTexto()
  const listos = datos && nombres.miembros && viajes
  // Lo siguiente de hoy y si falta algo por decidir esta semana.
  const suyos = [hijo]
  const siguiente = listos ? trayectosDelDia(datos, suyos, nombres.miembros!, viajes, hoy).find((t) => !yaPaso(t)) : undefined
  const faltan = listos ? trayectosDeLaSemana(datos, suyos, nombres.miembros!, viajes, semanaInicial(hoy)).filter((t) => sinDecidir(t) && !yaPaso(t)).length : 0
  const texto = !horarios
    ? undefined
    : horarios.length === 0
      ? 'Apuntar'
      : siguiente
        ? `${siguiente.hora} ${siguiente.otra ?? nombres.responsable(siguiente.quien) ?? '¿quién va?'}`
        : faltan > 0
          ? `${faltan} sin decidir`
          : horarios.map((h) => h.nombre).join(', ')
  usePublicarResumen('hijo-cole', horarios?.length, Boolean(siguiente && sinDecidir(siguiente)), texto)
  const bebe = etapaDe(hijo.fecha_nacimiento) === 'bebe'
  const sinCole = !horarios?.some((h) => h.tipo === 'cole')

  return (
    <Desplegable
      id="hijo-cole"
      dibujo="🎒"
      titulo="Cole y actividades"
      resumen={horarios?.length ? horarios.map((h) => h.nombre).join(', ') : 'Horario y quién lleva y recoge'}
      resumenBaldosa={null}
      color="casa"
    >
      {error && <p role="alert" className={avisoError}>{error}</p>}
      {horarios?.length === 0 && (
        <Vacio dibujo="🎒" color="casa">
          Apunta su horario y, cada semana, decidid quién lleva y recoge.
        </Vacio>
      )}
      {horarios && horarios.length > 0 && (
        <>
          <ul className="divide-y divide-stone-100">
            {horarios.map((h) => (
              <FilaHorario key={h.id} h={h} />
            ))}
          </ul>
          {horarios.some((h) => h.llevar_dias.length + h.recoger_dias.length > 0) && (
            <button type="button" onClick={() => ir('/recogidas')} className="my-3 flex w-full items-center justify-between gap-2 rounded-2xl bg-coral-suave/60 px-4 py-3 text-left font-semibold text-coral-tinta">
              <span>🚗 Quién lleva y recoge</span>
              <span className={`text-sm ${faltan > 0 ? 'text-red-700' : 'font-normal'}`}>{faltan > 0 ? `Faltan ${faltan} ›` : 'Todo repartido ›'}</span>
            </button>
          )}
        </>
      )}
      {horarios && (
        <div className="mt-3 flex flex-wrap gap-2">
          {sinCole && (
            <button type="button" onClick={() => ir(`/hijos/${hijo.id}/horario/nuevo/cole`)} className={`${botonSecundario} flex-1 basis-40`}>
              {bebe ? '+ Guardería' : '+ Cole'}
            </button>
          )}
          <button type="button" onClick={() => ir(`/hijos/${hijo.id}/horario/nuevo/actividad`)} className={`${botonSecundario} flex-1 basis-40`}>
            + Actividad
          </button>
          {!sinCole && (
            <button type="button" onClick={() => ir(`/hijos/${hijo.id}/horario/nuevo/cole`)} className="w-full py-1 text-sm font-medium text-stone-500">
              + Otro horario del cole (si un día es distinto)
            </button>
          )}
        </div>
      )}
    </Desplegable>
  )
}
