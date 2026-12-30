-- =====================================================================
-- 👧 Hijos (1 de 5): su ficha, su salud y sus tallas
--
-- Necesita que antes se hayan ejecutado todos los SQL anteriores (el último,
-- 20261228100000_aviso_de_notas.sql).
-- Cómo usarlo: Supabase → SQL Editor → New query → pega todo → Run.
-- Se ejecuta de una vez: si algo falla, no se aplica nada.
-- Se puede ejecutar varias veces: si ya estaba aplicado, no cambia nada.
--
-- Qué hace:
--   * hijos: su ficha (nombre, fecha de nacimiento, foto, alergias, pediatra,
--     tallas, notas y qué vacunas llevaba ya puestas).
--   * medidas_hijo: su peso y su altura, como mucho una vez al día.
--   * Las tareas pueden ser de un hijo (tipo «hijos») y decir qué son de su
--     salud: vacuna, revisión, cita o medicación. Lo que se repite puede tener
--     un último día («cada día hasta el viernes», para un antibiótico).
--   * Los documentos y la lista de la compra pueden ser para un hijo.
--   * Cada hogar dice en qué país está (España o Argentina): cambian las
--     vacunas y, poco a poco, el resto de la app. Los de ahora, España.
--   * Su cumpleaños se apunta solo en las fechas especiales (y se corrige o se
--     quita solo con su ficha).
--
-- Seguridad:
--   * Datos de menores: RLS en las dos tablas nuevas. Cada hogar solo ve,
--     crea, cambia y borra lo de SUS hijos.
--   * Claves compuestas (id + hogar_id): ni una tarea, ni una medida, ni un
--     documento, ni la compra pueden apuntar a un hijo de OTRO hogar.
--   * La foto, solo en la carpeta de su hogar del almacén privado.
--   * Quien ayuda con un acceso temporal NO ve nada de los hijos: el tipo
--     «hijos» no se puede encargar por ahora, ni ve sus fotos.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.notas_por_avisar(uuid)') is null then
    raise exception 'Antes hay que ejecutar el SQL «20261228100000_aviso_de_notas.sql».';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- El país de cada hogar
-- ---------------------------------------------------------------------

alter table public.hogares add column if not exists pais text not null default 'ES';
alter table public.hogares drop constraint if exists hogares_pais_check;
alter table public.hogares add constraint hogares_pais_check check (pais in ('ES', 'AR'));
grant update (pais) on public.hogares to authenticated;

-- Igual que antes, con el país (si no se dice, España).
drop function if exists public.crear_hogar(text, text);
create or replace function public.crear_hogar(nombre_hogar text, mi_nombre text, el_pais text default 'ES')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := auth.uid();
  nuevo_hogar uuid;
begin
  if yo is null then
    raise exception 'Tienes que entrar con tu cuenta primero.';
  end if;
  if exists (select 1 from public.miembros where user_id = yo) then
    raise exception 'Ya perteneces a un hogar.';
  end if;
  if char_length(trim(coalesce(nombre_hogar, ''))) not between 1 and 60 then
    raise exception 'Ponle un nombre a tu hogar (máximo 60 letras).';
  end if;
  if char_length(trim(coalesce(mi_nombre, ''))) not between 1 and 40 then
    raise exception 'Escribe tu nombre (máximo 40 letras).';
  end if;

  insert into public.hogares (nombre, pais)
  values (trim(nombre_hogar), case when el_pais = 'AR' then 'AR' else 'ES' end)
  returning id into nuevo_hogar;

  insert into public.miembros (hogar_id, user_id, nombre_visible, rol)
  values (nuevo_hogar, yo, trim(mi_nombre), 'admin');

  return nuevo_hogar;
