import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { avisarDeMiNota, type Encargo, type EncargoMascota, type EncargoPlanta, type EncargoTarea } from '../lib/accesos'
import { buscarFicha, leerSitio, repartirEncargo, trozosDeLaGuia, type GrupoEncargo } from '../lib/encargos'
import { mensajeDeError } from '../lib/errores'
import { cuandoToca, diasHasta, edad, fechaCorta, hoyComoTexto, leerFecha } from '../lib/fechas'
import { mandarFoto, useEnlacesDeFotos, type FotoElegida } from '../lib/fotos'
import { conocerPlanta, consejosDeAhora, estacionDe, infoEstacion, LUZ_CORTA, textoRiego } from '../lib/libroBotanico'
import { ir, volver } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { infoCategoria, infoCuidado } from '../lib/tipos'
import { diaMes } from '../lib/viajes'
import { avisoError, botonPrincipal, campo } from './estilos'
import { FotoMascota } from './FotoMascota'
import { FotoPlanta } from './FotoPlanta'
import { ElegirFoto, NotaSuelta } from './NotaEncargo'
import { Confeti } from './Piezas'

type Fotos = Record<string, string>

type Comun = {
  encargo: Encargo
  fotos: Fotos
  // Dónde está esta pantalla: «/encargos» o la vista previa de la casa.
  base: string
  // Vista previa: se ve igual, pero no se puede marcar ni mandar nada.
  soloMirar: boolean
  onHecho: () => void
}

type Props = {
  encargo: Encargo
  base: string
  soloMirar?: boolean
  recargar: () => void
}

export function FichaEncargo({ encargo, base, soloMirar = false, recargar, detalle }: Props & { detalle: string[] }) {
  const ficha = buscarFicha(encargo, detalle)
  const fotos = useEnlacesDeFotos([ficha?.planta?.foto_ruta ?? ficha?.mascota?.foto_ruta])
  const comun: Comun = { encargo, fotos, base, soloMirar, onHecho: recargar }
  if (ficha?.planta) return <FichaDePlanta {...comun} planta={ficha.planta} />
  if (ficha?.mascota) return <FichaDeMascota {...comun} mascota={ficha.mascota} />
  return null
}

// La lista sigue ahí (escondida) mientras se mira una ficha: al volver está
// como la dejaste, con lo que tenías abierto y a la misma altura.
export function ConFicha({ ficha, clave, children }: { ficha: ReactNode; clave: string; children: ReactNode }) {
  const altura = useRef(0)
  useLayoutEffect(() => {
    if (clave) return
    // Después de que App suba al principio (lo hace al cambiar de pantalla).
    const apuntar = () => {
      altura.current = window.scrollY
    }
    const cuadro = requestAnimationFrame(() => {
      window.scrollTo(0, altura.current)
      window.addEventListener('scroll', apuntar, { passive: true })
    })
    return () => {
      cancelAnimationFrame(cuadro)
      window.removeEventListener('scroll', apuntar)
    }
  }, [clave])
  return (
    <>
      {ficha}
      <div hidden={Boolean(clave)} className={clave ? '' : 'flex flex-col gap-5'}>
        {children}
      </div>
    </>
  )
}

const enlaceDe = (fotos: Fotos, ruta: string | null | undefined) => (ruta ? fotos[ruta] : undefined)

const VERDE = 'rounded-full bg-linear-to-b from-marca to-[#0b5f58] font-semibold text-white shadow-[0_6px_14px_-6px_rgb(15_118_110/0.6)] disabled:opacity-60'

