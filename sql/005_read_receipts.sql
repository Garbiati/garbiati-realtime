begin;
alter table messages add column if not exists read_at timestamptz;
insert into schema_migrations(version) values (5) on conflict do nothing;
commit;
