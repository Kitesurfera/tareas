import { useEffect, useState, type ReactNode } from 'react'
import { mensajeDeError } from '../lib/errores'
import {
  cuandoToca,
  diasHasta,
  euros,
  fechaCorta,
  periodoCorto,
  proximaRenovacion,
  textoFrecuenciaMeses,
} from '../lib/fechas'
import { ir } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import type { TipoVencimiento, Vencimiento } from '../lib/tipos'
import { useDocumentos } from '../lib/documentos'
import { useMiembros } from '../lib/useMiembros'
import { useNombres } from '../lib/useNombres'
import { avisoError, botonSecundario } from './estilos'
import { CabeceraPestana } from './CabeceraPestana'
import { usePublicarResumen } from '../lib/resumenes'
import { BarraAtajos, Desplegable } from './Piezas'
import { SeccionDineroMes } from './SeccionDineroMes'
import { SeccionDocumentos } from './SeccionDocumentos'

type Props = {
  miUserId: string
  hogarId: string
}

const SECCIONES: { tipo: TipoVencimiento; id: string; titulo: string; dibujo: string; vacio: string; boton: string }[] = [
  {
    tipo: 'seguro',
    id: 'venc-seguros',
    titulo: 'Seguros',
    dibujo: '🛡️',
    vacio: 'Coche, casa, salud, mascota… Apunta cuándo vence cada póliza.',
    boton: '+ Añadir seguro',
  },
  {
    tipo: 'suscripcion',
    id: 'venc-suscripciones',
    titulo: 'Suscripciones',
    dibujo: '🔁',
    vacio: 'Plataformas, gimnasio, apps, pruebas gratis que se acaban…',
    boton: '+ Añadir suscripción',
  },
]

function textoAviso(dias: number | null): string {
  if (dias === null) return 'Sin aviso'
  if (dias === 0) return 'Aviso el mismo día'
  if (dias === 30) return 'Aviso 1 mes antes'
  if (dias === 7) return 'Aviso 1 semana antes'
  return `Aviso ${dias} días antes`
}

// Lo que cuesta al mes (para sumar suscripciones con distintas frecuencias).
function alMes(v: Vencimiento): number {
  return v.importe && v.frecuencia_meses ? v.importe / v.frecuencia_meses : 0
}

