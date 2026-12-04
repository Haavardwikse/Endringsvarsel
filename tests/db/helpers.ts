import { randomUUID } from "node:crypto";
import { Client } from "pg";

// Kobler til den lokale Supabase-databasen (npx supabase start).
export const DB_URL = process.env.TEST_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export async function connect() {
  const c = new Client({ connectionString: DB_URL });
  await c.connect();
  return c;
}

/** Kjører fn som en innlogget bruker, slik PostgREST gjør det, i en transaksjon som rulles tilbake. */
export async function asUser<T>(c: Client, userId: string | null, fn: () => Promise<T>): Promise<T> {
  await c.query("begin");
  try {
    if (userId) {
      await c.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: userId, role: "authenticated" }),
      ]);
      await c.query("set local role authenticated");
    } else {
      await c.query("set local role anon");
    }
    return await fn();
  } finally {
    await c.query("rollback");
  }
}

/** Forventer at spørringen feiler (RLS, rettigheter eller trigger). */
export async function expectDenied(c: Client, sql: string, params: unknown[] = []) {
  await c.query("savepoint s");
  try {
    await c.query(sql, params);
  } catch {
    await c.query("rollback to savepoint s");
    return;
  }
  throw new Error(`Forventet at spørringen ble stoppet: ${sql}`);
}

export type World = Awaited<ReturnType<typeof makeWorld>>;

/**
 * Lager to firmaer med hvert sitt prosjekt (som superbruker, utenom RLS):
 * - Firma 1: Kari (intern, godkjenner ikke), Ole (intern), Lise (ekstern godkjenner)
 * - Firma 2: Mads (intern) med eget prosjekt
 */
export async function makeWorld(c: Client) {
  const tag = randomUUID().slice(0, 8);
  const mkUser = async (name: string) => {
    const id = randomUUID();
    await c.query(
      `insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
       values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, $3, now(), now())`,
      [id, `${name.toLowerCase()}.${tag}@test.no`, JSON.stringify({ name })],
    );
    return id;
  };
  const [kari, ole, lise, mads] = [await mkUser("Kari"), await mkUser("Ole"), await mkUser("Lise"), await mkUser("Mads")];
  const c1 = (await c.query(`insert into companies (name) values ('Firma 1 ${tag}') returning id`)).rows[0].id as string;
  const c2 = (await c.query(`insert into companies (name) values ('Firma 2 ${tag}') returning id`)).rows[0].id as string;
  await c.query(`update users set company_id = $1 where id = any($2)`, [c1, [kari, ole]]);
  await c.query(`update users set company_id = $1, is_admin = true where id = $2`, [c2, mads]);

  const code = (n: number) => `t${tag.replace(/[^a-z]/g, "").padEnd(3, "x").slice(0, 3)}${n}`;
  const p1 = (await c.query(
    `insert into projects (company_id, code, name, contract_sum, created_by) values ($1, $2, 'Fjordby skole', 1000000, $3) returning id`,
    [c1, code(1), kari],
  )).rows[0].id as string;
  const p2 = (await c.query(
    `insert into projects (company_id, code, name, contract_sum, created_by) values ($1, $2, 'Solbakken', 500000, $3) returning id`,
    [c2, code(2), mads],
  )).rows[0].id as string;
  await c.query(
    `insert into project_members (project_id, user_id, role) values ($1,$2,'copy'),($1,$3,'copy'),($1,$4,'approver'),($5,$6,'approver')`,
    [p1, kari, ole, lise, p2, mads],
  );
  const draft1 = (await c.query(`insert into changes (project_id, title, created_by) values ($1, 'Utkast', $2) returning id`, [p1, ole])).rows[0].id as string;
  const sent1 = (await c.query(
    `insert into changes (project_id, title, amount, status, sent_at, created_by) values ($1, 'Sendt', 43000, 'sendt', now(), $2) returning id`,
    [p1, kari],
  )).rows[0].id as string;
  const draft2 = (await c.query(`insert into changes (project_id, title, created_by) values ($1, 'Annet firma', $2) returning id`, [p2, mads])).rows[0].id as string;
  await c.query(`insert into events (company_id, project_id, type) values ($1, $2, 'project.created'), ($3, $4, 'project.created')`, [c1, p1, c2, p2]);
  await c.query(
    `insert into storage.objects (bucket_id, name, owner_id) values ('prosjekter', $1, $2), ('prosjekter', $3, $4)`,
    [`${p1}/dokumenter/kontrakt.pdf`, kari, `${p2}/dokumenter/kontrakt.pdf`, mads],
  );
  return { tag, kari, ole, lise, mads, c1, c2, p1, p2, draft1, sent1, draft2 };
}
