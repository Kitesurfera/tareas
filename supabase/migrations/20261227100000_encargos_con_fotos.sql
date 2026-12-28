-- =====================================================================
-- 🔑 Quien os ayuda ve mejor lo que tiene que hacer: fotos, sitios y guía
--
-- Necesita que antes se hayan ejecutado todos los SQL anteriores (como
-- mínimo, 20261122200000_plantas.sql y 20261203100000_libro_de_plantas.sql).
-- Cómo usarlo: Supabase → SQL Editor → New query → pega todo → Run.
-- Se ejecuta de una vez: si algo falla, no se aplica nada.
-- Se puede ejecutar varias veces: si ya estaba aplicado, no cambia nada.
--
-- Qué hace:
--   * mis_encargos da también, de cada planta y mascota de sus encargos, su
--     foto, sus cuidados y cuándo se regó por última vez.
--   * El almacén de fotos deja que quien ayuda vea SOLO las fotos de esas
--     plantas y mascotas, y solo mientras dura su acceso.
--   * guias_casa: la «📖 Guía de la casa» (dónde está la regadera, el
--     teléfono del veterinario…). La ve quien tenga un acceso activo.
--   * notas_encargo.foto_ruta: quien ayuda puede mandar una foto con su nota.
--   * ver_como_quien_ayuda: para que veáis su pantalla tal como le sale.
--
-- Seguridad:
--   * Quien ayuda sigue SIN ser del hogar y sin poder leer ninguna tabla.
--   * De las fotos: no ve las de plantas o mascotas que no se le han
--     encargado, ni las de otros hogares, ni nada antes o después de sus
--     fechas. No puede cambiar ni borrar ninguna.
--   * Solo puede subir fotos a la carpeta de SU acceso
--     («<hogar>/encargos/<acceso>/»), y como mucho 60.
--   * La guía solo la escribe y la cambia la gente del hogar.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.encargo_vigente(public.accesos, public.tareas, date)') is null
     or to_regclass('public.cuidados') is null then
    raise exception 'Falta un SQL anterior: ejecuta antes 20261122200000_plantas.sql';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'plantas' and column_name = 'foto_ruta'
  ) then
    raise exception 'Falta un SQL anterior: ejecuta antes 20261203100000_libro_de_plantas.sql';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 📖 Guía de la casa (una por hogar)
-- ---------------------------------------------------------------------

create table if not exists public.guias_casa (
  hogar_id uuid primary key default public.mi_hogar_id() references public.hogares (id) on delete cascade,
  texto text not null default '' check (char_length(texto) <= 4000)
);

alter table public.guias_casa enable row level security;
revoke all on public.guias_casa from anon, authenticated;
grant select on public.guias_casa to authenticated;
grant insert (hogar_id, texto), update (hogar_id, texto) on public.guias_casa to authenticated;

drop policy if exists "Veo la guía de mi hogar" on public.guias_casa;
drop policy if exists "Escribo la guía de mi hogar" on public.guias_casa;
drop policy if exists "Cambio la guía de mi hogar" on public.guias_casa;
create policy "Veo la guía de mi hogar"
  on public.guias_casa for select to authenticated
  using (hogar_id = (select public.mi_hogar_id()));
create policy "Escribo la guía de mi hogar"
  on public.guias_casa for insert to authenticated
  with check (hogar_id = (select public.mi_hogar_id()));
create policy "Cambio la guía de mi hogar"
  on public.guias_casa for update to authenticated
  using (hogar_id = (select public.mi_hogar_id()))
  with check (hogar_id = (select public.mi_hogar_id()));

-- ---------------------------------------------------------------------
-- 📷 Las notas pueden llevar una foto
-- ---------------------------------------------------------------------

alter table public.notas_encargo add column if not exists foto_ruta text;
alter table public.notas_encargo drop constraint if exists foto_de_nota_en_su_hogar;
alter table public.notas_encargo add constraint foto_de_nota_en_su_hogar check (
  foto_ruta is null
  or foto_ruta ~ ('^' || hogar_id::text || '/encargos/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$')
);

