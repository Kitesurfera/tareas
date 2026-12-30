-- 🌎 España y Argentina: cada casa, con la hora de su país.
--
-- Hasta ahora «hoy» era siempre el de España, y el dinero tenía límites
-- pensados en euros. Con esto:
--   · «hoy» (accesos temporales, regar, calendario, En equipo, cuentas del
--     mes) es el del país de cada hogar (hogares.pais);
--   · los importes pueden ser más grandes (en pesos, las cifras lo son).
-- En las casas de España no cambia nada. No borra ni cambia ningún dato.
-- Se puede ejecutar varias veces sin problema.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'hogares' and column_name = 'pais'
  ) then
    raise exception 'Antes tienes que ejecutar el SQL de los hijos (20261230100000_hijos.sql).';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- La hora de cada hogar
-- ---------------------------------------------------------------------

create or replace function public.zona_del_hogar(el_hogar uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select case h.pais when 'AR' then 'America/Argentina/Buenos_Aires' end from public.hogares h where h.id = el_hogar),
    'Europe/Madrid'
  )
$$;

create or replace function public.hoy_del_hogar(el_hogar uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone public.zona_del_hogar(el_hogar))::date
$$;

-- La de tu casa: sin decir cuál, para que nadie pregunte por la de otra.
create or replace function public.mi_zona()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public.zona_del_hogar(public.mi_hogar_id())
$$;

