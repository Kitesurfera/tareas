-- =====================================================================
-- 🛂 Guardar la cartilla de la mascota (el PDF) en su ficha
--
-- Necesita que antes se haya ejecutado 20261123160000_documentos.sql.
-- Cómo usarlo: Supabase → SQL Editor → New query → pega todo → Run.
-- Se ejecuta de una vez: si algo falla, no se aplica nada.
-- Se puede ejecutar varias veces: si ya estaba aplicado, no cambia nada.
--
-- Qué hace: un documento puede ser de una mascota (documentos.mascota_id).
-- El PDF va al almacén privado «documentos», como los demás documentos.
--
-- Seguridad: la mascota tiene que ser del MISMO hogar que el documento
-- (clave compuesta). Las reglas RLS de los documentos no cambian: cada hogar
-- solo ve los suyos. Si se borra la mascota, el documento se queda (sin ella).
-- =====================================================================

begin;

do $$
begin
  if to_regclass('public.documentos') is null then
    raise exception 'Falta un SQL anterior: ejecuta antes 20261123160000_documentos.sql';
  end if;
end;
$$;

alter table public.documentos add column if not exists mascota_id uuid;

alter table public.documentos drop constraint if exists mascota_del_hogar;
alter table public.documentos add constraint mascota_del_hogar foreign key (mascota_id, hogar_id)
  references public.mascotas (id, hogar_id) on delete set null (mascota_id);

create index if not exists documentos_mascota_id_idx on public.documentos (mascota_id);

grant insert (mascota_id), update (mascota_id) on public.documentos to authenticated;

commit;

-- Para que la app vea la columna nueva enseguida.
notify pgrst, 'reload schema';