-- ---------------------------------------------------------------------
-- ¿Esta planta o mascota es de este encargo, ese día?
-- (Las usan mis_encargos y las reglas de las fotos: siempre lo mismo.)
-- ---------------------------------------------------------------------

create or replace function public.planta_encargada(acceso public.accesos, planta public.plantas, dia date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    planta.hogar_id = acceso.hogar_id
    and dia between acceso.desde and acceso.hasta
    and ('plantas' = any (acceso.categorias) or exists (
      select 1 from public.tareas t
      where t.planta_id = planta.id and not t.completada and public.encargo_vigente(acceso, t, dia)
    ) or exists (
      select 1 from public.cuidados c
      where c.planta_id = planta.id and c.id = any (acceso.cuidados)
    )),
    false
  )
$$;

create or replace function public.mascota_encargada(acceso public.accesos, mascota public.mascotas, dia date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    mascota.hogar_id = acceso.hogar_id
    and dia between acceso.desde and acceso.hasta
    and ('mascota' = any (acceso.categorias) or exists (
      select 1 from public.tareas t
      where t.mascota_id = mascota.id and not t.completada and public.encargo_vigente(acceso, t, dia)
    ) or exists (
      select 1 from public.tratamientos tr
      where tr.mascota_id = mascota.id and tr.id = any (acceso.tratamientos)
    )),
    false
  )
$$;

revoke all on function public.planta_encargada(public.accesos, public.plantas, date) from public, anon, authenticated;
revoke all on function public.mascota_encargada(public.accesos, public.mascotas, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Lo que ve quien ayuda
-- ---------------------------------------------------------------------

-- Pieza interna: todo lo de un acceso, tal como se ve ese día.
create or replace function public.datos_del_encargo(a public.accesos, dia date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id,
    'hogar_id', a.hogar_id,
    'hogar', h.nombre,
    'nombre', a.nombre,
    'desde', a.desde,
    'hasta', a.hasta,
    'activo', dia between a.desde and a.hasta,
    'guia', case when dia between a.desde and a.hasta then (
      select nullif(trim(g.texto), '') from public.guias_casa g where g.hogar_id = a.hogar_id
    ) end,
    'tareas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id,
               'titulo', t.titulo,
               'descripcion', t.descripcion,
               'fecha_limite', t.fecha_limite,
               'categoria', t.categoria,
               'mascota', ma.nombre,
               'mascota_id', ma.id,
               'planta', pl.nombre,
               'planta_id', pl.id,
               'cuidado', cu.tipo,
               'notas', coalesce(tr.notas, ru.notas, cu.notas)
             ) order by t.fecha_limite nulls last, t.creado_en)
      from public.tareas t
      left join public.mascotas ma on ma.id = t.mascota_id
      left join public.plantas pl on pl.id = t.planta_id
      left join public.tratamientos tr on tr.id = t.tratamiento_id
      left join public.rutinas ru on ru.id = t.rutina_id
      left join public.cuidados cu on cu.id = t.cuidado_id
      where t.hogar_id = a.hogar_id and not t.completada and public.encargo_vigente(a, t, dia)
    ), '[]'::jsonb),
    'mascotas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', ma.id,
               'nombre', ma.nombre,
               'especie', ma.especie,
               'raza', ma.raza,
               'fecha_nacimiento', ma.fecha_nacimiento,
               'foto_ruta', ma.foto_ruta,
               'notas', ma.notas
             ) order by ma.nombre)
      from public.mascotas ma
      where ma.hogar_id = a.hogar_id and public.mascota_encargada(a, ma, dia)
    ), '[]'::jsonb),
    'plantas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', pl.id,
               'nombre', pl.nombre,
               'tipo', pl.tipo,
               'ubicacion', pl.ubicacion,
               'foto_ruta', pl.foto_ruta,
               'ficha', pl.ficha,
               'ultimo_riego', (
                 select max(c.fecha_ultima) from public.cuidados c where c.planta_id = pl.id and c.tipo = 'riego'
               ),
               'notas', pl.notas
             ) order by pl.nombre)
      from public.plantas pl
      where pl.hogar_id = a.hogar_id and public.planta_encargada(a, pl, dia)
    ), '[]'::jsonb),
    'hechas', coalesce((
      select jsonb_agg(jsonb_build_object('titulo', t.titulo, 'completada_en', t.completada_en)
                       order by t.completada_en desc)
      from (
        select t.titulo, t.completada_en from public.tareas t
        where t.hogar_id = a.hogar_id and t.completada and t.completada_por = a.user_id
          and t.completada_en >= a.desde
        order by t.completada_en desc
        limit 20
      ) t
    ), '[]'::jsonb)
  )
  from public.hogares h
  where h.id = a.hogar_id
