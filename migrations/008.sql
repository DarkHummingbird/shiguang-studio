create table if not exists workspace_brands(
 workspace text not null references teams(id),
 brand text primary key references teams(id),
 check (workspace<>brand)
);
create index if not exists brands_by_workspace on workspace_brands(workspace);
