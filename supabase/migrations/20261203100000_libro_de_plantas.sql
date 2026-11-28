-- =====================================================================
-- 📖 Libro de las plantas: foto de cada planta y su ficha de cuidados
--
-- Necesita que antes se hayan ejecutado todos los SQL anteriores (como
-- mínimo, 20261122200000_plantas.sql y 20261123120000_usos_ia.sql).
-- Cómo usarlo: Supabase → SQL Editor → New query → pega todo → Run.
-- Se ejecuta de una vez: si algo falla, no se aplica nada.
-- Se puede ejecutar varias veces: si ya estaba aplicado, no cambia nada.
--
-- Qué hace:
--   * plantas.foto_ruta: la foto de la planta. Va al mismo almacén privado
--     que las fotos de la mascota (carpeta = id del hogar), así que no hace
--     falta ninguna regla nueva en el almacén.
--   * plantas.ficha: los cuidados que ha buscado la IA para las plantas que
--     no están en el libro de la app (luz, riego en cada estación…). Se
--     guarda para no tener que preguntarlo cada vez.
--   * usos_ia: también cuenta cada vez que se le pide a la IA la ficha de
--     una planta (tipo «planta»), para ponerle un límite al día.
--
-- Seguridad: igual que antes. Cada hogar solo ve y cambia sus plantas (las
-- reglas RLS de siempre). La foto tiene que estar en la carpeta de SU
-- hogar, y la ficha no puede ser enorme.
-- =====================================================================

begin;

do $$
begin
  if to_regclass('public.plantas') is null then
    raise exception 'Falta un SQL anterior: ejecuta antes 20261122200000_plantas.sql';
  end if;
  if to_regclass('public.usos_ia') is null then
    raise exception 'Falta un SQL anterior: ejecuta antes 20261123120000_usos_ia.sql';
  end if;
end;
$$;

alter table public.plantas add column if not exists foto_ruta text;
alter table public.plantas add column if not exists ficha jsonb;

-- La foto, siempre en la carpeta del hogar y con el nombre que pone la app
-- («<id-del-hogar>/<id-al-azar>.jpg»).
alter table public.plantas drop constraint if exists foto_de_planta_en_su_hogar;
alter table public.plantas add constraint foto_de_planta_en_su_hogar check (
  foto_ruta is null or foto_ruta ~ ('^' || hogar_id::text || '/[0-9a-f-]{36}\.jpg$')
);

-- La ficha: un objeto JSON pequeño (la app la comprueba al leerla).
alter table public.plantas drop constraint if exists ficha_pequena;
alter table public.plantas add constraint ficha_pequena check (
  ficha is null or (jsonb_typeof(ficha) = 'object' and length(ficha::text) <= 6000)
);

-- Desde la app se puede poner la foto al crear la planta, y cambiar la
-- foto y la ficha después (además de lo de siempre).
grant insert (foto_ruta) on public.plantas to authenticated;
grant update (foto_ruta, ficha) on public.plantas to authenticated;

-- La IA: un tipo de uso más.
alter table public.usos_ia drop constraint if exists usos_ia_tipo_check;
alter table public.usos_ia add constraint usos_ia_tipo_check
  check (tipo in ('tarea', 'ver', 'cabeza', 'plantilla', 'voz', 'planta'));

commit;
