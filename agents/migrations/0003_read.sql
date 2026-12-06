-- The newest message the character has read: everything up to it was in front of them on a turn.
alter table relationships add column read_through integer not null default 0;
