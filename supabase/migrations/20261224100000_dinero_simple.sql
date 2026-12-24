-- =====================================================================
-- 💶 Dinero más sencillo: 5 minutos el día 1 de cada mes
--
-- Necesita que antes se haya ejecutado 20261216100000_dinero.sql.
-- Cómo usarlo: Supabase → SQL Editor → New query → pega todo → Run.
-- Se ejecuta de una vez: si algo falla, no se aplica nada.
-- Se puede ejecutar varias veces: si ya estaba aplicado, no cambia nada.
-- No borra nada de lo que ya hubierais apuntado.
--
-- Qué hace:
--   * ajustes_dinero.gasto_casa: lo que cuesta la casa al mes, en UN número.
--   * perfiles_dinero.porcentaje_reserva: qué parte de lo que gana en sus
--     meses de verano aparta cada persona para el invierno (0 = nada).
--   * ingresos_mes: lo único que se apunta. Un número por persona y mes:
--     lo que ganó en limpio.
--   * meses_dinero: con qué ajustes se hicieron las cuentas de cada mes. La
--     rellena sola la base de datos, para que subir el gasto de casa en mayo
--     no cambie las cuentas de enero.
--   * correcciones_dinero: cuando alguien pone lo que hay de verdad en el
--     colchón, los ahorros o la reserva, la diferencia con lo calculado.
--   * El aviso del día 1 («Toca hacer las cuentas»): aviso_de_las_cuentas
--     prepara a qué móviles les toca, y avisos_push.ultimo_aviso_dinero
--     evita mandarlo dos veces.
--
-- Seguridad:
--   * RLS en las tres tablas nuevas: cada hogar solo ve y cambia lo suyo.
--   * La persona de cada fila tiene que ser del MISMO hogar (claves
--     compuestas con miembros). Si alguien sale del hogar, se borra lo suyo.
--   * meses_dinero no se puede escribir desde la app, solo leer.
--   * aviso_de_las_cuentas solo la puede usar el servidor.
-- =====================================================================

begin;

do $$
begin
  if to_regclass('public.ajustes_dinero') is null then
    raise exception 'Falta un SQL anterior: ejecuta antes 20261216100000_dinero.sql';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. Los ajustes nuevos
-- ---------------------------------------------------------------------

-- Vacío = todavía no habéis empezado las cuentas sencillas.
alter table public.ajustes_dinero add column if not exists gasto_casa numeric(10, 2)
  check (gasto_casa is null or gasto_casa between 0 and 1000000);
grant insert (gasto_casa), update (gasto_casa) on public.ajustes_dinero to authenticated;

alter table public.perfiles_dinero add column if not exists porcentaje_reserva smallint not null default 0
  check (porcentaje_reserva between 0 and 100);
grant insert (porcentaje_reserva), update (porcentaje_reserva) on public.perfiles_dinero to authenticated;

-- ---------------------------------------------------------------------
-- 2. Lo que ganó cada persona cada mes (un número)
-- ---------------------------------------------------------------------

create table if not exists public.ingresos_mes (
  miembro_id uuid not null,
  -- El mes en que se ganó (día 1). Con él se paga la casa del mes siguiente.
  mes date not null check (mes between date '2000-01-01' and date '2100-01-01' and extract(day from mes) = 1),
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  importe numeric(12, 2) not null check (importe between 0 and 10000000),
  -- Lo que se aparta para el invierno (lo pone la base de datos según su
  -- perfil; 0 fuera de sus meses de verano).
  porcentaje_reserva smallint not null default 0 check (porcentaje_reserva between 0 and 100),
  creado_en timestamptz not null default now(),
  primary key (miembro_id, mes),
  constraint ingreso_de_alguien_del_hogar foreign key (miembro_id, hogar_id)
    references public.miembros (id, hogar_id) on delete cascade
);

create index if not exists ingresos_mes_hogar_idx on public.ingresos_mes (hogar_id, mes);

-- ---------------------------------------------------------------------
-- 3. Los ajustes con los que se hizo cada mes
-- ---------------------------------------------------------------------

