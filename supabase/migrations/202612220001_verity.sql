begin;
create schema if not exists verity;
revoke all on schema verity from public;
create table if not exists verity.cards (
  serial text primary key, wallet text not null, expiry bigint not null,
  revoked integer not null check (revoked in (0,1)), payload text not null
);
create index if not exists cards_wallet on verity.cards(wallet);
create table if not exists verity.events (
  wallet text not null, policy integer not null, eligible integer not null, stamp bigint not null
);
create index if not exists events_recent on verity.events(wallet,stamp desc);
create table if not exists verity.pending (
  kind text not null, id text not null, expires bigint not null, data text not null,
  primary key (kind,id)
);
create index if not exists pending_expiry on verity.pending(expires);
alter table verity.cards enable row level security;
alter table verity.events enable row level security;
alter table verity.pending enable row level security;
revoke all on all tables in schema verity from public;
commit;
