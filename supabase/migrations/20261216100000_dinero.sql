-- =====================================================================
-- 💶 Dinero: las finanzas de casa (ingresos irregulares, gastos de casa
-- en proporción, colchón común, ahorros de cada una, caprichos)
--
-- Necesita que antes se hayan ejecutado todos los SQL anteriores (como
-- mínimo, 20261121180000_vencimientos_y_casa.sql).
-- Cómo usarlo: Supabase → SQL Editor → New query → pega todo → Run.
-- Se ejecuta de una vez: si algo falla, no se aplica nada.
-- Se puede ejecutar varias veces: si ya estaba aplicado, no cambia nada.
--
-- Qué hace (todo es del hogar: lo ven y lo cambian todas las personas de
-- casa, y nadie de fuera):
--   * ajustes_dinero: una fila por hogar. Desde qué mes lleváis las cuentas,
--     los meses de gastos que queréis en el colchón, la bolsa común de
--     caprichos y cómo se reparte un ingreso extra (4 porcentajes que suman 100).
--   * perfiles_dinero: lo de cada persona. Ahorros al empezar, el % de lo
--     que gana para su bolsa personal y, si tiene «reserva de invierno»,
--     sus meses de verano y cuánto aporta cada mes de invierno.
--   * previstos_dinero: lo que cada persona espera ganar (y gastar en su
--     trabajo: viajes, material…) cada mes del año. Para «El año».
--   * presupuesto_casa: los gastos de casa previstos (súper, luz, agua…),
--     cada uno con su importe y cada cuánto (semana, mes, trimestre, año).
--   * movimientos_dinero: lo que pasa de verdad: ingresos (normales o
--     extra), gastos de trabajo, pagos de casa (quién pagó), lo que se pone
--     o se saca del colchón y el saldo real de los ahorros cuando alguien
--     lo corrige con el del banco.
--
-- Seguridad:
--   * RLS en las cinco tablas: cada hogar solo ve y cambia lo suyo.
--   * La persona de cada fila tiene que ser del MISMO hogar (claves
--     compuestas con miembros). Si alguien sale del hogar, se borra lo suyo.
--   * Importes con límites (nada de números absurdos).
-- =====================================================================

begin;

do $$
begin
  if to_regclass('public.vencimientos') is null then
    raise exception 'Falta un SQL anterior: ejecuta antes 20261121180000_vencimientos_y_casa.sql';
  end if;
  if to_regprocedure('public.mi_hogar_id()') is null then
    raise exception 'Falta un SQL anterior: ejecuta antes 20261121100000_hogares_e_invitaciones.sql';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Ajustes del hogar
-- ---------------------------------------------------------------------

create table if not exists public.ajustes_dinero (
  hogar_id uuid primary key references public.hogares (id) on delete cascade,
  -- El primer mes de las cuentas (día 1).
  empieza date not null default date_trunc('month', now())::date
    check (empieza > date '2000-01-01' and extract(day from empieza) = 1),
  meses_colchon numeric(4, 1) not null default 3 check (meses_colchon between 0 and 24),
  bolsa_comun numeric(10, 2) not null default 100 check (bolsa_comun between 0 and 100000),
  -- Cómo se reparte un ingreso extra (en %): a casa, al colchón (y, cuando
  -- está lleno, a los ahorros), a la bolsa común y a la personal.
  reparto_casa smallint not null default 25 check (reparto_casa between 0 and 100),
  reparto_colchon smallint not null default 50 check (reparto_colchon between 0 and 100),
  reparto_comun smallint not null default 10 check (reparto_comun between 0 and 100),
  reparto_personal smallint not null default 15 check (reparto_personal between 0 and 100),
  actualizado_en timestamptz not null default now(),
  constraint reparto_suma_100 check (reparto_casa + reparto_colchon + reparto_comun + reparto_personal = 100)
);

-- ---------------------------------------------------------------------
-- Lo de cada persona
-- ---------------------------------------------------------------------