$$;

revoke all on function public.datos_del_encargo(public.accesos, date) from public, anon, authenticated;

create or replace function public.mis_encargos()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(public.datos_del_encargo(a, public.hoy_en_espana()) order by a.desde), '[]'::jsonb)
  from public.accesos a
  where a.user_id = auth.uid() and a.hasta >= public.hoy_en_espana()
$$;

revoke all on function public.mis_encargos() from public, anon;
grant execute on function public.mis_encargos() to authenticated;

-- 👀 La gente del hogar ve la pantalla de quien ayuda, tal como le sale (si
-- aún no ha empezado, como la verá el primer día). Solo accesos de tu hogar.
create or replace function public.ver_como_quien_ayuda(el_acceso uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  acceso public.accesos%rowtype;
begin
  select * into acceso from public.accesos a
  where a.id = el_acceso and a.hogar_id = public.mi_hogar_id();
  if not found then
    raise exception 'No encontramos ese acceso en tu hogar.';
  end if;
  return public.datos_del_encargo(acceso, greatest(public.hoy_en_espana(), acceso.desde));
end;
$$;

revoke all on function public.ver_como_quien_ayuda(uuid) from public, anon;
grant execute on function public.ver_como_quien_ayuda(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Marcar como hecha y dejar notas, ahora también con foto
-- (Se quitan las de antes para que no haya dos con el mismo nombre. La app
-- antigua sigue funcionando: la foto es opcional.)
-- ---------------------------------------------------------------------

drop function if exists public.completar_encargo(uuid, date, text);
create or replace function public.completar_encargo(
  tarea_id uuid, hecha_el date default null, nota text default null, foto text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  hoy date := public.hoy_en_espana();
  tarea public.tareas%rowtype;
  acceso public.accesos%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Tienes que entrar con tu cuenta primero.';
  end if;
  select * into tarea from public.tareas t where t.id = tarea_id;
  if found then
    select * into acceso from public.accesos a
    where a.user_id = auth.uid() and public.encargo_vigente(a, tarea, hoy)
    -- Si tiene varios accesos, el de la carpeta de la foto.
    order by coalesce(completar_encargo.foto like '%/encargos/' || a.id::text || '/%', false) desc
    limit 1;
  end if;
  if tarea.id is null or acceso.id is null then
    raise exception 'No encontramos esa tarea entre tus encargos.';
  end if;
  if char_length(trim(coalesce(nota, ''))) > 500 then
    raise exception 'La nota es demasiado larga (como mucho 500 letras).';
  end if;
  if foto is not null and foto !~ ('^' || acceso.hogar_id || '/encargos/' || acceso.id || '/[0-9a-f-]{36}\.jpg$') then
    raise exception 'Esa foto no es de este encargo.';
  end if;

  perform public.cerrar_tarea(tarea.id, coalesce(hecha_el, hoy), auth.uid());

  if nullif(trim(nota), '') is not null or foto is not null then
    insert into public.notas_encargo (hogar_id, acceso_id, autora, tarea_titulo, texto, foto_ruta)
    values (acceso.hogar_id, acceso.id, acceso.nombre, tarea.titulo, coalesce(nullif(trim(nota), ''), '📷 Foto'), foto);
  end if;
end;
$$;

drop function if exists public.nota_para_el_hogar(uuid, text);
create or replace function public.nota_para_el_hogar(acceso_id uuid, texto text, foto text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  acceso public.accesos%rowtype;
begin
  select * into acceso from public.accesos a
  where a.id = acceso_id and a.user_id = auth.uid()
    and public.hoy_en_espana() between a.desde and a.hasta;
  if not found then
    raise exception 'No encontramos ese encargo, o ya ha terminado.';
  end if;
  if foto is not null and foto !~ ('^' || acceso.hogar_id || '/encargos/' || acceso.id || '/[0-9a-f-]{36}\.jpg$') then
    raise exception 'Esa foto no es de este encargo.';
  end if;
  if char_length(trim(coalesce(texto, ''))) > 500 or (foto is null and trim(coalesce(texto, '')) = '') then
    raise exception 'Escribe una nota (como mucho 500 letras).';
  end if;
  insert into public.notas_encargo (hogar_id, acceso_id, autora, texto, foto_ruta)
  values (acceso.hogar_id, acceso.id, acceso.nombre, coalesce(nullif(trim(texto), ''), '📷 Foto'), foto);
end;
$$;

revoke all on function public.completar_encargo(uuid, date, text, text) from public, anon;
revoke all on function public.nota_para_el_hogar(uuid, text, text) from public, anon;
grant execute on function public.completar_encargo(uuid, date, text, text) to authenticated;
grant execute on function public.nota_para_el_hogar(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Las fotos en el almacén privado
-- ---------------------------------------------------------------------

-- ¿Puede quien pregunta ver esta foto por un acceso suyo activo? Solo las de
-- las plantas y mascotas de sus encargos, y las que ha mandado con sus notas.
create or replace function public.foto_de_mis_encargos(ruta text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.accesos a
    where a.user_id = auth.uid()
      and public.hoy_en_espana() between a.desde and a.hasta
      and (
        starts_with(ruta, a.hogar_id || '/encargos/' || a.id || '/')
        or exists (
          select 1 from public.plantas p
          where p.hogar_id = a.hogar_id and p.foto_ruta = ruta
            and public.planta_encargada(a, p, public.hoy_en_espana())
        )
        or exists (
          select 1 from public.mascotas m
          where m.hogar_id = a.hogar_id and m.foto_ruta = ruta
            and public.mascota_encargada(a, m, public.hoy_en_espana())
        )
      )
  )
$$;

-- ¿Puede subir ahí una foto para una nota? Solo a la carpeta de su acceso
-- activo, con el nombre que pone la app, y como mucho 60 por acceso.
create or replace function public.puedo_subir_a_mi_encargo(ruta text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.accesos a
    where a.user_id = auth.uid()
      and public.hoy_en_espana() between a.desde and a.hasta
      and ruta ~ ('^' || a.hogar_id || '/encargos/' || a.id || '/[0-9a-f-]{36}\.jpg$')
      and (
        select count(*) from storage.objects o
        where o.bucket_id = 'mascotas'
          and starts_with(o.name, a.hogar_id || '/encargos/' || a.id || '/')
      ) < 60
  )
$$;

revoke all on function public.foto_de_mis_encargos(text) from public, anon;
revoke all on function public.puedo_subir_a_mi_encargo(text) from public, anon;
grant execute on function public.foto_de_mis_encargos(text) to authenticated;
grant execute on function public.puedo_subir_a_mi_encargo(text) to authenticated;

drop policy if exists "Veo las fotos de mis encargos" on storage.objects;
drop policy if exists "Mando fotos desde mis encargos" on storage.objects;
create policy "Veo las fotos de mis encargos"
  on storage.objects for select to authenticated
  using (bucket_id = 'mascotas' and public.foto_de_mis_encargos(name));
create policy "Mando fotos desde mis encargos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'mascotas' and public.puedo_subir_a_mi_encargo(name));

-- Que la app vea ya las funciones nuevas.
notify pgrst, 'reload schema';

commit;
