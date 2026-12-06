-- While a character is writing to someone (a reply, or reaching out first), until this time.
alter table relationships add column typing_until integer;
