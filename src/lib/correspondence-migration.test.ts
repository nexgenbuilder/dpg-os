import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";
import {afterEach,beforeEach,expect,it} from "vitest";
const id=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const author=id(1),other=id(2),owner=id(3),inactive=id(4),contact=id(5),project=id(6),draft=id(7);
let pg:PGlite;
beforeEach(async()=>{
 pg=new PGlite();
 await pg.exec(`
 CREATE ROLE anon; CREATE ROLE authenticated;
 CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 CREATE FUNCTION public.can_write(text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT $1='work' AND auth.uid() IS NOT NULL$$;
 CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT auth.uid()='${owner}'::uuid$$;
 CREATE TABLE public.profiles(id uuid PRIMARY KEY,is_active boolean NOT NULL);
 CREATE TABLE public.contacts(id uuid PRIMARY KEY,first_name text,last_name text);
 CREATE TABLE public.leads(id uuid PRIMARY KEY,lead_code text,first_name text,last_name text,relationship_contact_id uuid);
 CREATE TABLE public.opportunities(id uuid PRIMARY KEY,name text,contact_id uuid);
 CREATE TABLE public.projects(id uuid PRIMARY KEY,name text,contact_id uuid);
 CREATE TABLE public.estimates(id uuid PRIMARY KEY,name text,contact_id uuid);
 CREATE TABLE public.communications(id uuid PRIMARY KEY,actor_id uuid,comm_type text,direction text,status text,subject text,body text,related_type text,related_id uuid,related_label text,contact_id uuid);
 GRANT USAGE ON SCHEMA auth TO authenticated;
 GRANT SELECT ON public.profiles,public.contacts,public.leads,public.opportunities,public.projects,public.estimates TO authenticated;
 GRANT SELECT,INSERT,UPDATE,DELETE ON public.communications TO authenticated;
 ALTER TABLE public.communications ENABLE ROW LEVEL SECURITY;
 CREATE POLICY fixture_comm ON public.communications FOR ALL TO authenticated USING(true) WITH CHECK(public.can_write('work'));
 INSERT INTO public.profiles VALUES('${author}',true),('${other}',true),('${owner}',true),('${inactive}',false);
 INSERT INTO public.contacts VALUES('${contact}','Test','Customer');
 INSERT INTO public.projects VALUES('${project}','Patio','${contact}');
 `);
 await pg.exec(readFileSync(new URL("../../drizzle/migrations/0030_communication_draft_reviews.sql",import.meta.url),"utf8"));
 await asUser(author);
},30000);
afterEach(async()=>{await pg?.close();});
async function asUser(user:string){await pg.exec("reset role; set role authenticated;");await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);}
const save=(opts:{id?:string;contact?:string;to?:string;subject?:string}={})=>pg.query("select public.save_reviewed_communication_draft($1,'project',$2,$3,$4,null,$5,'Review this message')",[opts.id??draft,project,opts.contact??contact,opts.to??"client@example.com",opts.subject??"Project update"]);
const count=async()=>(await pg.query<{n:number}>("select count(*)::int n from public.communications")).rows[0]?.n;
it("writes an unsent communication and immutable reviewed snapshot, with identical retry",async()=>{
 await save();await save();expect(await count()).toBe(1);
 const r=await pg.query("select c.status,r.recipient_to,r.subject from public.communications c join public.communication_draft_reviews r on c.id=r.communication_id");
 expect(r.rows).toEqual([{status:"DRAFT_LOGGED",recipient_to:"client@example.com",subject:"Project update"}]);
 await expect(save({subject:"Different"})).rejects.toThrow();
 await expect(pg.exec("update public.communication_draft_reviews set subject='Changed'")).rejects.toThrow();
 await expect(pg.exec("delete from public.communications")).rejects.toThrow();
});
it("rolls back communication when recipient or linked contact fails validation",async()=>{
 await expect(save({to:"invalid"})).rejects.toThrow();expect(await count()).toBe(0);
 await expect(save({contact:id(99)})).rejects.toThrow();expect(await count()).toBe(0);
});
it("restricts recipient snapshots to active author and owner, and rejects another author's insert",async()=>{
 await save();await asUser(other);
 expect((await pg.query("select * from public.communication_draft_reviews")).rows).toHaveLength(0);
 expect(await count()).toBe(1);
 await expect(pg.query("insert into public.communication_draft_reviews(communication_id,author_id,recipient_to,subject,body,related_type,related_id,contact_id) values($1,$2,'wrong@example.com','Project update','Review this message','project',$3,$4)",[draft,other,project,contact])).rejects.toThrow();
 await asUser(owner);expect((await pg.query("select * from public.communication_draft_reviews")).rows).toHaveLength(1);
 await asUser(inactive);expect((await pg.query("select * from public.communication_draft_reviews")).rows).toHaveLength(0);
 await expect(save({id:id(8)})).rejects.toThrow();
});
