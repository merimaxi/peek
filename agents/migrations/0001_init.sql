-- Peek's agent harness: characters, each user's version of them, and what they remember. Times are epoch ms.

create table users (
  id text primary key,
  name text not null,
  timezone text not null,
  created_at integer not null
);

-- A character as written in characters/<slug>/character.yaml. Every edit is a new row.
create table character_versions (
  id integer primary key autoincrement,
  slug text not null,
  hash text not null,
  canon text not null,
  created_at integer not null,
  unique (slug, hash)
);

-- One user's version of one character: their own days, photos, memories, and relationship.
create table relationships (
  id integer primary key autoincrement,
  user_id text not null references users(id),
  character_slug text not null,
  storylines text not null default '',          -- where the character's storylines stand
  reply_due_at integer,                         -- unread messages they'll answer at this time
  last_proactive_at integer,
  remembered_through integer not null default 0, -- last message the memory writer has read
  created_at integer not null,
  unique (user_id, character_slug)
);

-- Every photo, the user's and the character's, in R2 under `key`. The description is how a photo is found again.
create table images (
  id integer primary key autoincrement,
  relationship_id integer not null references relationships(id),
  owner text not null check (owner in ('user', 'character')),
  key text not null,
  width integer,
  height integer,
  description text,
  prompt text,                                  -- theirs: what the image model was asked for
  created_at integer not null
);

create table messages (
  id integer primary key autoincrement,
  relationship_id integer not null references relationships(id),
  sender text not null check (sender in ('user', 'character')),
  kind text not null check (kind in ('text', 'snap')),
  text text,                                    -- the message, or a snap's caption
  image_id integer references images(id),
  sent_at integer not null,
  turn_id integer
);
create index messages_by_relationship on messages (relationship_id, id);

-- Older chat is folded into a summary once the history passes a size; newer messages stay word for word.
create table compactions (
  id integer primary key autoincrement,
  relationship_id integer not null references relationships(id),
  through_message_id integer not null,
  summary text not null,
  created_at integer not null
);

create table memories (
  id integer primary key autoincrement,
  relationship_id integer not null references relationships(id),
  kind text not null check (kind in ('fact', 'episode', 'followup', 'rapport')),
  text text not null,
  photo_ids text not null default '[]',
  source_message_ids text not null default '[]',
  due_at integer,                               -- followups: when to bring it up
  status text not null default 'active' check (status in ('active', 'replaced', 'done')),
  replaced_by integer references memories(id),
  created_at integer not null
);
create index memories_active on memories (relationship_id) where status = 'active';

-- What actually happens in the character's life: planned a day ahead, plus what they make up in chat.
create table life_log (
  id integer primary key autoincrement,
  relationship_id integer not null references relationships(id),
  starts_at integer not null,
  ends_at integer not null,
  activity text not null,
  place text,
  availability text not null check (availability in ('free', 'busy', 'asleep')),
  mood text,
  snap_worthy integer not null default 0,
  source text not null check (source in ('planned', 'improvised')),
  created_at integer not null
);
create index life_log_by_time on life_log (relationship_id, starts_at);

-- One row per model run, for debugging what the character saw and did.
create table turns (
  id integer primary key autoincrement,
  relationship_id integer references relationships(id),
  kind text not null check (kind in ('reply', 'proactive', 'memory', 'compaction', 'plan')),
  character_version_id integer references character_versions(id),
  model text not null,
  prompt_tokens integer,
  completion_tokens integer,
  cached_tokens integer,
  duration_ms integer,
  calls text not null default '[]',
  output text,
  error text,
  created_at integer not null
);