create table if not exists public.meses_dinero (
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  mes date not null,
  gasto_casa numeric(10, 2) not null,
  meses_colchon numeric(4, 1) not null,
  bolsa_comun numeric(10, 2) not null,
  primary key (hogar_id, mes)
);

-- ---------------------------------------------------------------------
-- 4. «Hoy hay esto de verdad»: la diferencia con lo calculado
-- ---------------------------------------------------------------------

create table if not exists public.correcciones_dinero (
  id uuid primary key default gen_random_uuid(),
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  que text not null check (que in ('colchon', 'ahorros', 'reserva')),
  -- El colchón es de las dos (sin persona); lo demás, de alguien.
  miembro_id uuid,
  mes date not null check (mes between date '2000-01-01' and date '2100-01-01' and extract(day from mes) = 1),
  -- ¿Se puso antes de hacer las cuentas de ese mes?
  antes boolean not null default false,
  importe numeric(12, 2) not null check (importe between -10000000 and 10000000),
  creado_en timestamptz not null default now(),
  constraint colchon_sin_persona check ((que = 'colchon') = (miembro_id is null)),
  constraint correccion_de_alguien_del_hogar foreign key (miembro_id, hogar_id)
    references public.miembros (id, hogar_id) on delete cascade
);

create index if not exists correcciones_dinero_hogar_idx on public.correcciones_dinero (hogar_id, mes);

-- ---------------------------------------------------------------------
-- 5. Lo que hace sola la base de datos
-- ---------------------------------------------------------------------

-- Las cuentas que tocan ahora son las de lo ganado el mes pasado (hora de España).
create or replace function public.mes_de_las_cuentas()
returns date
language sql
stable
set search_path = ''
as $$
  select (date_trunc('month', now() at time zone 'Europe/Madrid') - interval '1 month')::date
$$;
revoke execute on function public.mes_de_las_cuentas() from public, anon, authenticated;

-- Al apuntar un ingreso: cuánto se aparta para el invierno…
create or replace function public.reserva_del_ingreso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.porcentaje_reserva := coalesce((
    select p.porcentaje_reserva from public.perfiles_dinero p
    where p.miembro_id = new.miembro_id and p.hogar_id = new.hogar_id
      and extract(month from new.mes)::smallint = any (p.meses_verano)
  ), 0);
  return new;
end;
$$;
revoke execute on function public.reserva_del_ingreso() from public, anon, authenticated;

drop trigger if exists reserva_del_ingreso on public.ingresos_mes;
create trigger reserva_del_ingreso before insert on public.ingresos_mes
  for each row execute function public.reserva_del_ingreso();

-- …y con qué ajustes se hacen las cuentas de ese mes.
create or replace function public.guardar_ajustes_del_mes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.meses_dinero (hogar_id, mes, gasto_casa, meses_colchon, bolsa_comun)
  select a.hogar_id, new.mes, coalesce(a.gasto_casa, 0), a.meses_colchon, a.bolsa_comun
  from public.ajustes_dinero a where a.hogar_id = new.hogar_id
  on conflict (hogar_id, mes) do nothing;
  return null;
end;
$$;
revoke execute on function public.guardar_ajustes_del_mes() from public, anon, authenticated;

drop trigger if exists guardar_ajustes_del_mes on public.ingresos_mes;
create trigger guardar_ajustes_del_mes after insert on public.ingresos_mes
  for each row execute function public.guardar_ajustes_del_mes();

-- Si se cambian los ajustes, cambian las cuentas de ahora, no las de antes.
create or replace function public.actualizar_ajustes_del_mes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.meses_dinero m
  set gasto_casa = coalesce(new.gasto_casa, 0), meses_colchon = new.meses_colchon, bolsa_comun = new.bolsa_comun
  where m.hogar_id = new.hogar_id and m.mes >= public.mes_de_las_cuentas();
  return null;
end;
$$;
revoke execute on function public.actualizar_ajustes_del_mes() from public, anon, authenticated;

drop trigger if exists actualizar_ajustes_del_mes on public.ajustes_dinero;
create trigger actualizar_ajustes_del_mes after update on public.ajustes_dinero
  for each row execute function public.actualizar_ajustes_del_mes();

