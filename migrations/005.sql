create table if not exists matrices(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
