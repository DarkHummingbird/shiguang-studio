create table if not exists rules(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create table if not exists runs(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create table if not exists policies(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create table if not exists weeks(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create table if not exists grants(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
alter table members add column if not exists disabled boolean not null default false;
create unique index if not exists rule_once on runs(team,(data->>'rule'),(data->>'target'));
create index if not exists grant_target on grants((data->>'target'));