create or replace function public.actualizar_reserva_del_mes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ingresos_mes i
  set porcentaje_reserva = case when extract(month from i.mes)::smallint = any (new.meses_verano) then new.porcentaje_reserva else 0 end
  where i.miembro_id = new.miembro_id and i.hogar_id = new.hogar_id and i.mes >= public.mes_de_las_cuentas();
  return null;
end;
$$;
revoke execute on function public.actualizar_reserva_del_mes() from public, anon, authenticated;

drop trigger if exists actualizar_reserva_del_mes on public.perfiles_dinero;
create trigger actualizar_reserva_del_mes after insert or update on public.perfiles_dinero
  for each row execute function public.actualizar_reserva_del_mes();

-- ---------------------------------------------------------------------
-- 6. Seguridad: RLS y permisos (todo, solo de tu hogar)
-- ---------------------------------------------------------------------

alter table public.ingresos_mes enable row level security;
alter table public.meses_dinero enable row level security;
alter table public.correcciones_dinero enable row level security;

revoke all on public.ingresos_mes, public.meses_dinero, public.correcciones_dinero from anon, authenticated;
grant select on public.ingresos_mes, public.meses_dinero, public.correcciones_dinero to authenticated;
grant insert (miembro_id, mes, hogar_id, importe), update (importe), delete on public.ingresos_mes to authenticated;
grant insert (hogar_id, que, miembro_id, mes, antes, importe), delete on public.correcciones_dinero to authenticated;

do $$
declare
  tabla text;
begin
  foreach tabla in array array['ingresos_mes', 'meses_dinero', 'correcciones_dinero']
  loop
    execute format('drop policy if exists "Veo lo de mi hogar" on public.%I', tabla);
    execute format('create policy "Veo lo de mi hogar" on public.%I for select to authenticated using (hogar_id = (select public.mi_hogar_id()))', tabla);
  end loop;
  foreach tabla in array array['ingresos_mes', 'correcciones_dinero']
  loop
    execute format('drop policy if exists "Añado en mi hogar" on public.%I', tabla);
    execute format('drop policy if exists "Borro lo de mi hogar" on public.%I', tabla);
    execute format('create policy "Añado en mi hogar" on public.%I for insert to authenticated with check (hogar_id = (select public.mi_hogar_id()))', tabla);
    execute format('create policy "Borro lo de mi hogar" on public.%I for delete to authenticated using (hogar_id = (select public.mi_hogar_id()))', tabla);
  end loop;
end;
$$;

drop policy if exists "Cambio lo de mi hogar" on public.ingresos_mes;
create policy "Cambio lo de mi hogar" on public.ingresos_mes for update to authenticated
  using (hogar_id = (select public.mi_hogar_id())) with check (hogar_id = (select public.mi_hogar_id()));

-- ---------------------------------------------------------------------
-- 7. El aviso del día 1
-- ---------------------------------------------------------------------

alter table public.avisos_push add column if not exists ultimo_aviso_dinero date;
grant update (ultimo_aviso_dinero) on public.avisos_push to service_role;

-- Los móviles a los que les toca el aviso: gente de un hogar que lleva las
-- cuentas y que aún no ha puesto lo que ganó el mes pasado. Fuera del día 1,
-- nadie. (La hora y las pausas las mira el servidor.)
create or replace function public.aviso_de_las_cuentas(dia date)
returns table (aviso_id uuid, endpoint text, p256dh text, auth text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.endpoint, a.p256dh, a.auth
  from public.avisos_push a
  join public.miembros m on m.user_id = a.user_id
  join public.ajustes_dinero d on d.hogar_id = m.hogar_id
  where extract(day from aviso_de_las_cuentas.dia) = 1
    and a.ultimo_aviso_dinero is distinct from aviso_de_las_cuentas.dia
    and not exists (
      select 1 from public.ingresos_mes i
      where i.miembro_id = m.id and i.mes = (aviso_de_las_cuentas.dia - interval '1 month')::date
    )
$$;
revoke execute on function public.aviso_de_las_cuentas(date) from public, anon, authenticated;
grant execute on function public.aviso_de_las_cuentas(date) to service_role;

commit;
