-- =====================================================================
-- 🎒 Hijos (2 de 5): cole, actividades y quién lleva y recoge
--
-- Necesita que antes se hayan ejecutado todos los SQL anteriores (el último,
-- 20261231100000_argentina.sql).
-- Cómo usarlo: Supabase → SQL Editor → New query → pega todo → Run.
-- Se ejecuta de una vez: si algo falla, no se aplica nada.
-- Se puede ejecutar varias veces: si ya estaba aplicado, no cambia nada.
--
-- Qué hace:
--   * horarios_hijo: el cole y las actividades de cada hijo (qué días, a qué
--     hora entra y sale, qué tiene que llevar y qué días hay que llevarle o
--     recogerle).
--   * trayectos: quién lleva o recoge cada día. Se decide cada semana.
--   * dias_sin_clase: festivos, vacaciones o un día que no va.
--   * El aviso del día dice a quién le toca llevar o recoger, y avisa si algo
--     está sin decidir. El resumen del domingo dice cuántos faltan.
--   * Si se cambia quién va hoy (o mañana), se puede avisar a la otra persona.
--
-- Seguridad:
--   * Datos de menores: RLS en las tres tablas. Cada hogar solo ve, crea,
--     cambia y borra lo suyo. Quien ayuda con un acceso temporal, nada.
--   * Claves compuestas (id + hogar_id): ni un horario, ni un trayecto pueden
--     apuntar a un hijo o a una persona de OTRO hogar.
--   * Lo de los avisos solo lo puede leer el servidor.
-- =====================================================================

begin;

do $$
begin
  if to_regclass('public.hijos') is null or to_regprocedure('public.hoy_del_hogar(uuid)') is null then
    raise exception 'Antes hay que ejecutar el SQL «20261231100000_argentina.sql».';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- El horario: cole y actividades
-- ---------------------------------------------------------------------

