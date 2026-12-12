-- Personal inbox for owner staging. Never deliver another employee's question to the owner.
create table dpg_agent_private.ask_turns (
 id uuid primary key, employee_id uuid not null references public.profiles,
 connection_id uuid not null references dpg_agent_private.connections on delete cascade,
 revision bigint not null, prompt text not null check(length(trim(prompt)) between 1 and 2000),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '24 hours',
 cancelled_at timestamptz, reply text check(length(trim(reply)) between 1 and 4000),
 replied_at timestamptz, execution_id uuid unique,
 check((reply is null)=(replied_at is null) and (reply is null)=(execution_id is null)),
 check(cancelled_at is null or reply is null)
);
create index ask_turns_queue on dpg_agent_private.ask_turns(connection_id,revision,created_at desc);
alter table dpg_agent_private.ask_turns enable row level security;
revoke all on dpg_agent_private.ask_turns from public,anon,authenticated,dpg_agent_metadata;

create function public.ask_personal_agent(action text,p jsonb) returns jsonb language plpgsql security definer
set search_path='' set row_security=on as $$
declare actor uuid:=auth.uid(); target uuid:=(p->>'connection')::uuid; rev bigint; item dpg_agent_private.ask_turns%rowtype; payload jsonb;
begin
 if actor is null or not coalesce(public.is_owner(),false) then raise exception 'Owner pilot only'; end if;
 if action='cancel' then
  update dpg_agent_private.ask_turns set cancelled_at=now() where id=(p->>'id')::uuid and employee_id=actor
   and connection_id=target and cancelled_at is null and reply is null and expires_at>now() returning * into item;
  if not found then raise exception 'Refresh question status'; end if;
  return jsonb_build_object('cancelled',item.id);
 end if;
 if action='history' then
  select jsonb_agg(t) into payload from (
   select q.id,q.prompt,q.reply,q.created_at,q.expires_at,q.execution_id,
    case when q.reply is not null then 'Answered' when q.cancelled_at is not null then 'Cancelled'
    when q.expires_at<=now() then 'Expired'
    when c.revision<>q.revision or c.status<>'active' or c.expires_at<=now() then 'Unavailable'
    else 'Waiting for agent' end status
   from dpg_agent_private.ask_turns q join dpg_agent_private.connections c on c.id=q.connection_id and c.employee_id=q.employee_id
   where q.employee_id=actor and q.connection_id=target order by q.created_at desc,q.id limit 30
  ) t;
  return coalesce(payload,'[]'::jsonb);
 end if;
 if action is distinct from 'ask' then raise exception 'Unknown inbox action'; end if;
 select c.revision into rev from dpg_agent_private.connections c join dpg_agent_private.owner_preview_grants g
 on g.connection_id=c.id and g.employee_id=c.employee_id and g.connection_revision=c.revision
 where c.id=target and c.employee_id=actor and c.status='active' and c.expires_at>now()
 and c.scopes @> array['work.read','work.write'] and exists(select 1 from dpg_agent_private.credentials k
 where k.connection_id=target and k.revoked_at is null and k.expires_at>now()) for update of c;
 if not found then raise exception 'Connection unavailable'; end if;
 select * into item from dpg_agent_private.ask_turns where id=(p->>'id')::uuid;
 if found then
  if item.employee_id<>actor or item.connection_id<>target or item.revision<>rev or item.prompt is distinct from p->>'prompt'
   then raise exception 'Question identifier conflict'; end if;
  return jsonb_build_object('id',item.id,'replayed',true);
 end if;
 if (select count(*) from dpg_agent_private.ask_turns where connection_id=target and revision=rev and reply is null
 and cancelled_at is null and expires_at>now())>=10 then raise exception 'Finish or cancel an open question'; end if;
 insert into dpg_agent_private.ask_turns(id,employee_id,connection_id,revision,prompt)
 values((p->>'id')::uuid,actor,target,rev,p->>'prompt') returning * into item;
 return jsonb_build_object('id',item.id,'expires_at',item.expires_at);
end $$;
revoke all on function public.ask_personal_agent(text,jsonb) from public,anon;
grant execute on function public.ask_personal_agent(text,jsonb) to authenticated;

create function dpg_agent_private.read_ask_inbox(p_key uuid,p_digest text) returns jsonb
language plpgsql stable security definer set search_path='' set row_security=on as $$
declare actor uuid; payload jsonb;
begin
 actor:=dpg_agent_private.rehearsal_actor(p_key,p_digest,array['work.read','work.write']);
 if actor is null then return null; end if;
 select jsonb_agg(t) into payload from (
  select q.id,q.prompt,q.created_at,q.expires_at
  from dpg_agent_private.ask_turns q join dpg_agent_private.credentials k on k.id=p_key and k.connection_id=q.connection_id
  join dpg_agent_private.connections c on c.id=k.connection_id and c.revision=q.revision and c.employee_id=actor
  where q.employee_id=actor and q.cancelled_at is null and q.reply is null and q.expires_at>now()
  order by q.created_at,q.id limit 10
 ) t;
 return coalesce(payload,'[]'::jsonb);
end $$;
revoke all on function dpg_agent_private.read_ask_inbox(uuid,text) from public,anon,authenticated;
grant execute on function dpg_agent_private.read_ask_inbox(uuid,text) to dpg_agent_metadata;

create function dpg_agent_private.reply_ask_turn(p_key uuid,p_digest text,p_execution uuid,p_turn uuid,p_reply text)
returns jsonb language plpgsql security definer set search_path='' set row_security=on as $$
declare actor uuid; conn uuid; rev bigint; item dpg_agent_private.ask_turns%rowtype;
begin
 actor:=dpg_agent_private.rehearsal_actor(p_key,p_digest,array['work.read','work.write']);
 if actor is null then return null; end if;
 select c.id,c.revision into conn,rev from dpg_agent_private.credentials k
 join dpg_agent_private.connections c on c.id=k.connection_id where k.id=p_key and c.employee_id=actor for share of c,k;
 if not exists(select 1 from dpg_agent_private.execution_events where execution_id=p_execution and connection_id=conn
 and employee_id=actor and operation='reply_ask_turn' and phase='started') then raise exception 'Missing execution audit'; end if;
 select * into item from dpg_agent_private.ask_turns where id=p_turn and employee_id=actor and connection_id=conn
 and revision=rev and cancelled_at is null and expires_at>statement_timestamp() for update;
 if not found or p_reply is null or length(trim(p_reply)) not between 1 and 4000 then raise exception 'Question unavailable'; end if;
 if item.reply is not null then
  if item.reply<>p_reply then raise exception 'Already answered'; end if;
  return jsonb_build_object('id',item.id,'execution_id',item.execution_id,'replayed',true);
 end if;
 update dpg_agent_private.ask_turns set reply=p_reply,replied_at=now(),execution_id=p_execution where id=item.id;
 return jsonb_build_object('id',item.id,'execution_id',p_execution,'status','answered');
end $$;
revoke all on function dpg_agent_private.reply_ask_turn(uuid,text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function dpg_agent_private.reply_ask_turn(uuid,text,uuid,uuid,text) to dpg_agent_metadata;