// Lo que ve quien os ayuda. La misma pantalla la usa la casa para la vista
// previa («👀 Ver lo que ve»), así siempre es igual.
export function VistaEncargo({ encargo, base, soloMirar = false, recargar }: Props) {
  const fotos = useEnlacesDeFotos([...encargo.plantas, ...encargo.mascotas].map((x) => x.foto_ruta))
  const [celebrar, setCelebrar] = useState(false)
  const hoy = hoyComoTexto()
  const { hoy: grupos, proximas, sinFecha } = repartirEncargo(encargo, hoy)
  const quedan = grupos.reduce((n, g) => n + g.tareas.length, 0)
  const hechasHoy = encargo.hechas.filter((h) => new Date(h.completada_en).toLocaleDateString('sv-SE') === hoy).length
  const comun: Comun = {
    encargo,
    fotos,
    base,
    soloMirar,
    onHecho: () => {
      setCelebrar(true)
      recargar()
    },
  }

  const siguiente = proximas[0]
  return (
    <>
      {/* Lo de hoy, por habitaciones */}
      <section className="tarjeta relative flex flex-col gap-4" aria-label="Hoy">
        {celebrar && quedan === 0 && <Confeti />}
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-2xl font-extrabold">Hoy</h2>
          <p className="text-stone-600">
            {quedan === 0 ? '' : quedan === 1 ? '1 cosa' : `${quedan} cosas`}
            {hechasHoy > 0 && `${quedan > 0 ? ' · ' : ''}${hechasHoy} ${hechasHoy === 1 ? 'hecha' : 'hechas'} ✓`}
          </p>
        </div>
        {quedan === 0 && (
          <p className="rounded-2xl bg-inicio p-4 text-lg text-inicio-tinta">
            🎉 <strong>{hechasHoy > 0 ? '¡Todo hecho por hoy! Gracias.' : 'Hoy no hay nada que hacer.'}</strong>
            {siguiente && (
              <span className="mt-1 block text-base">
                Lo siguiente, {cuandoToca(siguiente.fecha).toLowerCase()} ({diaCorto(siguiente.fecha)}).
              </span>
            )}
          </p>
        )}
        {grupos.map((grupo) => (
          <Grupo key={grupo.clave} {...comun} grupo={grupo} />
        ))}
      </section>

      {encargo.guia && <Guia texto={encargo.guia} />}

      {(proximas.length > 0 || sinFecha.length > 0) && (
        <Plegado titulo="🗓️ Próximos días" resumen={textoProximas(proximas, sinFecha.length)} abierto={quedan === 0 && proximas.length > 0}>
          {proximas.map(({ fecha, tareas }) => (
            <div key={fecha}>
              <h3 className="font-bold">
                {cuandoToca(fecha)} <span className="font-normal text-stone-500">· {diaCorto(fecha)}</span>
              </h3>
              <ul className="divide-y divide-stone-100">
                {tareas.map((tarea) => (
                  <FilaEncargo key={tarea.id} {...comun} tarea={tarea} conSitio />
                ))}
              </ul>
            </div>
          ))}
          {sinFecha.length > 0 && (
            <div>
              <h3 className="font-bold">Cuando puedas</h3>
              <ul className="divide-y divide-stone-100">
                {sinFecha.map((tarea) => (
                  <FilaEncargo key={tarea.id} {...comun} tarea={tarea} conSitio />
                ))}
              </ul>
            </div>
          )}
        </Plegado>
      )}

      {encargo.plantas.length + encargo.mascotas.length > 0 && (
        <Plegado
          titulo={encargo.plantas.length === 0 ? '🐾 Sus fichas' : encargo.mascotas.length === 0 ? '🪴 Todas las plantas' : '🪴 Plantas y mascotas'}
          resumen="Fotos, dónde están y cómo se cuidan"
        >
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {encargo.mascotas.map((m) => (
              <li key={m.id}>
                <Baldosa onClick={() => ir(`${base}/mascota/${m.id}`)} titulo={m.nombre} detalle={m.especie}>
                  <FotoMascota mascota={m} enlace={enlaceDe(fotos, m.foto_ruta)} />
                </Baldosa>
              </li>
            ))}
            {encargo.plantas.map((p) => (
              <li key={p.id}>
                <Baldosa onClick={() => ir(`${base}/planta/${p.id}`)} titulo={p.nombre} detalle={p.ubicacion ? `📍 ${p.ubicacion}` : (p.tipo ?? '')}>
                  <FotoPlanta planta={p} enlace={enlaceDe(fotos, p.foto_ruta)} />
                </Baldosa>
              </li>
            ))}
          </ul>
        </Plegado>
      )}

      <section className="tarjeta">
        <NotaSuelta encargo={encargo} soloMirar={soloMirar} />
      </section>

      {encargo.hechas.length > 0 && (
        <Plegado titulo="✅ Lo que ya has hecho" resumen={encargo.hechas.length === 1 ? '1 cosa' : `${encargo.hechas.length} cosas`}>
          <ul className="flex flex-col gap-1 text-stone-700">
            {encargo.hechas.map((h, i) => (
              <li key={i}>
                ✓ {h.titulo} · {new Date(h.completada_en).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
              </li>
            ))}
          </ul>
        </Plegado>
      )}
    </>
  )
}

// «lunes 4»
function diaCorto(fecha: string): string {
  return leerFecha(fecha).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }).replace(',', '')
}

