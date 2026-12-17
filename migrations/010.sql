create table if not exists missions (
 team text not null references teams(id), id text not null,
 data jsonb not null check (data->>'id'=id), primary key(team,id)
);