// Pestaña «💶 Dinero» (antes «Vencimientos»): las cuentas de casa, seguros,
// suscripciones y documentos.
export function PantallaVencimientos({ miUserId, hogarId }: Props) {
  const nombres = useNombres(miUserId)
  const { miembros } = useMiembros()
  const documentos = useDocumentos()
  const [lista, setLista] = useState<Vencimiento[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    // Gracias a RLS, solo llegan los de tu hogar.
    supabase
      .from('vencimientos')
      .select('*')
      .then(({ data, error }) => {
        if (!vigente) return
        if (error) setError(mensajeDeError(error))
        else setLista(data as Vencimiento[])
      })
    return () => {
      vigente = false
    }
  }, [])

  const conProxima = (lista ?? [])
    .map((v) => ({ ...v, proxima: proximaRenovacion(v.fecha_renovacion, v.frecuencia_meses) }))
    .sort((a, b) => a.proxima.localeCompare(b.proxima))

  const suscripcionesAlMes = conProxima
    .filter((v) => v.tipo === 'suscripcion')
    .reduce((total, v) => total + alMes(v), 0)
  const segurosAlAnio = conProxima
    .filter((v) => v.tipo === 'seguro')
    .reduce((total, v) => total + alMes(v) * 12, 0)

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-5 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-6xl lg:px-10 lg:py-10">
      <CabeceraPestana color="vencimientos" titulo="Dinero" subtitulo="Las cuentas de casa, seguros, suscripciones y papeles." dibujo="💶" />
      <BarraAtajos
        etiqueta="Ir a una sección de Dinero"
        atajos={[
          { id: 'dinero-mes', dibujo: '💶', texto: 'Este mes' },
          { id: 'venc-seguros', dibujo: '🛡️', texto: 'Seguros' },
          { id: 'venc-suscripciones', dibujo: '🔁', texto: 'Suscripciones' },
          { id: 'venc-documentos', dibujo: '📂', texto: 'Documentos' },
        ]}
      />

      <SeccionDineroMes hogarId={hogarId} />

      {(suscripcionesAlMes > 0 || segurosAlAnio > 0) && (
        <section className="flex gap-3">
          {suscripcionesAlMes > 0 && (
            <div className="tarjeta flex-1 p-4 lg:p-6">
              <p className="text-xs font-medium text-vencimientos-tinta">🔁 Suscripciones</p>
              <p className="font-redonda text-xl font-extrabold text-vencimientos-tinta lg:text-3xl">{euros(suscripcionesAlMes)}</p>
              <p className="text-xs text-stone-600">al mes · {euros(suscripcionesAlMes * 12)} al año</p>
            </div>
          )}
          {segurosAlAnio > 0 && (
            <div className="tarjeta flex-1 p-4 lg:p-6">
              <p className="text-xs font-medium text-vencimientos-tinta">🛡️ Seguros</p>
              <p className="font-redonda text-xl font-extrabold text-vencimientos-tinta lg:text-3xl">{euros(segurosAlAnio)}</p>
              <p className="text-xs text-stone-600">al año</p>
            </div>
          )}
        </section>
      )}

      {error && <p role="alert" className={avisoError}>{error}</p>}
      {lista === null && !error && <p className="text-center text-stone-400">Cargando…</p>}

      {/* En el ordenador, seguros y suscripciones uno al lado del otro. */}
      <div className="contents lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        {lista &&
          SECCIONES.map((seccion) => {
            const delTipo = conProxima.filter((v) => v.tipo === seccion.tipo)
            return (
              <SeccionVencimientos key={seccion.tipo} seccion={seccion} delTipo={delTipo}>
                {delTipo.length === 0 && <p className="mt-3 text-sm text-stone-500">{seccion.vacio}</p>}
                <ul className="mt-2 divide-y divide-stone-100">
                  {delTipo.map((v) => {
                    const dias = diasHasta(v.proxima)
                    const color = dias < 0 ? 'text-red-700' : dias <= 7 ? 'text-amber-700' : 'text-stone-600'
                    const encargada = nombres.responsable(v.responsable_id)
                    return (
                      <li key={v.id}>
                        <button
                          type="button"
                          onClick={() => ir(`/vencimientos/${v.id}/editar`)}
                          className="flex w-full items-start gap-3 py-3 text-left"
                        >
                          <span aria-hidden="true" className="text-2xl leading-none">{seccion.dibujo}</span>
                          <span className="flex-1">
                            <span className="flex items-baseline justify-between gap-2">
                              <span className="font-medium">{v.nombre}</span>
                              {v.importe !== null && (
                                <span className="shrink-0 text-sm font-semibold text-stone-700">
                                  {euros(v.importe)}
                                  {periodoCorto(v.frecuencia_meses)}
                                </span>
                              )}
                            </span>
                            <span className={`block text-sm font-medium ${color}`}>
                              {dias < 0 ? 'Venció' : 'Se renueva'} el {fechaCorta(v.proxima)} · {cuandoToca(v.proxima)}
                            </span>
                            <span className="block text-sm text-stone-500">
                              {v.tipo === 'suscripcion' && v.frecuencia_meses === 1
                                ? 'Pago mensual'
                                : v.tipo === 'suscripcion' && v.frecuencia_meses === 12
                                  ? 'Pago anual'
                                  : textoFrecuenciaMeses(v.frecuencia_meses)}{' '}
                              · {textoAviso(v.aviso_dias)}
                              {encargada && ` · ${encargada}`}
                            </span>
                          </span>
                        </button>
                        {/* Sus documentos (la póliza…), que se abren aparte. */}
                        {documentos.datos?.documentos
                          .filter((d) => d.vencimiento_id === v.id)
                          .map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => ir(`/documentos/${d.id}`)}
                              className="mb-2 ml-11 inline-flex items-center gap-1 rounded-full bg-vencimientos px-3 py-1 text-xs font-semibold text-vencimientos-tinta hover:brightness-95"
                            >
                              📎 {d.titulo}
                            </button>
                          ))}
                      </li>
                    )
                  })}
                </ul>
                <button
                  type="button"
                  onClick={() => ir(`/vencimientos/nuevo/${seccion.tipo}`)}
                  className={`mt-3 ${botonSecundario}`}
                >
                  {seccion.boton}
                </button>
              </SeccionVencimientos>
            )
          })}
      </div>

      <SeccionDocumentos datos={documentos.datos} error={documentos.error} miembros={miembros} vencimientos={lista} />

      <p className="px-2 text-center text-xs text-stone-500">
        Los avisos aparecen en Próximo y en Tareas. Al marcarlos como hechos, la
        fecha pasa a la siguiente renovación.
      </p>
    </main>
  )
}

// Seguros o suscripciones, que se pliegan: cerrada, enseña la siguiente
// renovación y cuánto cuesta.
function SeccionVencimientos({
  seccion,
  delTipo,
  children,
}: {
  seccion: (typeof SECCIONES)[number]
  delTipo: (Vencimiento & { proxima: string })[]
  children: ReactNode
}) {
  const siguiente = delTipo[0]
  const pronto = delTipo.some((v) => diasHasta(v.proxima) <= 7)
  usePublicarResumen(seccion.id, delTipo.length, pronto)
  const total = delTipo.reduce((suma, v) => suma + alMes(v), 0)
  const resumen = siguiente
    ? [
        `${siguiente.nombre}: ${cuandoToca(siguiente.proxima).toLowerCase()}`,
        total > 0 && (seccion.tipo === 'seguro' ? `${euros(total * 12)} al año` : `${euros(total)} al mes`),
      ]
        .filter(Boolean)
        .join(' · ')
    : 'Aún no hay ninguno'
  return (
    <Desplegable id={seccion.id} dibujo={seccion.dibujo} titulo={seccion.titulo} resumen={resumen} color="vencimientos">
      {children}
    </Desplegable>
  )
}