function textoProximas(proximas: { fecha: string; tareas: EncargoTarea[] }[], sinFecha: number): string {
  const total = proximas.reduce((n, p) => n + p.tareas.length, 0) + sinFecha
  const cosas = total === 1 ? '1 cosa' : `${total} cosas`
  return proximas[0] ? `${cosas} · la primera, ${cuandoToca(proximas[0].fecha).toLowerCase()}` : cosas
}

// Una sección que se abre al tocarla.
function Plegado({ titulo, resumen, abierto = false, children }: { titulo: string; resumen: string; abierto?: boolean; children: ReactNode }) {
  const [elegido, setElegido] = useState<boolean | null>(null)
  const visible = elegido ?? abierto
  return (
    <section className="tarjeta">
      <h2>
        <button type="button" aria-expanded={visible} onClick={() => setElegido(!visible)} className="flex w-full items-center justify-between gap-3 text-left">
          <span>
            <span className="block text-lg leading-tight font-bold">{titulo}</span>
            <span className="block text-sm text-stone-500">{resumen}</span>
          </span>
          <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500 transition-transform ${visible ? 'rotate-180' : ''}`}>
            ▾
          </span>
        </button>
      </h2>
      {visible && <div className="mt-4 flex flex-col gap-4">{children}</div>}
    </section>
  )
}

function Baldosa({ onClick, titulo, detalle, children }: { onClick: () => void; titulo: string; detalle: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex h-full w-full flex-col items-start gap-2 rounded-2xl bg-stone-50 p-3 text-left ring-1 ring-stone-900/5">
      {children}
      <span className="w-full min-w-0">
        <span className="block font-semibold break-words">{titulo}</span>
        {detalle && <span className="block text-sm break-words text-stone-600">{detalle}</span>}
      </span>
    </button>
  )
}

function Guia({ texto }: { texto: string }) {
  return (
    <Plegado titulo="📖 Guía de la casa" resumen="Dónde está cada cosa y a quién llamar">
      <p className="break-words whitespace-pre-line text-stone-800">
        {trozosDeLaGuia(texto).map((trozo, i) =>
          trozo.enlace ? (
            <a
              key={i}
              href={trozo.enlace}
              {...(trozo.enlace.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })}
              className="font-semibold text-marca underline"
            >
              {trozo.texto}
            </a>
          ) : (
            <span key={i}>{trozo.texto}</span>
          ),
        )}
      </p>
    </Plegado>
  )
}

// Una habitación (o una mascota) con sus tareas de hoy.
function Grupo({ grupo, ...comun }: Comun & { grupo: GrupoEncargo }) {
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cuantas = grupo.tareas.length

  async function marcarTodas() {
    if (!supabase || comun.soloMirar) return
    setEnviando(true)
    setError(null)
    const hechas = await Promise.all(
      grupo.tareas.map((t) => supabase!.rpc('completar_encargo', { tarea_id: t.id, hecha_el: hoyComoTexto(), nota: null })),
    )
    setEnviando(false)
    setConfirmando(false)
    const fallo = hechas.find((r) => r.error)
    if (fallo) setError(mensajeDeError(fallo.error))
    comun.onHecho()
  }

  return (
    <div>
      <h3 className="rounded-xl bg-plantas px-3 py-2 text-lg font-bold text-plantas-tinta">
        {grupo.dibujo} {grupo.titulo}
      </h3>
      <ul className="divide-y divide-stone-100">
        {grupo.tareas.map((tarea) => (
          <FilaEncargo key={tarea.id} {...comun} tarea={tarea} />
        ))}
      </ul>
      {error && <p role="alert" className={avisoError}>{error}</p>}
      {cuantas > 1 &&
        (confirmando ? (
          <div className="rounded-2xl bg-stone-50 p-3">
            <p className="font-medium">¿Has hecho las {cuantas} hoy?</p>
            <p className="text-sm text-stone-600">{grupo.tareas.map((t) => t.titulo).join(' · ')}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setConfirmando(false)} className="min-h-11 flex-1 rounded-full text-stone-600 ring-1 ring-stone-300">
                No
              </button>
              <button type="button" disabled={enviando || comun.soloMirar} onClick={() => void marcarTodas()} className={`min-h-11 flex-1 ${VERDE}`}>
                {enviando ? 'Guardando…' : 'Sí, todas'}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmando(true)}
            className="min-h-11 w-full rounded-full bg-marca-suave/70 px-4 font-semibold text-marca ring-1 ring-marca/15"
          >
            ✓ Marcar las {cuantas} de una vez
          </button>
        ))}
    </div>
  )
}

// Una tarea: su foto, dónde está, qué hay que hacer y «Hecho».
function FilaEncargo({ tarea, encargo, fotos, base, soloMirar, onHecho, conSitio, sinFicha }: Comun & { tarea: EncargoTarea; conSitio?: boolean; sinFicha?: boolean }) {
  const [abierta, setAbierta] = useState(false)
  const planta = encargo.plantas.find((p) => p.id === tarea.planta_id)
  const mascota = encargo.mascotas.find((m) => m.id === tarea.mascota_id)
  const cuidado = tarea.cuidado && infoCuidado(tarea.cuidado)
  // Cuidado de una planta: el nombre en grande y, debajo, qué hay que hacer.
  const deCuidado = planta && cuidado && cuidado.valor !== 'otro'
  const sitio = leerSitio(planta?.ubicacion)
  const donde = conSitio ? planta?.ubicacion && `📍 ${planta.ubicacion}` : sitio.detalle && `📍 ${sitio.detalle}`
  const dias = tarea.fecha_limite ? diasHasta(tarea.fecha_limite) : 0
  const ficha = !sinFicha && (planta ? `/planta/${planta.id}` : mascota ? `/mascota/${mascota.id}` : null)
  const notas = tarea.notas || tarea.descripcion || (tarea.cuidado === 'riego' && planta ? conocerPlanta(planta, encargo.pais ?? 'ES')?.ficha.comoRegar : null)

  const texto = (
    <span className="min-w-0 flex-1">
      <span className="block text-lg leading-snug font-semibold break-words">{deCuidado && !sinFicha ? planta.nombre : tarea.titulo}</span>
      {deCuidado && !sinFicha && (
        <span className="block text-stone-700">
          {cuidado.dibujo} {cuidado.verbo}
          {planta.tipo && planta.tipo !== planta.nombre && <span className="text-stone-500"> · {planta.tipo}</span>}
        </span>
      )}
      {donde && !sinFicha && <span className="block text-stone-700">{donde}</span>}
      {dias < 0 && <span className="block font-medium text-red-700">Tocaba {cuandoToca(tarea.fecha_limite!).toLowerCase()}</span>}
    </span>
  )

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        {ficha ? (
          <button type="button" onClick={() => ir(base + ficha)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Ver la ficha de ${planta?.nombre ?? mascota?.nombre}`}>
            {planta ? <FotoPlanta planta={planta} enlace={enlaceDe(fotos, planta.foto_ruta)} /> : <FotoMascota mascota={mascota!} enlace={enlaceDe(fotos, mascota!.foto_ruta)} />}
            {texto}
          </button>
        ) : (
          <>
            {!sinFicha && <span aria-hidden="true" className="text-2xl leading-none">{infoCategoria(tarea.categoria).dibujo}</span>}
            {texto}
          </>
        )}
        {!abierta && (
          <button
            type="button"
            onClick={() => setAbierta(true)}
            aria-label={`Hecho: ${tarea.titulo}`}
            className={dias <= 0 && tarea.fecha_limite ? `min-h-11 shrink-0 px-4 ${VERDE}` : 'min-h-11 shrink-0 rounded-full bg-marca-suave/70 px-4 font-semibold text-marca ring-1 ring-marca/15'}
          >
            Hecho
          </button>
        )}
      </div>
      {notas && <p className="mt-2 text-sm whitespace-pre-line text-stone-600">{notas}</p>}
      {abierta && <MarcarHecho encargo={encargo} tarea={tarea} soloMirar={soloMirar} onHecho={onHecho} onCancelar={() => setAbierta(false)} />}
    </li>
  )
}

