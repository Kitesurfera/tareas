import { useState, type FormEvent, type ReactNode } from 'react'
import { avisarColeCambiado, borrarDe, DIAS_CORTOS, DIAS_LARGOS, useCole, type Horario, type TipoHorario } from '../lib/cole'
import { mensajeDeError } from '../lib/errores'
import { etapaDe, mesesDe, useHijos, type Hijo } from '../lib/hijos'
import { segunPais } from '../lib/pais'
import { volver } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { avisoError, botonPrincipal, campo } from './estilos'

const LABORABLES = [1, 2, 3, 4, 5]
const TODOS = [1, 2, 3, 4, 5, 6, 7]

// #/hijos/<id>/horario/nuevo/<cole|actividad> y #/hijos/<id>/horario/<horario>
export function FormularioHorario({ hogarId, hijoId, id, tipo = 'cole' }: { hogarId: string; hijoId: string; id?: string; tipo?: TipoHorario }) {
  const { hijos, error } = useHijos()
  const { datos, error: errorCole } = useCole(hijos)
  const hijo = hijos?.find((h) => h.id === hijoId)
  const horario = datos?.horarios.find((h) => h.id === id)
  const aviso = error ?? errorCole ?? (!hijos || (id && !datos) ? 'Cargando…' : !hijo || (id && !horario) ? 'No lo encontramos en tu hogar.' : null)
  if (aviso || !hijo) {
    return <main className="mx-auto flex min-h-svh w-full max-w-md items-center justify-center px-5 text-center text-stone-500 md:max-w-2xl lg:max-w-xl">{aviso}</main>
  }
  return <Formulario hogarId={hogarId} hijo={hijo} horario={horario} tipoInicial={horario?.tipo ?? tipo} />
}

