create table if not exists schedules(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create table if not exists receipts(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create table if not exists experiments(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create table if not exists allocations(team text references teams,id text,data jsonb not null check(data->>'id'=id),primary key(team,id));
create unique index if not exists schedule_slot on schedules(team,(data->>'account'),(data->>'minute')) where data->>'status' in ('待确认','已排期','待核对','已发布');
create unique index if not exists schedule_receipt on receipts(team,(data->>'request'));
create unique index if not exists once_publication on publications(team,(data->>'request')) where data ? 'request';
create unique index if not exists once_cost on allocations(team,(data->>'job'));
