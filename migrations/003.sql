create table if not exists scripts(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create table if not exists sheets(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create unique index if not exists script_origin on scripts(team,(data->>'version'));