function Formulario({ hogarId, hijo, horario, tipoInicial }: { hogarId: string; hijo: Hijo; horario?: Horario; tipoInicial: TipoHorario }) {
  const tipo = tipoInicial
  const bebe = etapaDe(hijo.fecha_nacimiento) === 'bebe'
  // A partir de los 12 años, lo normal es que vaya sin nadie.
  const acompanar = mesesDe(hijo.fecha_nacimiento) < 144
  const [nombre, setNombre] = useState(horario?.nombre ?? (tipo === 'cole' ? (bebe ? 'Guardería' : 'Cole') : ''))
  const [dias, setDias] = useState<number[]>(horario?.dias ?? (tipo === 'cole' ? LABORABLES : []))
  const [entra, setEntra] = useState(horario?.entra.slice(0, 5) ?? (tipo === 'cole' ? '09:00' : '17:00'))
  const [sale, setSale] = useState(horario?.sale.slice(0, 5) ?? (tipo === 'cole' ? '16:30' : '18:00'))
  // Los días que NO hace falta que vaya nadie (así, al añadir un día, ya cuenta).
  const quitados = (van: number[] | undefined) => (van && horario ? TODOS.filter((d) => horario.dias.includes(d) && !van.includes(d)) : acompanar ? [] : TODOS)
  const [sinLlevar, setSinLlevar] = useState<number[]>(() => quitados(horario?.llevar_dias))
  const [sinRecoger, setSinRecoger] = useState<number[]>(() => quitados(horario?.recoger_dias))
  const [lleva, setLleva] = useState(horario?.lleva ?? '')
  const [lugar, setLugar] = useState(horario?.lugar ?? '')
  const [desde, setDesde] = useState(horario?.desde ?? '')
  const [hasta, setHasta] = useState(horario?.hasta ?? '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const atras = () => volver(`/hijos/${hijo.id}`)
  const orden = TODOS.filter((d) => dias.includes(d))
  const cambiar = (lista: number[], d: number) => (lista.includes(d) ? lista.filter((x) => x !== d) : [...lista, d])

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    if (!supabase) return
    if (orden.length === 0) return setError('Elige al menos un día.')
    if (sale <= entra) return setError('La hora de salida tiene que ser después de la de entrada.')
    if (desde && hasta && hasta < desde) return setError('El último día tiene que ser después del primero.')
    setGuardando(true)
    setError(null)
    const fila = {
      tipo,
      nombre: nombre.trim(),
      dias: orden,
      entra,
      sale,
      llevar_dias: orden.filter((d) => !sinLlevar.includes(d)),
      recoger_dias: orden.filter((d) => !sinRecoger.includes(d)),
      lleva: lleva.trim() || null,
      lugar: lugar.trim() || null,
      desde: desde || null,
      hasta: hasta || null,
    }
    const { error } = horario
      ? await supabase.from('horarios_hijo').update(fila).eq('id', horario.id)
      : await supabase.from('horarios_hijo').insert({ hogar_id: hogarId, hijo_id: hijo.id, ...fila })
    if (error) {
      setError(mensajeDeError(error))
      setGuardando(false)
      return
    }
    avisarColeCambiado()
    atras()
  }

  async function borrar() {
    if (!horario || !window.confirm(`¿Borrar «${horario.nombre}» del horario de ${hijo.nombre}? Si solo ha terminado, pon mejor el último día.`)) return
    setGuardando(true)
    const fallo = await borrarDe('horarios_hijo', [horario.id])
    setGuardando(false)
    if (fallo) setError(fallo)
    else atras()
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-6 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-xl lg:px-10 lg:py-10">
      <button type="button" onClick={atras} className="self-start text-sm font-medium text-marca">
        ← Cancelar
      </button>
      <h1 className="text-2xl font-extrabold text-coral-tinta">
        {tipo === 'cole' ? `🏫 El cole de ${hijo.nombre}` : `⚽ Actividad de ${hijo.nombre}`}
      </h1>

      <form onSubmit={guardar} className="tarjeta flex flex-col gap-5">
        <Campo texto="Nombre">
          <input className={campo} value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={40} required autoComplete="off" placeholder="Natación, música, inglés…" />
        </Campo>
        <Dias texto="¿Qué días?" opciones={TODOS} elegidos={orden} alTocar={(d) => setDias(cambiar(dias, d))} />
        <div className="flex gap-3">
          <Campo texto="Entra">
            <input type="time" className={campo} value={entra} onChange={(e) => setEntra(e.target.value)} required />
          </Campo>
          <Campo texto="Sale">
            <input type="time" className={campo} value={sale} onChange={(e) => setSale(e.target.value)} required />
          </Campo>
        </div>

        {orden.length > 0 && (
          <div className="flex flex-col gap-4 rounded-2xl bg-coral-suave/50 p-4">
            <Dias
              texto={`Hay que llevar a ${hijo.nombre}`}
              opciones={orden}
              elegidos={orden.filter((d) => !sinLlevar.includes(d))}
              alTocar={(d) => setSinLlevar(cambiar(sinLlevar, d))}
              todos={(si) => setSinLlevar(si ? [] : TODOS)}
            />
            <Dias
              texto={`Hay que recoger a ${hijo.nombre}`}
              opciones={orden}
              elegidos={orden.filter((d) => !sinRecoger.includes(d))}
              alTocar={(d) => setSinRecoger(cambiar(sinRecoger, d))}
              todos={(si) => setSinRecoger(si ? [] : TODOS)}
            />
            <p className="text-xs text-stone-600">Quita los días que no haga falta: si va sin nadie o si se queda allí a una actividad.</p>
          </div>
        )}

        <Campo texto="¿Qué tiene que llevar?" opcional ayuda="Os lo recordamos por la mañana.">
          <input className={campo} value={lleva} onChange={(e) => setLleva(e.target.value)} maxLength={120} placeholder={tipo === 'cole' ? segunPais('El almuerzo', 'La vianda') : segunPais('Bañador y toalla', 'Malla y toalla')} autoComplete="off" />
        </Campo>
        <Campo texto="¿Dónde es?" opcional>
          <input className={campo} value={lugar} onChange={(e) => setLugar(e.target.value)} maxLength={120} autoComplete="off" />
        </Campo>
        <div>
          <div className="flex gap-3">
            <Campo texto="Primer día" opcional>
              <input type="date" className={campo} value={desde} onChange={(e) => setDesde(e.target.value)} />
            </Campo>
            <Campo texto="Último día" opcional>
              <input type="date" className={campo} value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
            </Campo>
          </div>
          <p className="mt-1.5 text-xs text-stone-500">Si empieza o acaba con el curso. Las vacaciones se apuntan en «Quién lleva y recoge».</p>
        </div>

        {error && <p role="alert" className={avisoError}>{error}</p>}
        <button type="submit" disabled={guardando} className={botonPrincipal}>
          {guardando ? 'Guardando…' : horario ? 'Guardar cambios' : 'Añadir'}
        </button>
      </form>
      {horario && (
        <button type="button" onClick={borrar} disabled={guardando} className="self-center px-4 py-2 text-sm font-medium text-red-700">
          Borrar del horario
        </button>
      )}
    </main>
  )
}

function Dias({ texto, opciones, elegidos, alTocar, todos }: { texto: string; opciones: number[]; elegidos: number[]; alTocar: (d: number) => void; todos?: (si: boolean) => void }) {
  return (
    <div role="group" aria-label={texto}>
      <p className="flex items-center justify-between gap-2 text-sm font-medium text-stone-700">
        {texto}
        {todos && opciones.length > 1 && (
          <button type="button" onClick={() => todos(elegidos.length === 0)} className="text-xs font-semibold text-marca">
            {elegidos.length === 0 ? 'Todos los días' : 'Ningún día'}
          </button>
        )}
      </p>
      <div className="mt-2 flex gap-1">
        {opciones.map((d) => (
          <button key={d} type="button" aria-label={DIAS_LARGOS[d - 1]} aria-pressed={elegidos.includes(d)} onClick={() => alTocar(d)} className={`h-10 max-w-14 min-w-0 flex-1 rounded-full text-sm font-medium ring-1 transition ring-inset ${elegidos.includes(d) ? 'bg-marca text-white ring-marca' : 'bg-white text-stone-700 ring-stone-300'}`}>
            {DIAS_CORTOS[d - 1]}
          </button>
        ))}
      </div>
    </div>
  )
}

function Campo({ texto, opcional, ayuda, children }: { texto: string; opcional?: boolean; ayuda?: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span className="text-sm font-medium text-stone-700">
        {texto} {opcional && <span className="font-normal text-stone-400">(opcional)</span>}
      </span>
      {children}
      {ayuda && <span className="text-xs text-stone-500">{ayuda}</span>}
    </label>
  )
}