create table if not exists public.horarios_hijo (
  id uuid primary key default gen_random_uuid(),
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  hijo_id uuid not null,
  tipo text not null default 'cole' check (tipo in ('cole', 'actividad')),
  nombre text not null check (char_length(trim(nombre)) between 1 and 40),
  -- 1 = lunes … 7 = domingo.
  dias smallint[] not null check (cardinality(dias) between 1 and 7 and dias <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  entra time not null,
  sale time not null,
  -- Los días en que alguien tiene que ir (vacío = va y vuelve sin nadie).
  llevar_dias smallint[] not null default '{}',
  recoger_dias smallint[] not null default '{}',
  lugar text check (char_length(lugar) <= 120),
  lleva text check (char_length(lleva) <= 120),
  -- Vacío = siempre.
  desde date,
  hasta date,
  creada_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  constraint horarios_id_hijo_hogar unique (id, hijo_id, hogar_id),
  constraint horarios_id_hogar unique (id, hogar_id),
  constraint hijo_del_hogar foreign key (hijo_id, hogar_id)
    references public.hijos (id, hogar_id) on delete cascade,
  constraint sale_despues check (sale > entra),
  constraint va_esos_dias check (llevar_dias <@ dias and recoger_dias <@ dias),
  constraint fechas_en_orden check (desde is null or hasta is null or desde <= hasta)
);
create index if not exists horarios_hijo_hogar_id_idx on public.horarios_hijo (hogar_id);

-- ---------------------------------------------------------------------
-- Festivos, vacaciones o un día que no va
-- ---------------------------------------------------------------------

create table if not exists public.dias_sin_clase (
  id uuid primary key default gen_random_uuid(),
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  hijo_id uuid not null,
  -- Vacío = ese día no tiene nada, ni cole ni actividades.
  horario_id uuid,
  desde date not null,
  hasta date not null,
  motivo text check (char_length(motivo) <= 60),
  creada_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  constraint hijo_del_hogar foreign key (hijo_id, hogar_id)
    references public.hijos (id, hogar_id) on delete cascade,
  constraint horario_de_ese_hijo foreign key (horario_id, hijo_id, hogar_id)
    references public.horarios_hijo (id, hijo_id, hogar_id) on delete cascade,
  constraint fechas_en_orden check (hasta between desde and desde + 150)
);
create index if not exists dias_sin_clase_hijo_id_idx on public.dias_sin_clase (hijo_id);
create index if not exists dias_sin_clase_hogar_id_idx on public.dias_sin_clase (hogar_id);

-- ---------------------------------------------------------------------
-- Quién lleva y quién recoge cada día
-- ---------------------------------------------------------------------

create table if not exists public.trayectos (
  id uuid primary key default gen_random_uuid(),
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  horario_id uuid not null,
  fecha date not null,
  momento text not null check (momento in ('llevar', 'recoger')),
  -- Alguien del hogar, u otra persona («Abuela», «El autobús»). Ninguno de
  -- los dos = sin decidir.
  miembro_id uuid,
  otra text check (char_length(trim(otra)) between 1 and 40),
  -- Para avisar de los cambios (lo pone la base de datos).
  antes uuid,
  cambiado_por uuid,
  cambiado_en timestamptz not null default now(),
  avisado boolean not null default false,
  constraint horario_del_hogar foreign key (horario_id, hogar_id)
    references public.horarios_hijo (id, hogar_id) on delete cascade,
  constraint quien_del_hogar foreign key (miembro_id, hogar_id)
    references public.miembros (id, hogar_id) on delete set null (miembro_id),
  constraint un_trayecto unique (horario_id, fecha, momento),
  constraint una_sola_persona check (miembro_id is null or otra is null)
);
create index if not exists trayectos_hogar_fecha_idx on public.trayectos (hogar_id, fecha);

create or replace function public.apuntar_cambio_de_trayecto()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.miembro_id is not distinct from old.miembro_id and new.otra is not distinct from old.otra then
      return new;
    end if;
    -- «antes» = quién iba según lo último que se supo. Varios toques seguidos
    -- cuentan como un solo cambio.
    new.antes := case when old.avisado or old.cambiado_en < now() - interval '10 minutes' then old.miembro_id else old.antes end;
  else
    new.antes := null;
  end if;
  new.cambiado_por := auth.uid();
  new.cambiado_en := now();
  new.avisado := false;
  return new;
end;
$$;
revoke execute on function public.apuntar_cambio_de_trayecto() from public, anon, authenticated;

drop trigger if exists apuntar_cambio_de_trayecto on public.trayectos;
create trigger apuntar_cambio_de_trayecto
  before insert or update on public.trayectos
  for each row execute function public.apuntar_cambio_de_trayecto();

-- ---------------------------------------------------------------------
-- Permisos y reglas: solo lo de mi hogar
-- ---------------------------------------------------------------------

alter table public.horarios_hijo enable row level security;
alter table public.dias_sin_clase enable row level security;
alter table public.trayectos enable row level security;

revoke all on public.horarios_hijo, public.dias_sin_clase, public.trayectos from anon, authenticated;
grant select, delete on public.horarios_hijo, public.dias_sin_clase, public.trayectos to authenticated;
grant insert (hogar_id, hijo_id, tipo, nombre, dias, entra, sale, llevar_dias, recoger_dias, lugar, lleva, desde, hasta),
      update (tipo, nombre, dias, entra, sale, llevar_dias, recoger_dias, lugar, lleva, desde, hasta)
  on public.horarios_hijo to authenticated;
grant insert (hogar_id, hijo_id, horario_id, desde, hasta, motivo) on public.dias_sin_clase to authenticated;
grant insert (hogar_id, horario_id, fecha, momento, miembro_id, otra),
      update (hogar_id, horario_id, fecha, momento, miembro_id, otra)
  on public.trayectos to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['horarios_hijo', 'dias_sin_clase', 'trayectos'] loop
    execute format('drop policy if exists "Veo lo de mi hogar" on public.%I', t);
    execute format('drop policy if exists "Añado en mi hogar" on public.%I', t);
    execute format('drop policy if exists "Cambio lo de mi hogar" on public.%I', t);
    execute format('drop policy if exists "Borro lo de mi hogar" on public.%I', t);
    execute format(
      'create policy "Veo lo de mi hogar" on public.%I for select to authenticated
         using (hogar_id = (select public.mi_hogar_id()))', t);
    execute format(
      'create policy "Añado en mi hogar" on public.%I for insert to authenticated
         with check (hogar_id = (select public.mi_hogar_id()))', t);
    execute format(
      'create policy "Cambio lo de mi hogar" on public.%I for update to authenticated
         using (hogar_id = (select public.mi_hogar_id())) with check (hogar_id = (select public.mi_hogar_id()))', t);
    execute format(
      'create policy "Borro lo de mi hogar" on public.%I for delete to authenticated
         using (hogar_id = (select public.mi_hogar_id()))', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Lo que hay cada día, y quién va (interna: solo la usan los avisos)
-- ---------------------------------------------------------------------

-- Una fila por cosa y día: «llevar», «recoger» y «horario» (que ese día tiene
-- cole o actividad). «quien» es quien va de verdad, con la misma regla que la
-- app (src/lib/cole.ts): si solo queda una persona en casa, ella; si no, quien
-- se eligió, salvo que esté de viaje. Vacío y sin «otra» = sin decidir.
create or replace function public.trayectos_entre(primero date, ultimo date)
returns table (hogar_id uuid, horario_id uuid, dia date, momento text, hora time, hijo text, nombre text, lleva text, quien uuid, otra text)
language sql
stable
security definer
set search_path = ''
as $$
  select h.hogar_id, h.id, d.dia, m.momento,
         case m.momento when 'recoger' then h.sale else h.entra end,
         hi.nombre, h.nombre, h.lleva,
         case when m.momento = 'horario' or t.otra is not null then null
              when cardinality(casa.gente) = 1 then casa.gente[1]
              when t.miembro_id = any (casa.gente) then t.miembro_id end,
         t.otra
  from public.horarios_hijo h
  join public.hijos hi on hi.id = h.hijo_id
  cross join lateral (
    select g::date as dia, extract(isodow from g)::smallint as numero
    from generate_series(primero, ultimo, interval '1 day') g
  ) d
  cross join (values ('llevar'), ('recoger'), ('horario')) m (momento)
  cross join lateral (
    select array(
      select mi.id from public.miembros mi
      where mi.hogar_id = h.hogar_id
        and not exists (select 1 from public.viajes v where v.miembro_id = mi.id and d.dia between v.desde and v.hasta)
    ) as gente
  ) casa
  left join public.trayectos t on t.horario_id = h.id and t.fecha = d.dia and t.momento = m.momento
  where d.numero = any (case m.momento when 'llevar' then h.llevar_dias when 'recoger' then h.recoger_dias else h.dias end)
    and (h.desde is null or d.dia >= h.desde)
    and (h.hasta is null or d.dia <= h.hasta)
    and not exists (
      select 1 from public.dias_sin_clase s
      where s.hijo_id = h.hijo_id and (s.horario_id is null or s.horario_id = h.id)
        and d.dia between s.desde and s.hasta
    )
$$;
revoke execute on function public.trayectos_entre(date, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Avisar de un cambio de hoy (o de mañana, si ya estaba decidido)
-- ---------------------------------------------------------------------

-- Lo que «quien» acaba de cambiar y aún no se ha avisado. Lo apunta como
-- avisado antes de mandar nada: así nunca llega dos veces. Lo que ya pasó
-- (apuntar por la tarde quién fue por la mañana) no avisa.
create or replace function public.trayectos_por_avisar(quien uuid)
returns table (hogar_id uuid, de_hoy boolean, momento text, hora text, hijo text, nombre text, miembro_id uuid, otra text, antes uuid)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  mi_hogar uuid;
  ahora timestamp;
begin
  select m.hogar_id into mi_hogar from public.miembros m where m.user_id = quien for update;
  if mi_hogar is null then
    return;
  end if;
  ahora := now() at time zone public.zona_del_hogar(mi_hogar);
  return query
  with cambiados as (
    update public.trayectos t
    set avisado = true
    from public.trayectos_entre(ahora::date, ahora::date + 1) e
    where t.hogar_id = mi_hogar and e.hogar_id = mi_hogar
      and e.horario_id = t.horario_id and e.dia = t.fecha and e.momento = t.momento
      and not t.avisado
      and t.cambiado_por = trayectos_por_avisar.quien
      and t.cambiado_en > now() - interval '10 minutes'
      and t.miembro_id is distinct from t.antes
      and t.fecha + e.hora > ahora
      and (t.fecha = ahora::date or t.antes is not null)
    returning t.hogar_id, t.fecha = ahora::date as de_hoy, t.momento, e.hora, e.hijo, e.nombre, t.miembro_id, t.otra, t.antes, t.fecha
  )
  select c.hogar_id, c.de_hoy, c.momento, to_char(c.hora, 'FMHH24:MI'), c.hijo, c.nombre, c.miembro_id, c.otra, c.antes
  from cambiados c
  order by c.fecha, c.hora, c.hijo;
end;
$$;
revoke execute on function public.trayectos_por_avisar(uuid) from public, anon, authenticated;
grant execute on function public.trayectos_por_avisar(uuid) to service_role;

-- ---------------------------------------------------------------------
-- El aviso del día y el resumen del domingo: igual que antes y, además, 🎒
-- ---------------------------------------------------------------------

drop function if exists public.aviso_del_dia(date, boolean, uuid);
create or replace function public.aviso_del_dia(dia date, tarde boolean default false, solo_usuario uuid default null)
returns table (
  aviso_id uuid, endpoint text, p256dh text, auth text,
  tareas integer, rutinas text[], plantas text[], otras text[], sin_asignar integer, cole jsonb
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
  ),
  -- 🎒 Quién lleva y recoge hoy: lo suyo y lo que no se ha decidido. Y lo que
  -- cada hijo tiene que llevar. A quien está de viaje, no.
  trayectos as (
    select a.id as aviso, t.*, m.id as yo
    from moviles a
    join public.miembros m on m.user_id = a.user_id
    join public.trayectos_entre(aviso_del_dia.dia, aviso_del_dia.dia) t on t.hogar_id = m.hogar_id
    where not aviso_del_dia.tarde
      and not exists (
        select 1 from public.viajes v
        where v.miembro_id = m.id and aviso_del_dia.dia between v.desde and v.hasta
      )
  ),
  cole_por_movil as (
    select x.aviso, jsonb_agg(x.cosa order by x.hora, x.orden, x.cosa ->> 'hijo', x.cosa ->> 'nombre') as cole
    from (
      select t.aviso, t.hora, 1 as orden,
             jsonb_build_object('que', t.momento, 'hora', to_char(t.hora, 'FMHH24:MI'), 'hijo', t.hijo, 'nombre', t.nombre, 'mio', t.quien is not null) as cosa
      from trayectos t
      where t.momento <> 'horario' and t.otra is null and (t.quien = t.yo or t.quien is null)
      union all
      select t.aviso, t.hora, 0, jsonb_build_object('que', 'lleva', 'hijo', t.hijo, 'nombre', t.nombre, 'cosas', t.lleva)
      from trayectos t
      where t.momento = 'horario' and t.lleva is not null
    ) x
    group by x.aviso
  )
  select a.id, a.endpoint, a.p256dh, a.auth,
         coalesce(c.tareas, 0), coalesce(c.rutinas, '{}'), coalesce(c.plantas, '{}'),
         coalesce(d.otras, '{}'), coalesce(c.sin_asignar, 0), coalesce(k.cole, '[]')
  from moviles a
  left join por_movil c on c.aviso = a.id
  left join del_dia_por_movil d on d.aviso = a.id
  left join cole_por_movil k on k.aviso = a.id
  -- Solo si hay algo.
  where c.aviso is not null or d.aviso is not null or k.aviso is not null
$$;
revoke all on function public.aviso_del_dia(date, boolean, uuid) from public, anon, authenticated;
grant execute on function public.aviso_del_dia(date, boolean, uuid) to service_role;

drop function if exists public.resumen_de_la_semana(date, uuid, date);
create or replace function public.resumen_de_la_semana(lunes date, solo_usuario uuid DEFAULT NULL::uuid, hoy_es date DEFAULT NULL::date)
 RETURNS TABLE(aviso_id uuid, endpoint text, p256dh text, auth text, tareas integer, atrasadas integer, tuyas integer, planes integer, renovaciones integer, importe numeric, documentos integer, fuera text[], yo_fuera boolean, dias_sin_nadie integer, trayectos_tuyos integer, trayectos_sin_decidir integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 set search_path = ''
AS $function$
  with
  hoy as (
    select coalesce(hoy_es, (now() at time zone 'Europe/Madrid')::date) as dia
  ),
  dias as (
    -- Los días que cuentan: de hoy (si es antes) al domingo.
    select d::date as dia
    from generate_series(least(lunes, (select dia from hoy)), lunes + 6, interval '1 day') d
  ),
  fuera_dia as (
    -- Quién está de viaje cada uno de esos días.
    select distinct v.miembro_id, d.dia
    from public.viajes v
    join dias d on d.dia between v.desde and v.hasta
  ),
  sin_nadie as (
    -- Días en los que no queda nadie en casa, por hogar.
    select h.id as hogar_id, d.dia
    from public.hogares h
    cross join dias d
    where not exists (
      select 1 from public.miembros m
      where m.hogar_id = h.id
        and not exists (select 1 from fuera_dia f where f.miembro_id = m.id and f.dia = d.dia)
    )
  ),
  moviles as (
    select a.id, a.endpoint, a.p256dh, a.auth, a.user_id
    from public.avisos_push a
    where case
      when solo_usuario is null then a.ultimo_resumen is distinct from lunes
      else a.user_id = solo_usuario
    end
  ),
  personas as (
    select m.id, m.hogar_id
    from public.miembros m
    where m.user_id in (select user_id from moviles)
  ),
  pendientes as (
    -- Lo pendiente hasta el domingo de las personas que reciben el aviso,
    -- con el día que cuenta para saber quién lo cubre (su fecha, u hoy si
    -- ya pasó).
    select t.hogar_id, t.fecha_limite, t.responsable_id,
           greatest(t.fecha_limite, (select dia from hoy)) as dia
    from public.tareas t
    where not t.completada
      and t.fecha_limite <= lunes + 6
      and t.hogar_id in (select hogar_id from personas)
  ),
  renovaciones as (
    -- Cada seguro o suscripción, las veces que se renueva esa semana.
    select v.hogar_id, v.importe
    from public.vencimientos v
    cross join lateral (
      select case
        when v.frecuencia_meses is null then 0
        else ((extract(year from lunes)::int - extract(year from v.fecha_renovacion)::int) * 12
              + extract(month from lunes)::int - extract(month from v.fecha_renovacion)::int)
             / v.frecuencia_meses
      end as vueltas
    ) b
    cross join lateral generate_series(
      greatest(b.vueltas - 1, 0),
      case when v.frecuencia_meses is null then 0 else greatest(b.vueltas + 1, 0) end
    ) k
    where v.hogar_id in (select hogar_id from personas)
      and (v.fecha_renovacion + make_interval(months => k * coalesce(v.frecuencia_meses, 0)))::date
          between lunes and lunes + 6
  ),
  trayectos as (
    -- 🎒 Quién lleva y recoge esa semana.
    select t.hogar_id, t.quien, t.otra
    from public.trayectos_entre(lunes, lunes + 6) t
    where t.momento <> 'horario' and t.hogar_id in (select hogar_id from personas)
  ),
  cuentas as (
    select
      p.id as miembro_id,
      (select count(*) from pendientes t where t.hogar_id = p.hogar_id)::integer as tareas,
      (select count(*) from pendientes t
        where t.hogar_id = p.hogar_id and t.fecha_limite < (select dia from hoy))::integer as atrasadas,
      (select count(*) from pendientes t
        where t.hogar_id = p.hogar_id
          and case
            -- Lo tuyo, si estás en casa (o si no queda nadie en casa).
            when t.responsable_id = p.id then
              not exists (select 1 from fuera_dia f where f.miembro_id = p.id and f.dia = t.dia)
              or exists (select 1 from sin_nadie s where s.hogar_id = p.hogar_id and s.dia = t.dia)
            -- Lo de quien está de viaje, si tú te quedas.
            when t.responsable_id is not null then
              exists (select 1 from fuera_dia f where f.miembro_id = t.responsable_id and f.dia = t.dia)
              and not exists (select 1 from fuera_dia f where f.miembro_id = p.id and f.dia = t.dia)
            else false
          end)::integer as tuyas,
      (select count(*) from public.agenda_planes ap
        where ap.hogar_id = p.hogar_id and not ap.hecho
          and ap.fecha between lunes and lunes + 6)::integer as planes,
      (select count(*) from renovaciones r where r.hogar_id = p.hogar_id)::integer as renovaciones,
      (select coalesce(sum(r.importe), 0) from renovaciones r where r.hogar_id = p.hogar_id) as importe,
      (select count(*) from public.documentos d
        where d.hogar_id = p.hogar_id and d.caduca_el between lunes and lunes + 6)::integer as documentos,
      array(
        select m.nombre_visible from public.miembros m
        where m.hogar_id = p.hogar_id and m.id <> p.id
          and exists (select 1 from fuera_dia f where f.miembro_id = m.id and f.dia >= lunes)
        order by m.creado_en, m.id
      ) as fuera,
      exists (select 1 from fuera_dia f where f.miembro_id = p.id and f.dia >= lunes) as yo_fuera,
      (select count(*) from sin_nadie s where s.hogar_id = p.hogar_id and s.dia >= lunes)::integer as dias_sin_nadie,
      (select count(*) from trayectos t where t.hogar_id = p.hogar_id and t.quien = p.id)::integer as trayectos_tuyos,
      (select count(*) from trayectos t where t.hogar_id = p.hogar_id and t.quien is null and t.otra is null)::integer as trayectos_sin_decidir
    from personas p
  )
  select mv.id, mv.endpoint, mv.p256dh, mv.auth,
         c.tareas, c.atrasadas, c.tuyas, c.planes, c.renovaciones, c.importe, c.documentos,
         c.fuera, c.yo_fuera, c.dias_sin_nadie, c.trayectos_tuyos, c.trayectos_sin_decidir
  from moviles mv
  join public.miembros m on m.user_id = mv.user_id
  join cuentas c on c.miembro_id = m.id
$function$;
revoke execute on function public.resumen_de_la_semana(date, uuid, date) from public, anon, authenticated;
grant execute on function public.resumen_de_la_semana(date, uuid, date) to service_role;

commit;

-- Para que la app vea las tablas nuevas enseguida.
notify pgrst, 'reload schema';
