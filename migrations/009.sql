create table if not exists journeys (team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create table if not exists dialogues (team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