create table if not exists public.perfiles_dinero (
  miembro_id uuid primary key,
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  ahorros_iniciales numeric(12, 2) not null default 0 check (ahorros_iniciales between 0 and 10000000),
  porcentaje_personal smallint not null default 10 check (porcentaje_personal between 0 and 100),
  -- Reserva de invierno: en sus meses de verano aparta lo necesario para
  -- aportar esta cantidad cada mes del resto del año. Vacío = sin reserva.
  aportacion_invierno numeric(10, 2) check (aportacion_invierno is null or aportacion_invierno between 0 and 100000),
  meses_verano smallint[] not null default '{}'
    check (cardinality(meses_verano) <= 11 and meses_verano <@ array[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[]),
  constraint perfil_de_alguien_del_hogar foreign key (miembro_id, hogar_id)
    references public.miembros (id, hogar_id) on delete cascade
);

create index if not exists perfiles_dinero_hogar_idx on public.perfiles_dinero (hogar_id);

-- ---------------------------------------------------------------------
-- Lo previsto de cada persona, mes a mes
-- ---------------------------------------------------------------------

create table if not exists public.previstos_dinero (
  miembro_id uuid not null,
  mes smallint not null check (mes between 1 and 12),
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  ingresos numeric(12, 2) not null default 0 check (ingresos between 0 and 10000000),
  gastos_trabajo numeric(12, 2) not null default 0 check (gastos_trabajo between 0 and 10000000),
  primary key (miembro_id, mes),
  constraint previsto_de_alguien_del_hogar foreign key (miembro_id, hogar_id)
    references public.miembros (id, hogar_id) on delete cascade
);

create index if not exists previstos_dinero_hogar_idx on public.previstos_dinero (hogar_id);

-- ---------------------------------------------------------------------
-- Gastos de casa previstos
-- ---------------------------------------------------------------------

create table if not exists public.presupuesto_casa (
  id uuid primary key default gen_random_uuid(),
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  nombre text not null check (char_length(trim(nombre)) between 1 and 40),
  categoria text not null default 'otro'
    check (categoria in ('super', 'gasolina', 'luz', 'agua', 'gas', 'internet', 'movil', 'veterinario', 'mascota', 'casa', 'otro')),
  importe numeric(10, 2) not null default 0 check (importe between 0 and 1000000),
  cada text not null default 'mes' check (cada in ('semana', 'mes', 'trimestre', 'anio')),
  orden smallint not null default 0,
  creada_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now()
);

create index if not exists presupuesto_casa_hogar_idx on public.presupuesto_casa (hogar_id);

-- ---------------------------------------------------------------------
-- Lo que pasa de verdad
-- ---------------------------------------------------------------------

create table if not exists public.movimientos_dinero (
  id uuid primary key default gen_random_uuid(),
  hogar_id uuid not null references public.hogares (id) on delete cascade,
  -- De quién es el ingreso, quién pagó, quién puso en el colchón…
  miembro_id uuid not null,
  tipo text not null check (tipo in ('ingreso', 'gasto_trabajo', 'pago_casa', 'colchon', 'ahorros')),
  -- Para los pagos de casa, la de presupuesto_casa («super»…); para los
  -- ingresos, de qué («premio», «clases», «beca»…).
  categoria text check (categoria is null or categoria ~ '^[a-z_]{1,20}$'),
  importe numeric(12, 2) not null check (importe between -10000000 and 10000000),
  fecha date not null check (fecha between date '2000-01-01' and date '2100-01-01'),
  concepto text check (concepto is null or char_length(concepto) <= 80),
  -- Solo los ingresos: ¿es un ingreso extra (no previsto)? Y cómo se repartió.
  extra boolean not null default false,
  reparto jsonb check (reparto is null or (jsonb_typeof(reparto) = 'object' and length(reparto::text) <= 300)),
  creada_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  constraint movimiento_de_alguien_del_hogar foreign key (miembro_id, hogar_id)
    references public.miembros (id, hogar_id) on delete cascade,
  -- El colchón puede ser negativo (sacar); los ahorros, cero o más; el
  -- resto, siempre más de cero.
  constraint importe_con_sentido check (
    (tipo = 'colchon' and importe <> 0)
    or (tipo = 'ahorros' and importe >= 0)
    or (tipo not in ('colchon', 'ahorros') and importe > 0)
  ),
  constraint extra_solo_en_ingresos check (tipo = 'ingreso' or (not extra and reparto is null))
);

create index if not exists movimientos_dinero_hogar_fecha_idx on public.movimientos_dinero (hogar_id, fecha);

-- ---------------------------------------------------------------------
-- Seguridad: RLS y permisos (todo, solo de tu hogar)
-- ---------------------------------------------------------------------

alter table public.ajustes_dinero enable row level security;
alter table public.perfiles_dinero enable row level security;
alter table public.previstos_dinero enable row level security;
alter table public.presupuesto_casa enable row level security;
alter table public.movimientos_dinero enable row level security;

revoke all on public.ajustes_dinero, public.perfiles_dinero, public.previstos_dinero,
  public.presupuesto_casa, public.movimientos_dinero from anon, authenticated;

grant select on public.ajustes_dinero, public.perfiles_dinero, public.previstos_dinero,
  public.presupuesto_casa, public.movimientos_dinero to authenticated;
grant delete on public.perfiles_dinero, public.previstos_dinero,
  public.presupuesto_casa, public.movimientos_dinero to authenticated;

grant insert (hogar_id, empieza, meses_colchon, bolsa_comun, reparto_casa, reparto_colchon, reparto_comun, reparto_personal)
  on public.ajustes_dinero to authenticated;
grant update (empieza, meses_colchon, bolsa_comun, reparto_casa, reparto_colchon, reparto_comun, reparto_personal, actualizado_en)
  on public.ajustes_dinero to authenticated;
grant insert (miembro_id, hogar_id, ahorros_iniciales, porcentaje_personal, aportacion_invierno, meses_verano)
  on public.perfiles_dinero to authenticated;
grant update (ahorros_iniciales, porcentaje_personal, aportacion_invierno, meses_verano)
  on public.perfiles_dinero to authenticated;
grant insert (miembro_id, mes, hogar_id, ingresos, gastos_trabajo) on public.previstos_dinero to authenticated;
grant update (ingresos, gastos_trabajo) on public.previstos_dinero to authenticated;
grant insert (hogar_id, nombre, categoria, importe, cada, orden) on public.presupuesto_casa to authenticated;
grant update (nombre, categoria, importe, cada, orden) on public.presupuesto_casa to authenticated;
grant insert (hogar_id, miembro_id, tipo, categoria, importe, fecha, concepto, extra, reparto)
  on public.movimientos_dinero to authenticated;
grant update (miembro_id, categoria, importe, fecha, concepto, extra, reparto)
  on public.movimientos_dinero to authenticated;

-- Las mismas cuatro reglas para cada tabla: solo lo de mi hogar.
do $$
declare
  tabla text;
begin
  foreach tabla in array array['ajustes_dinero', 'perfiles_dinero', 'previstos_dinero', 'presupuesto_casa', 'movimientos_dinero']
  loop
    execute format('drop policy if exists "Veo lo de mi hogar" on public.%I', tabla);
    execute format('drop policy if exists "Añado en mi hogar" on public.%I', tabla);
    execute format('drop policy if exists "Cambio lo de mi hogar" on public.%I', tabla);
    execute format('drop policy if exists "Borro lo de mi hogar" on public.%I', tabla);
    execute format('create policy "Veo lo de mi hogar" on public.%I for select to authenticated using (hogar_id = (select public.mi_hogar_id()))', tabla);
    execute format('create policy "Añado en mi hogar" on public.%I for insert to authenticated with check (hogar_id = (select public.mi_hogar_id()))', tabla);
    execute format('create policy "Cambio lo de mi hogar" on public.%I for update to authenticated using (hogar_id = (select public.mi_hogar_id())) with check (hogar_id = (select public.mi_hogar_id()))', tabla);
    execute format('create policy "Borro lo de mi hogar" on public.%I for delete to authenticated using (hogar_id = (select public.mi_hogar_id()))', tabla);
  end loop;
end;
$$;

commit;
