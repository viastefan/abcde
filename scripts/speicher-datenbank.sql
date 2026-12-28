-- Stundello: eine Tabelle für alle Datensätze (docs/speicher-datenbank.md). Mehrfach ausführbar.
create schema if not exists stundello;
create table if not exists stundello.records (
  path text collate "C" primary key,          -- "C": die Suche nach einem Pfad-Anfang nutzt den Index
  raw text,                                    -- NULL = Datei, deren Inhalt im Blob liegt
  updated_at timestamptz not null default now()
);
-- Nur der Server mit der Datenbank-Adresse darf hinein, nie die öffentliche Supabase-Schnittstelle.
alter table stundello.records enable row level security;
revoke all on schema stundello from public;
revoke all on all tables in schema stundello from public;
