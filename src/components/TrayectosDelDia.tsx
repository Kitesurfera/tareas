import { DIBUJO_HORARIO, sinDecidir, textoTrayecto, yaPaso, type Trayecto } from '../lib/cole'
import { ir } from '../lib/ruta'
import type { Nombres } from '../lib/useNombres'
import { Avatar } from './Piezas'

// Quién va: «Tú», «Bea», «Abuela»… o «¿Quién va?» en rojo.
function QuienVa({ trayecto: t, nombres }: { trayecto: Trayecto; nombres: Nombres }) {
  if (sinDecidir(t)) return <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">¿Quién va?</span>
  const nombre = t.otra ?? nombres.responsable(t.quien) ?? ''
  return (
    <span className="flex max-w-[45%] shrink-0 items-center gap-1.5 text-sm font-semibold text-stone-700">
      {t.quien && <Avatar id={t.quien} nombre={nombres.nombreDe(t.quien) ?? nombre} pequeno />}
      <span className="truncate">{nombre}</span>
    </span>
  )
}

// 🎒 Quién lleva y recoge un día, en pocas líneas (calendario, La semana y
// Casa). Al tocarlo, a repartirlo.
export function TrayectosDelDia({ trayectos: todos, cosas = [], nombres, className = '' }: { trayectos: Trayecto[]; cosas?: string[]; nombres: Nombres; className?: string }) {
  // Lo que ya pasó sin decidir no dice nada.
  const trayectos = todos.filter((t) => !(yaPaso(t) && sinDecidir(t)))
  if (trayectos.length + cosas.length === 0) return null
  return (
    <div className={`rounded-2xl bg-coral-suave/60 px-3 py-1 ${className}`}>
      {trayectos.length > 0 && (
        <ul className="divide-y divide-white/80">
          {trayectos.map((t) => (
            <li key={t.horarios[0] + t.momento}>
              <button type="button" onClick={() => ir(`/recogidas/${t.fecha}`)} className={`flex w-full items-center gap-2 py-2 text-left ${yaPaso(t) ? 'opacity-50' : ''}`}>
                <span className="w-11 shrink-0 text-sm font-semibold tabular-nums text-coral-tinta">{t.hora}</span>
                <span className="min-w-0 flex-1 text-sm leading-snug">
                  {textoTrayecto(t)}{' '}
                  <span className="text-stone-500">
                    <span aria-hidden="true">{DIBUJO_HORARIO[t.tipo]}</span> {t.nombre}
                  </span>
                </span>
                <QuienVa trayecto={t} nombres={nombres} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {cosas.map((c) => (
        <p key={c} className="py-1.5 text-sm text-stone-700">
          <span aria-hidden="true">🎽</span> {c}
        </p>
      ))}
    </div>
  )
}
