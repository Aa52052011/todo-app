-- 实际表字段：
-- users: id, email, password_hash, created_at
-- todos: id, user_id, title, is_completed, priority, created_at

alter table todos add column if not exists priority text default '中';

alter table users disable row level security;
alter table todos disable row level security;

grant select, insert, update, delete on table users to anon, authenticated;
grant select, insert, update, delete on table todos to anon, authenticated;
