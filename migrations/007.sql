create table if not exists rollouts(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create index if not exists audit_team on events(team,seq desc);
