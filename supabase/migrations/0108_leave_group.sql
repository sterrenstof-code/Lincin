-- 0108 — een groep verlaten als eigenaar (dec 2026).
--
-- Verliet de eigenaar een groep, dan bleef die zonder eigenaar achter: niemand
-- kon nog leden toevoegen of weghalen, de naam of de foto wijzigen. De
-- client kan het eigenaarschap niet zelf doorgeven (sinds 0090 mag je op je
-- eigen lidmaatschap alleen last_read_at en hidden_at zetten). Dit doet het
-- in één stap: wie het langst lid is wordt eigenaar — dezelfde regel als bij
-- het wissen van een account (0105) — en daarna ben jij weg.
create or replace function public.leave_chat(p_chat uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not authenticated'; end if;

  update public.chat_members m
     set role = 'owner'
   where m.chat_id = p_chat
     and m.user_id = (
       select o.user_id
         from public.chat_members o
         join public.chats c on c.id = o.chat_id and c.type = 'group'
        where o.chat_id = p_chat and o.user_id <> me
        order by o.joined_at
        limit 1
     )
     and exists (select 1 from public.chat_members x where x.chat_id = p_chat and x.user_id = me and x.role = 'owner')
     and not exists (select 1 from public.chat_members x where x.chat_id = p_chat and x.role = 'owner' and x.user_id <> me);

  delete from public.chat_members where chat_id = p_chat and user_id = me;
end;
$$;
revoke all on function public.leave_chat(uuid) from public, anon;
grant execute on function public.leave_chat(uuid) to authenticated;
