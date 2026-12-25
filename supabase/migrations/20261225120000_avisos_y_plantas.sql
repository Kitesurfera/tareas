-- =====================================================================
-- 🔔 El aviso del día, para cada persona + 💧 «La tierra aún está húmeda»
--
--   * aviso_del_dia: cuántas tareas tiene cada persona y qué rutinas de
--     casa le tocan a ella («Fregar y limpiar baños»).
--   * esperar_cuidado: deja el riego de una planta para dentro de unos
--     días, sin darlo por hecho.
--
-- Se puede ejecutar varias veces: si ya está aplicado, no cambia nada.
-- No toca ninguna tabla ni ningún dato: solo crea dos funciones.
--
-- Seguridad:
--   * aviso_del_dia solo la puede usar el servidor: nadie puede preguntar
--     desde la app qué le toca a otra persona.
--   * esperar_cuidado solo mueve cuidados de TU hogar (mi_hogar_id), entre
--     1 y 14 días, y no puede cambiar nada más.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.tareas_para_avisar(date)') is null
     or to_regclass('public.fechas_especiales') is null
     or to_regclass('public.cuidados') is null then
    raise exception 'Antes hay que ejecutar el SQL «20261130100000_avisos_a_tu_medida.sql».';
  end if;
end $$;

-- Una fila por móvil. Quién recibe qué lo decide, como siempre,
-- tareas_para_avisar: lo tuyo, lo que cubres de quien está de viaje, tus
-- encargos y lo que no es de nadie (que aquí se cuenta aparte).
-- - tarde: el segundo aviso (sin planes ni fechas especiales).
-- - solo_usuario: para «Probar aviso»; solo los móviles de esa persona,
--   aunque ya hayan recibido el de hoy.
create or replace function public.aviso_del_dia(dia date, tarde boolean default false, solo_usuario uuid default null)
returns table (
  aviso_id uuid, endpoint text, p256dh text, auth text,
  tareas integer, rutinas text[], plantas text[], otras text[], sin_asignar integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with moviles as (
    select a.* from public.avisos_push a
    where case
      when aviso_del_dia.solo_usuario is not null then a.user_id = aviso_del_dia.solo_usuario
      -- Los móviles que ya lo recibieron ese día, no.
      when aviso_del_dia.tarde then a.ultimo_aviso_tarde is distinct from aviso_del_dia.dia
      else a.ultimo_envio is distinct from aviso_del_dia.dia
    end
  ),
  cosas as (
    select p.aviso, t.titulo, t.rutina_id, t.cuidado_id, t.fecha_limite, t.creado_en,
           -- Es suya, salvo que no sea de nadie. Si vive sola en el hogar, o si
           -- es un encargo (no es de ese hogar), también cuenta como suya.
           t.responsable_id is not null
             or not exists (select 1 from public.miembros m where m.hogar_id = t.hogar_id and m.user_id = a.user_id)
             or not exists (select 1 from public.miembros m where m.hogar_id = t.hogar_id and m.user_id <> a.user_id) as suya
    from public.tareas_para_avisar(aviso_del_dia.dia) p
    join moviles a on a.id = p.aviso
    join public.tareas t on t.id = p.tarea
  ),
  por_movil as (
    select c.aviso,
           (count(*) filter (where c.suya and c.rutina_id is null and c.cuidado_id is null))::integer as tareas,
           array_agg(c.titulo order by c.fecha_limite, c.creado_en) filter (where c.suya and c.rutina_id is not null) as rutinas,
           array_agg(c.titulo order by c.fecha_limite, c.creado_en) filter (where c.suya and c.cuidado_id is not null) as plantas,
           (count(*) filter (where not c.suya))::integer as sin_asignar
    from cosas c
    group by c.aviso
  ),
  -- Los cumpleaños y los planes de ese día: solo se recuerdan aquí.
  del_dia as (
    select a.id as aviso, 0 as orden, f.creado_en,
           case f.tipo when 'cumpleanos' then '🎂 ' when 'aniversario' then '💍 ' else '⭐ ' end
             || f.titulo
             || case
                  when f.anio is null or f.anio >= extract(year from aviso_del_dia.dia) then ''
                  when f.tipo = 'cumpleanos' then ' (cumple ' || (extract(year from aviso_del_dia.dia)::int - f.anio) || ')'
                  else ' (' || (extract(year from aviso_del_dia.dia)::int - f.anio) || ' años)'
                end as titulo
    from moviles a
    join public.miembros m on m.user_id = a.user_id
    join public.fechas_especiales f on f.hogar_id = m.hogar_id
    where not aviso_del_dia.tarde and public.es_el_dia(f.dia, f.mes, aviso_del_dia.dia)
    union all
    select a.id, 1, ap.creado_en, '🎉 ' || pl.nombre
    from moviles a
    join public.miembros m on m.user_id = a.user_id
    join public.agenda_planes ap on ap.hogar_id = m.hogar_id
    join public.planes pl on pl.id = ap.plan_id
    where not aviso_del_dia.tarde
      and ap.fecha = aviso_del_dia.dia
      and not ap.hecho
      -- A quien está de viaje, no.
      and not exists (
        select 1 from public.viajes v
        where v.miembro_id = m.id and aviso_del_dia.dia between v.desde and v.hasta
      )
  ),
  del_dia_por_movil as (
    select d.aviso, array_agg(d.titulo order by d.orden, d.creado_en) as otras from del_dia d group by d.aviso
  )
  select a.id, a.endpoint, a.p256dh, a.auth,
         coalesce(c.tareas, 0), coalesce(c.rutinas, '{}'), coalesce(c.plantas, '{}'),
         coalesce(d.otras, '{}'), coalesce(c.sin_asignar, 0)
  from moviles a
  left join por_movil c on c.aviso = a.id
  left join del_dia_por_movil d on d.aviso = a.id
  -- Solo si hay algo.
  where c.aviso is not null or d.aviso is not null
$$;

-- Solo el servidor: nadie puede preguntar desde la app qué le toca a otra persona.
revoke all on function public.aviso_del_dia(date, boolean, uuid) from public, anon, authenticated;
grant execute on function public.aviso_del_dia(date, boolean, uuid) to service_role;

-- 💧 «La tierra aún está húmeda»: el cuidado pendiente pasa a dentro de unos
-- días. No cuenta como hecho: la última vez que se regó sigue siendo la que era.
create or replace function public.esperar_cuidado(el_cuidado uuid, dias integer)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  nueva date := (now() at time zone 'Europe/Madrid')::date + esperar_cuidado.dias;
begin
  if esperar_cuidado.dias is null or esperar_cuidado.dias not between 1 and 14 then
    raise exception 'Se puede esperar entre 1 y 14 días.';
  end if;
  update public.tareas t
  set fecha_limite = greatest(t.fecha_limite, nueva)
  where t.cuidado_id = esperar_cuidado.el_cuidado
    and not t.completada
    and t.hogar_id = public.mi_hogar_id()
  returning t.fecha_limite into nueva;
  if not found then
    raise exception 'No encontramos ese cuidado en tu hogar.';
  end if;
  return nueva;
end;
$$;

revoke all on function public.esperar_cuidado(uuid, integer) from public, anon;
grant execute on function public.esperar_cuidado(uuid, integer) to authenticated;

-- Que la app vea ya las funciones nuevas.
notify pgrst, 'reload schema';

commit;