// Un toque para «hecho hoy»; el día, la nota y la foto, solo si hace falta.
function MarcarHecho({ encargo, tarea, soloMirar, onHecho, onCancelar }: Pick<Comun, 'encargo' | 'soloMirar' | 'onHecho'> & { tarea: EncargoTarea; onCancelar: () => void }) {
  const [mas, setMas] = useState(false)
  const [fecha, setFecha] = useState(hoyComoTexto)
  const [nota, setNota] = useState('')
  const [foto, setFoto] = useState<FotoElegida | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const esHoy = fecha === hoyComoTexto()

  async function confirmar() {
    if (!supabase || soloMirar) return
    setEnviando(true)
    setError(null)
    const subida = await mandarFoto(encargo, foto)
    if (subida.error) {
      setEnviando(false)
      return setError(subida.error)
    }
    const { error } = await supabase.rpc('completar_encargo', {
      tarea_id: tarea.id,
      hecha_el: fecha || hoyComoTexto(),
      nota: nota.trim() || null,
      foto: subida.ruta,
    })
    setEnviando(false)
    if (error) return setError(mensajeDeError(error))
    if (nota.trim() || subida.ruta) void avisarDeMiNota()
    onHecho()
  }

  return (
    <div className="mt-3 flex flex-col gap-3 rounded-2xl bg-stone-50 p-3">
      {mas ? (
        <>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-stone-700">
            ¿Cuándo lo hiciste?
            <input type="date" className={campo} value={fecha} max={hoyComoTexto()} onChange={(e) => setFecha(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-stone-700">
            Nota para la casa
            <textarea className={campo} rows={2} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Todo bien." />
          </label>
          <ElegirFoto elegida={foto} onCambio={setFoto} />
        </>
      ) : (
        <button type="button" onClick={() => setMas(true)} className="min-h-11 self-start text-left text-sm font-semibold text-marca">
          📝 Añadir una nota, una foto u otro día
        </button>
      )}
      {error && <p role="alert" className={avisoError}>{error}</p>}
      <button type="button" disabled={enviando || soloMirar} onClick={() => void confirmar()} className={botonPrincipal}>
        {enviando ? 'Guardando…' : esHoy ? '✅ Sí, hecho hoy' : `✅ Sí, hecho el ${diaMes(fecha)}`}
      </button>
      <button type="button" onClick={onCancelar} className="min-h-11 text-stone-600">
        Cancelar
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------
// Las fichas
// ---------------------------------------------------------------------

function MarcoFicha({ base, titulo, subtitulo, children }: { base: string; titulo: string; subtitulo?: string; children: ReactNode }) {
  return (
    <>
      <button type="button" onClick={() => volver(base)} className="min-h-11 self-start font-semibold text-marca">
        ← Volver a la lista
      </button>
      <div>
        <h2 className="text-2xl font-extrabold break-words">{titulo}</h2>
        {subtitulo && <p className="text-stone-600">{subtitulo}</p>}
      </div>
      {children}
    </>
  )
}

function TareasDe({ tareas, ...comun }: Comun & { tareas: EncargoTarea[] }) {
  if (tareas.length === 0) return null
  return (
    <section className="tarjeta">
      <h3 className="text-lg font-bold">🗓️ Qué le toca</h3>
      <ul className="divide-y divide-stone-100">
        {tareas.map((t) => (
          <li key={t.id} className="pt-2">
            {t.fecha_limite && diasHasta(t.fecha_limite) >= 0 && (
              <p className="text-sm text-stone-500">
                {cuandoToca(t.fecha_limite)} · {diaCorto(t.fecha_limite)}
              </p>
            )}
            <ul>
              <FilaEncargo {...comun} tarea={t} sinFicha />
            </ul>
          </li>
        ))}
      </ul>
    </section>
  )
}

function NotasDeLaCasa({ notas }: { notas: string | null }) {
  if (!notas) return null
  return (
    <section className="rounded-2xl bg-sol p-4 text-sol-tinta">
      <h3 className="font-bold">📌 Te dicen desde casa</h3>
      <p className="mt-1 break-words whitespace-pre-line">{notas}</p>
    </section>
  )
}

function FichaDePlanta({ planta, ...comun }: Comun & { planta: EncargoPlanta }) {
  const hoy = hoyComoTexto()
  // Con las estaciones de esa casa, no las de quien ayuda.
  const pais = comun.encargo.pais ?? 'ES'
  const ficha = conocerPlanta(planta, pais)?.ficha
  const estacion = infoEstacion(estacionDe(hoy, pais))
  const consejos = ficha ? consejosDeAhora(ficha, hoy, planta.ubicacion, pais) : null
  const avisos = consejos ? [...consejos.estacion, ...consejos.sitio].filter((c) => c.aviso) : []
  return (
    <MarcoFicha base={comun.base} titulo={planta.nombre} subtitulo={planta.tipo && planta.tipo !== planta.nombre ? planta.tipo : undefined}>
      <FotoPlanta planta={planta} enlace={enlaceDe(comun.fotos, planta.foto_ruta)} tamano="grande" />
      {!planta.foto_ruta && <p className="-mt-3 text-sm text-stone-500">No es su foto: es una planta como ella.</p>}
      <p className="rounded-2xl bg-plantas p-4 text-lg text-plantas-tinta">
        📍 {planta.ubicacion ? <strong>{planta.ubicacion}</strong> : 'No han apuntado dónde está.'}
      </p>
      <TareasDe {...comun} tareas={comun.encargo.tareas.filter((t) => t.planta_id === planta.id)} />
      <NotasDeLaCasa notas={planta.notas} />
      <section className="tarjeta flex flex-col gap-2 text-stone-700">
        <h3 className="text-lg font-bold text-stone-900">💧 Cómo regarla</h3>
        <p>{ficha?.comoRegar ?? 'Riega cuando la tierra de arriba esté seca, y sin dejar agua en el plato.'}</p>
        <p>👆 Toca antes la tierra con el dedo: si aún está húmeda, no la riegues todavía.</p>
        {ficha && (
          <p>
            {estacion.dibujo} En {estacion.texto.toLowerCase()}, {textoRiego(ficha.riego[estacion.valor])}, más o menos.
          </p>
        )}
        {planta.ultimo_riego && <p>🗓️ La última vez, el {fechaCorta(planta.ultimo_riego)}.</p>}
        {ficha && <p>☀️ {LUZ_CORTA[ficha.luz]}.</p>}
        {avisos.map((c) => (
          <p key={c.texto} className="rounded-xl bg-amber-50 p-3 text-amber-900">
            {c.dibujo} {c.texto}
          </p>
        ))}
      </section>
      <section className="tarjeta">
        <NotaSuelta key={planta.id} encargo={comun.encargo} sobre={planta.nombre} soloMirar={comun.soloMirar} />
      </section>
    </MarcoFicha>
  )
}

function FichaDeMascota({ mascota, ...comun }: Comun & { mascota: EncargoMascota }) {
  return (
    <MarcoFicha
      base={comun.base}
      titulo={mascota.nombre}
      subtitulo={[mascota.especie, mascota.raza, mascota.fecha_nacimiento && edad(mascota.fecha_nacimiento)].filter(Boolean).join(' · ')}
    >
      <FotoMascota mascota={mascota} enlace={enlaceDe(comun.fotos, mascota.foto_ruta)} tamano="grande" />
      <NotasDeLaCasa notas={mascota.notas} />
      <TareasDe {...comun} tareas={comun.encargo.tareas.filter((t) => t.mascota_id === mascota.id)} />
      <section className="tarjeta">
        <NotaSuelta key={mascota.id} encargo={comun.encargo} sobre={mascota.nombre} soloMirar={comun.soloMirar} />
      </section>
    </MarcoFicha>
  )
}
