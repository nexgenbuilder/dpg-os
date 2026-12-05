import postgres from "postgres";
import {hostedSupabaseTls} from "./supabase-root-ca.server";
import type { MetadataDatabase, MetadataSql } from "./persistence.server";

type Param = string | number | null | readonly string[];
/** Dedicated PostgreSQL login only; never pass SUPABASE_DB_URL or service role credentials. */
export function openMetadataDatabase(url:string){
  const parsed=new URL(url);
  if(!["postgres:","postgresql:"].includes(parsed.protocol)||!parsed.username||!parsed.password||
      parsed.searchParams.has("sslmode")||parsed.searchParams.has("options"))throw new Error("Invalid dedicated metadata database configuration.");
  const sql=postgres(url,{ssl:hostedSupabaseTls(parsed.hostname),max:2,prepare:false,connect_timeout:5,idle_timeout:20,connection:{statement_timeout:10000,application_name:"dpg-agent-pilot"}});
  const adapt=(client:Pick<typeof sql,"unsafe"|"array">):MetadataSql=>({
    async query<T extends object>(statement:string,parameters:readonly Param[]){
      // Explicit PostgreSQL array parameter for scoped grants. Never interpolate input into SQL.
      const values=parameters.map(p=>Array.isArray(p)?client.array([...p]):p as string|number|null);
      return await client.unsafe<T[]>(statement,values);
    },
  });
  const db:MetadataDatabase={
    ...adapt(sql),
    transaction:async run=> {
      // postgres.js unwraps arrays in begin()'s inferred return type; our callback returns a wrapper.
      const result=await sql.begin(async tx=>({value:await run(adapt(tx))}));
      return result.value;
    },
  };
  return {db,close:()=>sql.end({timeout:1})};
}