-- El mes de las cuentas de ahora (lo ganado el mes pasado).
create or replace function public.mes_de_las_cuentas(el_hogar uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (date_trunc('month', now() at time zone public.zona_del_hogar(el_hogar)) - interval '1 month')::date
$$;

revoke execute on function public.zona_del_hogar(uuid) from public, anon, authenticated;
revoke execute on function public.hoy_del_hogar(uuid) from public, anon, authenticated;
revoke execute on function public.mes_de_las_cuentas(uuid) from public, anon, authenticated;
revoke execute on function public.mi_zona() from public, anon;
grant execute on function public.mi_zona() to authenticated;

-- ---------------------------------------------------------------------
-- Las funciones de siempre, con el «hoy» de cada hogar (lo demás, igual)
-- ---------------------------------------------------------------------

-- El acceso temporal: vale con el día de la casa a la que se ayuda.
create or replace function public.aceptar_acceso(codigo_acceso text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 set search_path = ''
AS $function$
declare
  yo uuid := auth.uid();
  acceso public.accesos%rowtype;
begin
  if yo is null then
    raise exception 'Tienes que entrar con tu cuenta primero.';
  end if;
  select * into acceso from public.accesos a
  where a.codigo = upper(trim(codigo_acceso))
  for update;
  if not found then
    raise exception 'Ese enlace de acceso no existe o ya no vale.';
  end if;
  if acceso.hasta < public.hoy_del_hogar(acceso.hogar_id) then
    raise exception 'Ese acceso ya ha terminado.';
  end if;
  if acceso.hogar_id = public.mi_hogar_id() then
    raise exception 'Ya eres de este hogar: no necesitas acceso temporal.';
  end if;
  if acceso.user_id is not null and acceso.user_id <> yo then
    raise exception 'Este enlace ya lo está usando otra persona. Pide uno nuevo.';
  end if;
  if acceso.user_id is null then
    update public.accesos set user_id = yo, aceptado_en = now() where id = acceso.id;
    update public.accesos a
    set aceptado_nombre = left(nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')), ''), 60),
        aceptado_email = public.email_a_medias(u.email)
    from auth.users u
    where a.id = acceso.id and u.id = yo;
  end if;
  return acceso.id;
end;
$function$;

create or replace function public.completar_encargo(tarea_id uuid, hecha_el date DEFAULT NULL::date, nota text DEFAULT NULL::text, foto text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 set search_path = ''
AS $function$
declare
  hoy date;
  tarea public.tareas%rowtype;
  acceso public.accesos%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Tienes que entrar con tu cuenta primero.';
  end if;
  select * into tarea from public.tareas t where t.id = tarea_id;
  if found then
    hoy := public.hoy_del_hogar(tarea.hogar_id);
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
$function$;

create or replace function public.foto_de_mis_encargos(ruta text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 set search_path = ''
AS $function$
  select exists (
    select 1 from public.accesos a
    where a.user_id = auth.uid()
      and public.hoy_del_hogar(a.hogar_id) between a.desde and a.hasta
      and (
        starts_with(ruta, a.hogar_id || '/encargos/' || a.id || '/')
        or exists (
          select 1 from public.plantas p
          where p.hogar_id = a.hogar_id and p.foto_ruta = ruta
            and public.planta_encargada(a, p, public.hoy_del_hogar(a.hogar_id))
        )
        or exists (
          select 1 from public.mascotas m
          where m.hogar_id = a.hogar_id and m.foto_ruta = ruta
            and public.mascota_encargada(a, m, public.hoy_del_hogar(a.hogar_id))
        )
      )
  )
$function$;

create or replace function public.puedo_subir_a_mi_encargo(ruta text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 set search_path = ''
AS $function$
  select exists (
    select 1 from public.accesos a
    where a.user_id = auth.uid()
      and public.hoy_del_hogar(a.hogar_id) between a.desde and a.hasta
      and ruta ~ ('^' || a.hogar_id || '/encargos/' || a.id || '/[0-9a-f-]{36}\.jpg$')
      and (
        select count(*) from storage.objects o
        where o.bucket_id = 'mascotas'
          and starts_with(o.name, a.hogar_id || '/encargos/' || a.id || '/')
      ) < 60
  )
$function$;

create or replace function public.nota_para_el_hogar(acceso_id uuid, texto text, foto text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 set search_path = ''
AS $function$
declare
  acceso public.accesos%rowtype;
begin
  select * into acceso from public.accesos a
  where a.id = acceso_id and a.user_id = auth.uid()
    and public.hoy_del_hogar(a.hogar_id) between a.desde and a.hasta;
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
$function$;

create or replace function public.mis_encargos()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 set search_path = ''
AS $function$
  select coalesce(jsonb_agg(public.datos_del_encargo(a, public.hoy_del_hogar(a.hogar_id)) order by a.desde), '[]'::jsonb)
  from public.accesos a
  where a.user_id = auth.uid() and a.hasta >= public.hoy_del_hogar(a.hogar_id)
$function$;

create or replace function public.ver_como_quien_ayuda(el_acceso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 set search_path = ''
AS $function$
declare
  acceso public.accesos%rowtype;
begin
  select * into acceso from public.accesos a
  where a.id = el_acceso and a.hogar_id = public.mi_hogar_id();
  if not found then
    raise exception 'No encontramos ese acceso en tu hogar.';
  end if;
  return public.datos_del_encargo(acceso, greatest(public.hoy_del_hogar(acceso.hogar_id), acceso.desde));
end;
$function$;

-- (y dice de qué país es la casa: las estaciones de las plantas cambian)
create or replace function public.datos_del_encargo(a accesos, dia date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 set search_path = ''
AS $function$
  select jsonb_build_object(
    'id', a.id,
    'hogar_id', a.hogar_id,
    'hogar', h.nombre,
    'pais', h.pais,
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
$function$;

-- «La tierra aún está húmeda».
create or replace function public.esperar_cuidado(el_cuidado uuid, dias integer)
 RETURNS date
 LANGUAGE plpgsql
 SECURITY DEFINER
 set search_path = ''
AS $function$
declare
  nueva date := public.hoy_del_hogar(public.mi_hogar_id()) + esperar_cuidado.dias;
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
$function$;

-- El calendario del iPhone y Google Calendar.
create or replace function public.calendario_por_enlace(el_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 set search_path = ''
AS $function$
declare
  cal public.calendarios_externos%rowtype;
  yo public.miembros%rowtype;
  hoy date;
begin
  if el_token is null or el_token !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('estado', 'desconocido');
  end if;
  select * into cal from public.calendarios_externos where token = el_token;
  if not found then
    return jsonb_build_object('estado', 'desconocido');
  end if;
  select * into yo from public.miembros where id = cal.miembro_id and hogar_id = cal.hogar_id;
  if not found then
    return jsonb_build_object('estado', 'desconocido');
  end if;

  -- Para que la persona vea en Ajustes que su calendario se está usando.
  if cal.ultimo_uso is null or cal.ultimo_uso < now() - interval '10 minutes' then
    update public.calendarios_externos set ultimo_uso = now() where id = cal.id;
  end if;

  hoy := public.hoy_del_hogar(cal.hogar_id);
  if not cal.activo then
    return jsonb_build_object('estado', 'desactivado');
  end if;

  return jsonb_build_object(
    'estado', 'activo',
    'hoy', hoy,
    'pais', (select h.pais from public.hogares h where h.id = yo.hogar_id),
    'hogar', (select h.nombre from public.hogares h where h.id = yo.hogar_id),
    'tareas', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'titulo', t.titulo, 'fecha', t.fecha_limite) order by t.fecha_limite, t.creado_en)
      from public.tareas t
      where t.hogar_id = yo.hogar_id
        and not t.completada
        and t.fecha_limite is not null
        and t.fecha_limite <= hoy + 400
        and (t.responsable_id is null or t.responsable_id = yo.id)
    ), '[]'::jsonb),
    'planes', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'titulo', p.nombre, 'fecha', a.fecha) order by a.fecha)
      from public.agenda_planes a
      join public.planes p on p.id = a.plan_id
      where a.hogar_id = yo.hogar_id
        and not a.hecho
        and a.fecha between hoy - 1 and hoy + 400
    ), '[]'::jsonb)
  );
end;
$function$;

-- «En equipo»: los meses empiezan a medianoche en vuestra casa.
create or replace function public.resumen_carga_mental(desde date, hasta date)
 RETURNS TABLE(user_id uuid, tipo text, origen text, cuantas integer)
 LANGUAGE sql
 STABLE
 set search_path = ''
AS $function$
  select a.user_id, a.tipo, a.origen, count(*)::integer
  from public.actividad a
  where a.creado_en >= (desde::timestamp at time zone public.mi_zona())
    and a.creado_en < (hasta::timestamp at time zone public.mi_zona())
  group by a.user_id, a.tipo, a.origen
$function$;

create or replace function public.totales_del_hogar(desde date, hasta date)
 RETURNS TABLE(pensar integer, hacer integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 set search_path = ''
AS $function$
  select count(*) filter (where a.tipo = 'pensar')::integer,
         count(*) filter (where a.tipo = 'hacer')::integer
  from public.actividad a
  where a.hogar_id = public.mi_hogar_id()
    and a.creado_en >= (desde::timestamp at time zone public.mi_zona())
    and a.creado_en < (hasta::timestamp at time zone public.mi_zona())
$function$;

create or replace function public.agradecimientos(desde date, hasta date, cuantos integer DEFAULT 50)
 RETURNS TABLE(quien text, origen text, titulo text, creado_en timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 set search_path = ''
AS $function$
  select m.nombre_visible, a.origen, a.titulo, a.creado_en
  from public.actividad a
  join public.miembros m on m.user_id = a.user_id and m.hogar_id = a.hogar_id
  where a.hogar_id = public.mi_hogar_id()
    and a.user_id <> (select auth.uid())
    and a.tipo = 'pensar'
    and a.titulo is not null
    and a.creado_en >= (desde::timestamp at time zone public.mi_zona())
    and a.creado_en < (hasta::timestamp at time zone public.mi_zona())
  order by a.creado_en desc
  limit least(greatest(cuantos, 1), 200)
$function$;

-- Las cuentas del mes.
create or replace function public.actualizar_ajustes_del_mes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 set search_path = ''
AS $function$
begin
  update public.meses_dinero m
  set gasto_casa = coalesce(new.gasto_casa, 0), meses_colchon = new.meses_colchon, bolsa_comun = new.bolsa_comun
  where m.hogar_id = new.hogar_id and m.mes >= public.mes_de_las_cuentas(new.hogar_id);
  return null;
end;
$function$;

create or replace function public.actualizar_reserva_del_mes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 set search_path = ''
AS $function$
begin
  update public.ingresos_mes i
  set porcentaje_reserva = case when extract(month from i.mes)::smallint = any (new.meses_verano) then new.porcentaje_reserva else 0 end,
      porcentaje_caprichos = new.porcentaje_caprichos
  where i.miembro_id = new.miembro_id and i.hogar_id = new.hogar_id and i.mes >= public.mes_de_las_cuentas(new.hogar_id);
  return null;
end;
$function$;

drop function if exists public.mes_de_las_cuentas();

-- El resumen del domingo: el servidor dice qué día es en cada país
-- («hoy_es»; si no lo dice, el de España, como hasta ahora).
drop function if exists public.resumen_de_la_semana(date, uuid);
create or replace function public.resumen_de_la_semana(lunes date, solo_usuario uuid DEFAULT NULL::uuid, hoy_es date DEFAULT NULL::date)
 RETURNS TABLE(aviso_id uuid, endpoint text, p256dh text, auth text, tareas integer, atrasadas integer, tuyas integer, planes integer, renovaciones integer, importe numeric, documentos integer, fuera text[], yo_fuera boolean, dias_sin_nadie integer)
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
      (select count(*) from sin_nadie s where s.hogar_id = p.hogar_id and s.dia >= lunes)::integer as dias_sin_nadie
    from personas p
  )
  select mv.id, mv.endpoint, mv.p256dh, mv.auth,
         c.tareas, c.atrasadas, c.tuyas, c.planes, c.renovaciones, c.importe, c.documentos,
         c.fuera, c.yo_fuera, c.dias_sin_nadie
  from moviles mv
  join public.miembros m on m.user_id = mv.user_id
  join cuentas c on c.miembro_id = m.id
$function$;
revoke execute on function public.resumen_de_la_semana(date, uuid, date) from public, anon, authenticated;
grant execute on function public.resumen_de_la_semana(date, uuid, date) to service_role;

-- ---------------------------------------------------------------------
-- Importes más grandes (los pesos tienen más cifras que los euros)
-- ---------------------------------------------------------------------

do $$
declare
  fila record;
  vieja record;
begin
  for fila in
    select * from (values
      ('vencimientos', 'importe', 0::bigint, 99999999::bigint),
      ('deseos', 'precio', 0, 99999999),
      ('ideas_regalo', 'precio', 0, 99999999),
      ('ajustes_dinero', 'gasto_casa', 0, 99999999),
      ('ajustes_dinero', 'bolsa_comun', 0, 99999999),
      ('ingresos_mes', 'importe', 0, 999999999),
      ('correcciones_dinero', 'importe', -999999999, 999999999)
    ) as t (tabla, columna, desde, hasta)
  loop
    -- Fuera el límite de antes: la regla que solo habla de esa columna.
    for vieja in
      select c.conname from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attname = fila.columna
      where c.conrelid = ('public.' || fila.tabla)::regclass and c.contype = 'c' and c.conkey = array[a.attnum]
    loop
      execute format('alter table public.%I drop constraint %I', fila.tabla, vieja.conname);
    end loop;
    execute format(
      'alter table public.%I add constraint %I check (%I between %s and %s)',
      fila.tabla, fila.tabla || '_' || fila.columna || '_check', fila.columna, fila.desde, fila.hasta
    );
  end loop;
end;
$$;
