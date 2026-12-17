create table if not exists connections(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create table if not exists lookups(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create table if not exists evaluations(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