end;
$$;
revoke execute on function public.crear_hogar(text, text, text) from public, anon;
grant execute on function public.crear_hogar(text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- La ficha de cada hijo
-- ---------------------------------------------------------------------

create table if not exists public.hijos (
  id uuid primary key default gen_random_uuid(),
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  nombre text not null check (char_length(trim(nombre)) between 1 and 40),
  -- Obligatoria: con la edad se decide qué se enseña. Puede ser futura
  -- (la fecha prevista, si está en camino).
  fecha_nacimiento date not null check (fecha_nacimiento between date '1980-01-01' and date '2100-01-01'),
  foto_ruta text,
  alergias text check (char_length(alergias) <= 500),
  pediatra text check (char_length(pediatra) <= 120),
  pediatra_telefono text check (char_length(pediatra_telefono) <= 30),
  talla_ropa text check (char_length(talla_ropa) <= 20),
  talla_zapato text check (char_length(talla_zapato) <= 20),
  -- Cuándo se cambiaron las tallas (lo pone la base de datos).
  tallas_el date,
  -- Las vacunas del calendario que ya llevaba puestas («es2m», «ar4m»…).
  vacunas text[] not null default '{}' check (cardinality(vacunas) <= 40 and char_length(array_to_string(vacunas, ',')) <= 600),
  notas text check (char_length(notas) <= 2000),
  creada_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  constraint hijos_id_hogar unique (id, hogar_id),
  constraint foto_de_hijo_en_su_hogar check (
    foto_ruta is null or foto_ruta ~ ('^' || hogar_id::text || '/[0-9a-f-]{36}\.jpg$')
  )
);

create index if not exists hijos_hogar_id_idx on public.hijos (hogar_id);

-- Peso y altura (al menos uno de los dos).
create table if not exists public.medidas_hijo (
  id uuid primary key default gen_random_uuid(),
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  hijo_id uuid not null,
  fecha date not null check (fecha > date '1980-01-01'),
  kg numeric(6, 3) check (kg > 0 and kg < 300),
  cm numeric(4, 1) check (cm between 20 and 250),
  creada_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  constraint hijo_del_hogar foreign key (hijo_id, hogar_id)
    references public.hijos (id, hogar_id) on delete cascade,
  constraint una_medida_por_dia unique (hijo_id, fecha),
  constraint algo_medido check (kg is not null or cm is not null)
);

create index if not exists medidas_hijo_hogar_id_idx on public.medidas_hijo (hogar_id);

alter table public.hijos enable row level security;
alter table public.medidas_hijo enable row level security;

revoke all on public.hijos, public.medidas_hijo from anon, authenticated;
grant select, delete on public.hijos, public.medidas_hijo to authenticated;
-- Solo estas columnas se pueden rellenar o cambiar desde la app.
grant insert (hogar_id, nombre, fecha_nacimiento, foto_ruta, alergias, pediatra, pediatra_telefono, talla_ropa, talla_zapato, vacunas, notas)
  on public.hijos to authenticated;
grant update (nombre, fecha_nacimiento, foto_ruta, alergias, pediatra, pediatra_telefono, talla_ropa, talla_zapato, vacunas, notas)
  on public.hijos to authenticated;
grant insert (hogar_id, hijo_id, fecha, kg, cm) on public.medidas_hijo to authenticated;
grant update (fecha, kg, cm) on public.medidas_hijo to authenticated;

-- Lo de mi hogar (las cuatro reglas de siempre).
do $$
declare
  t text;
begin
  foreach t in array array['hijos', 'medidas_hijo'] loop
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

-- El día en que cambian las tallas, para saber si son recientes.
create or replace function public.apuntar_dia_de_tallas()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.talla_ropa is null and new.talla_zapato is null then
    new.tallas_el := null;
  elsif tg_op = 'INSERT'
     or new.talla_ropa is distinct from old.talla_ropa
     or new.talla_zapato is distinct from old.talla_zapato then
    new.tallas_el := current_date;
  end if;
  return new;
end;
$$;
revoke execute on function public.apuntar_dia_de_tallas() from public, anon, authenticated;

drop trigger if exists apuntar_dia_de_tallas on public.hijos;
create trigger apuntar_dia_de_tallas
  before insert or update on public.hijos
  for each row execute function public.apuntar_dia_de_tallas();

-- ---------------------------------------------------------------------
-- Tareas de un hijo
-- ---------------------------------------------------------------------

alter table public.tareas add column if not exists hijo_id uuid;
-- Si es de su salud: vacuna, revisión, cita o medicación.
alter table public.tareas add column if not exists salud text;
-- Cuál del calendario de vacunas («es2m»), para saber si ya está puesta.
alter table public.tareas add column if not exists vacuna text;
-- El último día de lo que se repite (vacío = no acaba).
alter table public.tareas add column if not exists repetir_hasta date;

alter table public.tareas drop constraint if exists tareas_categoria_check;
alter table public.tareas add constraint tareas_categoria_check
  check (categoria in ('mascota', 'casa', 'plantas', 'coche', 'papeleo', 'hijos', 'otros'));

-- Lo de un hijo es siempre del tipo «hijos»: así no se cuela en un acceso
-- temporal dado para otro tipo de tareas.
alter table public.tareas drop constraint if exists de_un_hijo;
alter table public.tareas add constraint de_un_hijo check (hijo_id is null or categoria = 'hijos');
alter table public.tareas drop constraint if exists salud_de_un_hijo;
alter table public.tareas add constraint salud_de_un_hijo check (
  (salud is null or (hijo_id is not null and salud in ('vacuna', 'revision', 'cita', 'medicacion')))
  and (vacuna is null or (salud is not null and salud = 'vacuna' and vacuna ~ '^[a-z0-9]{1,12}$'))
);
alter table public.tareas drop constraint if exists repetir_hasta_bien;
alter table public.tareas add constraint repetir_hasta_bien check (repetir_hasta is null or repetir_cada is not null);

alter table public.tareas drop constraint if exists hijo_del_hogar;
alter table public.tareas add constraint hijo_del_hogar foreign key (hijo_id, hogar_id)
  references public.hijos (id, hogar_id) on delete cascade;

create index if not exists tareas_hijo_id_idx on public.tareas (hijo_id) where hijo_id is not null;

grant insert (hijo_id, salud, vacuna, repetir_hasta), update (hijo_id, salud, vacuna, repetir_hasta)
  on public.tareas to authenticated;

-- Igual que antes; además, si deja de repetirse, se quita el último día.
create or replace function public.ancla_de_repeticion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.repetir_cada is null then
    new.repetir_ancla := null;
    new.repetir_hasta := null;
  elsif tg_op = 'INSERT' then
    new.repetir_ancla := coalesce(new.repetir_ancla, new.fecha_limite);
  elsif new.fecha_limite is distinct from old.fecha_limite
     or new.repetir_cada is distinct from old.repetir_cada
     or new.repetir_unidad is distinct from old.repetir_unidad
     or new.repetir_desde is distinct from old.repetir_desde then
    new.repetir_ancla := new.fecha_limite;
  end if;
  return new;
end;
$$;
revoke execute on function public.ancla_de_repeticion() from public, anon, authenticated;

-- Igual que antes; además, la siguiente vez conserva de qué hijo es, y lo que
-- tiene un último día deja de repetirse después.
create or replace function public.cerrar_tarea(la_tarea uuid, hecha_el date, quien uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  tarea public.tareas%rowtype;
  vencimiento public.vencimientos%rowtype;
  rutina public.rutinas%rowtype;
  quien_la_hizo uuid;
  siguiente_responsable uuid;
  siguiente date;
  vueltas integer := 0;
begin
  select * into tarea from public.tareas t where t.id = la_tarea for update;

  if not found then
    raise exception 'No encontramos esa tarea en tu hogar.';
  end if;
  if tarea.completada then
    raise exception 'Esa tarea ya estaba hecha.';
  end if;
  -- +1 día de margen: la base de datos usa la hora UTC y en España ya
  -- puede ser «mañana».
  if hecha_el is null or hecha_el > current_date + 1 or hecha_el <= date '1980-01-01' then
    raise exception 'Elige una fecha que no sea futura.';
  end if;

  update public.tareas
  set completada = true, completada_por = quien, completada_en = now()
  where id = tarea.id;

  if tarea.tratamiento_id is not null then
    update public.tratamientos set fecha_ultima = hecha_el where id = tarea.tratamiento_id;
  end if;

  if tarea.cuidado_id is not null then
    update public.cuidados set fecha_ultima = hecha_el where id = tarea.cuidado_id;
  end if;

  if tarea.rutina_id is not null then
    select * into rutina from public.rutinas where id = tarea.rutina_id for update;
    siguiente_responsable := rutina.responsable_id;

    if rutina.turnos then
      -- Si la hace alguien de fuera del hogar (acceso temporal), no hay
      -- nadie aquí: el turno sigue como si la hubiera hecho a quien le tocaba.
      select m.id into quien_la_hizo
      from public.miembros m
      where m.user_id = quien and m.hogar_id = rutina.hogar_id;

      -- Las participantes (o todo el hogar) en orden de llegada. El turno
      -- pasa a quien va después de quien la ha hecho; si quien la ha hecho
      -- no participa, a quien va después de la persona a la que le tocaba.
      -- Tras la última, la primera.
      with orden as (
        select m.id,
               row_number() over (order by m.creado_en, m.id) as puesto,
               count(*) over () as total
        from public.miembros m
        where m.hogar_id = rutina.hogar_id
          and (rutina.participantes is null or m.id = any (rutina.participantes))
      )
      select coalesce(
        (select despues.id
           from orden actual
           join orden despues on despues.puesto = actual.puesto % actual.total + 1
          where actual.id = coalesce(
            (select id from orden where id = quien_la_hizo),
            rutina.responsable_id
          )),
        (select id from orden where puesto = 1)
      ) into siguiente_responsable;
    end if;

    update public.rutinas
    set fecha_ultima = hecha_el, responsable_id = siguiente_responsable
    where id = rutina.id;
  end if;

  if tarea.vencimiento_id is not null then
    select * into vencimiento from public.vencimientos where id = tarea.vencimiento_id for update;
    if vencimiento.frecuencia_meses is null then
      -- No se repite: apuntamos que este aviso ya está hecho.
      update public.vencimientos set revisado_para = vencimiento.fecha_renovacion
      where id = vencimiento.id;
    else
      -- Salta a la siguiente renovación que todavía no haya pasado.
      loop
        vueltas := vueltas + 1;
        siguiente := (vencimiento.fecha_renovacion
          + make_interval(months => vencimiento.frecuencia_meses * vueltas))::date;
        exit when siguiente > current_date;
      end loop;
      update public.vencimientos set fecha_renovacion = siguiente where id = vencimiento.id;
    end if;
  end if;

  -- Tarea a mano que se repite: la siguiente vez, igual que esta (y de quien
  -- la tenía, si esta vez la hizo otra persona por «Hoy no puedo»). Si tiene
  -- un último día («hasta el viernes», como un antibiótico), después ya no sale.
  if tarea.repetir_cada is not null and tarea.fecha_limite is not null then
    siguiente := public.siguiente_repeticion(tarea, hecha_el);
    if tarea.repetir_hasta is null or siguiente <= tarea.repetir_hasta then
      insert into public.tareas (
        hogar_id, titulo, descripcion, fecha_limite, responsable_id, categoria, mascota_id,
        hijo_id, salud, vacuna,
        creada_por, repetir_cada, repetir_unidad, repetir_desde, repetir_ancla, repetir_hasta, repetida_de
      )
      values (
        tarea.hogar_id, tarea.titulo, tarea.descripcion, siguiente,
        coalesce(tarea.prestada_de, tarea.responsable_id), tarea.categoria, tarea.mascota_id,
        tarea.hijo_id, tarea.salud, tarea.vacuna,
        tarea.creada_por, tarea.repetir_cada, tarea.repetir_unidad, tarea.repetir_desde,
        case when tarea.repetir_desde = 'fecha' then tarea.repetir_ancla end, tarea.repetir_hasta, tarea.id
      );
    end if;
  end if;
end;
$$;
revoke execute on function public.cerrar_tarea(uuid, date, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Documentos y compra para un hijo
-- ---------------------------------------------------------------------

alter table public.documentos add column if not exists hijo_id uuid;
alter table public.documentos drop constraint if exists hijo_del_hogar;
alter table public.documentos add constraint hijo_del_hogar foreign key (hijo_id, hogar_id)
  references public.hijos (id, hogar_id) on delete set null (hijo_id);
create index if not exists documentos_hijo_id_idx on public.documentos (hijo_id) where hijo_id is not null;
grant insert (hijo_id), update (hijo_id) on public.documentos to authenticated;

alter table public.lista_compra add column if not exists hijo_id uuid;
alter table public.lista_compra drop constraint if exists hijo_del_hogar;
alter table public.lista_compra add constraint hijo_del_hogar foreign key (hijo_id, hogar_id)
  references public.hijos (id, hogar_id) on delete set null (hijo_id);
create index if not exists lista_compra_hijo_id_idx on public.lista_compra (hijo_id) where hijo_id is not null;
grant insert (hijo_id) on public.lista_compra to authenticated;

-- ---------------------------------------------------------------------
-- Su cumpleaños, solo
-- ---------------------------------------------------------------------

alter table public.fechas_especiales add column if not exists hijo_id uuid;
alter table public.fechas_especiales drop constraint if exists hijo_del_hogar;
alter table public.fechas_especiales add constraint hijo_del_hogar foreign key (hijo_id, hogar_id)
  references public.hijos (id, hogar_id) on delete cascade;
create unique index if not exists un_cumple_por_hijo on public.fechas_especiales (hijo_id);

-- Ese cumpleaños solo se cambia desde su ficha.
drop policy if exists "El cumple de un hijo se cambia en su ficha" on public.fechas_especiales;
create policy "El cumple de un hijo se cambia en su ficha" on public.fechas_especiales
  as restrictive for update to authenticated using (hijo_id is null);
drop policy if exists "El cumple de un hijo se borra con su ficha" on public.fechas_especiales;
create policy "El cumple de un hijo se borra con su ficha" on public.fechas_especiales
  as restrictive for delete to authenticated using (hijo_id is null);

create or replace function public.apuntar_cumple_del_hijo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- creada_por vacío: no cuenta como «pensar» en «En equipo».
  insert into public.fechas_especiales (hogar_id, hijo_id, titulo, tipo, dia, mes, anio, creada_por)
  values (
    new.hogar_id, new.id, 'Cumple de ' || trim(new.nombre), 'cumpleanos',
    extract(day from new.fecha_nacimiento), extract(month from new.fecha_nacimiento), extract(year from new.fecha_nacimiento), null
  )
  on conflict (hijo_id) do update
    set titulo = excluded.titulo, dia = excluded.dia, mes = excluded.mes, anio = excluded.anio;
  return null;
end;
$$;
revoke execute on function public.apuntar_cumple_del_hijo() from public, anon, authenticated;

drop trigger if exists apuntar_cumple_del_hijo on public.hijos;
create trigger apuntar_cumple_del_hijo
  after insert or update of nombre, fecha_nacimiento on public.hijos
  for each row execute function public.apuntar_cumple_del_hijo();

commit;

-- Para que la app vea las tablas y columnas nuevas enseguida.
notify pgrst, 'reload schema';
