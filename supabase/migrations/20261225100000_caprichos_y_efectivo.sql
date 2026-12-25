-- =====================================================================
-- 🎈 Las huchas de caprichos (una de cada persona y la conjunta) y 💵 el
-- efectivo de cada una
--
-- Necesita que antes se haya ejecutado 20261224100000_dinero_simple.sql.
-- Cómo usarlo: Supabase → SQL Editor → New query → pega todo → Run.
-- Se ejecuta de una vez: si algo falla, no se aplica nada.
-- Se puede ejecutar varias veces: si ya estaba aplicado, no cambia nada.
-- No borra nada de lo que ya hubierais apuntado.
--
-- Qué hace:
--   * perfiles_dinero.porcentaje_caprichos: qué % de lo que gana cada mes
--     va a su hucha de caprichos (0 = nada).
--   * ingresos_mes.porcentaje_caprichos: el % con el que se hizo cada mes
--     (lo pone la base de datos), para que cambiarlo no toque lo de antes.
--   * correcciones_dinero sirve también para las huchas («caprichos», de una
--     persona, y «caprichos_comunes», de todas) y para el «efectivo».
--       - movimiento: se apuntó con «He gastado», «Entra» o «Sale» (si no,
--         es una corrección hecha en los ajustes).
--       - en_efectivo: el capricho se pagó en efectivo (baja también ahí).
--
-- Seguridad: no hay tablas nuevas. Las reglas RLS de siempre (cada hogar solo
-- ve y cambia lo suyo) valen igual para lo nuevo.
-- =====================================================================

begin;

do $$
begin
  if to_regclass('public.correcciones_dinero') is null then
    raise exception 'Falta un SQL anterior: ejecuta antes 20261224100000_dinero_simple.sql';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. El % de cada persona, y el que se usó cada mes
-- ---------------------------------------------------------------------

alter table public.perfiles_dinero add column if not exists porcentaje_caprichos smallint not null default 0
  check (porcentaje_caprichos between 0 and 100);
grant insert (porcentaje_caprichos), update (porcentaje_caprichos) on public.perfiles_dinero to authenticated;

-- (Sin permisos de escritura: lo pone la base de datos.)
alter table public.ingresos_mes add column if not exists porcentaje_caprichos smallint not null default 0
  check (porcentaje_caprichos between 0 and 100);

create or replace function public.reserva_del_ingreso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.porcentaje_reserva := 0;
  new.porcentaje_caprichos := 0;
  select case when extract(month from new.mes)::smallint = any (p.meses_verano) then p.porcentaje_reserva else 0 end, p.porcentaje_caprichos
  into new.porcentaje_reserva, new.porcentaje_caprichos
  from public.perfiles_dinero p
  where p.miembro_id = new.miembro_id and p.hogar_id = new.hogar_id;
  new.porcentaje_reserva := coalesce(new.porcentaje_reserva, 0);
  new.porcentaje_caprichos := coalesce(new.porcentaje_caprichos, 0);
  return new;
end;
$$;
revoke execute on function public.reserva_del_ingreso() from public, anon, authenticated;

create or replace function public.actualizar_reserva_del_mes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ingresos_mes i
  set porcentaje_reserva = case when extract(month from i.mes)::smallint = any (new.meses_verano) then new.porcentaje_reserva else 0 end,
      porcentaje_caprichos = new.porcentaje_caprichos
  where i.miembro_id = new.miembro_id and i.hogar_id = new.hogar_id and i.mes >= public.mes_de_las_cuentas();
  return null;
end;
$$;
revoke execute on function public.actualizar_reserva_del_mes() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Las huchas y el efectivo
-- ---------------------------------------------------------------------

alter table public.correcciones_dinero add column if not exists movimiento boolean not null default false;
alter table public.correcciones_dinero add column if not exists en_efectivo boolean not null default false;

alter table public.correcciones_dinero drop constraint if exists correcciones_dinero_que_check;
alter table public.correcciones_dinero add constraint correcciones_dinero_que_check
  check (que in ('colchon', 'ahorros', 'reserva', 'caprichos', 'caprichos_comunes', 'efectivo'));

-- El colchón y la hucha conjunta son de todas (sin persona); lo demás, de alguien.
alter table public.correcciones_dinero drop constraint if exists colchon_sin_persona;
alter table public.correcciones_dinero add constraint colchon_sin_persona
  check ((que in ('colchon', 'caprichos_comunes')) = (miembro_id is null));

-- Solo lo gastado de la hucha de una persona se puede pagar con su efectivo.
alter table public.correcciones_dinero drop constraint if exists en_efectivo_solo_caprichos;
alter table public.correcciones_dinero add constraint en_efectivo_solo_caprichos
  check (not en_efectivo or (que = 'caprichos' and importe < 0));

grant insert (movimiento, en_efectivo) on public.correcciones_dinero to authenticated;

commit;

-- Para que la app vea las columnas nuevas enseguida.
notify pgrst, 'reload schema';
