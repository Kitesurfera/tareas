-- =====================================================================
-- 🔔 Un aviso al móvil cuando quien os ayuda deja una nota
--
-- Necesita que antes se hayan ejecutado todos los SQL anteriores (como
-- mínimo, 20261227100000_encargos_con_fotos.sql).
-- Cómo usarlo: Supabase → SQL Editor → New query → pega todo → Run.
-- Se ejecuta de una vez: si algo falla, no se aplica nada.
-- Se puede ejecutar varias veces: si ya estaba aplicado, no cambia nada.
--
-- Qué hace:
--   * notas_encargo.avisada_en: cuándo se avisó de cada nota, para que
--     ninguna avise dos veces.
--   * notas_por_avisar: le da al servidor las notas que esa persona acaba
--     de dejar y las apunta como avisadas, todo a la vez.
--
-- Seguridad:
--   * notas_por_avisar solo la puede usar el servidor.
--   * Solo da las notas de los accesos de quien las ha escrito, de los
--     últimos 10 minutos. De las notas antiguas no se avisa.
--   * Como mucho 20 avisos al día por acceso, para que nadie pueda llenaros
--     el móvil de avisos (las demás notas se ven igual en la app).
-- =====================================================================

begin;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'notas_encargo' and column_name = 'foto_ruta'
  ) then
    raise exception 'Falta un SQL anterior: ejecuta antes 20261227100000_encargos_con_fotos.sql';
  end if;
end;
$$;

alter table public.notas_encargo add column if not exists avisada_en timestamptz;

create or replace function public.notas_por_avisar(quien uuid)
returns table (id uuid, hogar_id uuid, autora text, tarea_titulo text, texto text, con_foto boolean)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  -- De una en una por persona: así dos llamadas a la vez no se saltan el tope.
  perform 1 from public.accesos a where a.user_id = quien for update;
  return query
  with candidatas as (
    select n.id as nota,
           row_number() over (partition by n.acceso_id order by n.creado_en) + (
             select count(*) from public.notas_encargo v
             where v.acceso_id = n.acceso_id and v.avisada_en > now() - interval '1 day'
           ) as puesto
    from public.notas_encargo n
    join public.accesos a on a.id = n.acceso_id
    where a.user_id = quien
      and n.avisada_en is null
      and n.creado_en > now() - interval '10 minutes'
  )
  update public.notas_encargo n
  set avisada_en = now()
  from candidatas c
  where n.id = c.nota and c.puesto <= 20
  returning n.id, n.hogar_id, n.autora, n.tarea_titulo, n.texto, n.foto_ruta is not null;
end;
$$;

revoke all on function public.notas_por_avisar(uuid) from public, anon, authenticated;
grant execute on function public.notas_por_avisar(uuid) to service_role;

-- Que la app vea ya la función nueva.
notify pgrst, 'reload schema';

commit;
