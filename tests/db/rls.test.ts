import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, connect, expectDenied, makeWorld, type World } from "./helpers";

let c: Client;
let w: World;

beforeAll(async () => {
  c = await connect();
  w = await makeWorld(c);
});
afterAll(async () => {
  await c?.end();
});

const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort();

describe("testoppsettet", () => {
  it("kjører spørringer som innlogget bruker", async () => {
    await asUser(c, w.kari, async () => {
      const r = await c.query("select current_user as role, auth.uid() as uid");
      expect(r.rows[0]).toEqual({ role: "authenticated", uid: w.kari });
    });
  });

  it("expectDenied slår ut når spørringen faktisk lykkes", async () => {
    await asUser(c, w.kari, async () => {
      await expect(expectDenied(c, "select 1")).rejects.toThrow();
    });
  });
});

describe("firmaene holdes adskilt", () => {
  it("bruker i firma 1 ser bare egne prosjekter, endringer, logg og filer", async () => {
    await asUser(c, w.kari, async () => {
      const p = await c.query("select id from projects where id = any($1)", [[w.p1, w.p2]]);
      expect(ids(p.rows)).toEqual([w.p1]);
      const ch = await c.query("select id from changes where id = any($1)", [[w.draft1, w.sent1, w.draft2]]);
      expect(ids(ch.rows)).toEqual([w.draft1, w.sent1].sort());
      const ev = await c.query("select project_id from events where project_id = any($1)", [[w.p1, w.p2]]);
      expect(ev.rows.every((r) => r.project_id === w.p1)).toBe(true);
      const co = await c.query("select id from companies where id = any($1)", [[w.c1, w.c2]]);
      expect(ids(co.rows)).toEqual([w.c1]);
      const f = await c.query("select name from storage.objects where bucket_id = 'prosjekter' and name like any($1)", [[`${w.p1}/%`, `${w.p2}/%`]]);
      expect(f.rows.map((r) => r.name)).toEqual([`${w.p1}/dokumenter/kontrakt.pdf`]);
    });
  });

  it("bruker i firma 1 kan ikke endre eller slette noe i firma 2", async () => {
    await asUser(c, w.kari, async () => {
      const u1 = await c.query("update projects set name = 'Hacket' where id = $1", [w.p2]);
      expect(u1.rowCount).toBe(0);
      const u2 = await c.query("update changes set title = 'Hacket' where id = $1", [w.draft2]);
      expect(u2.rowCount).toBe(0);
      const d = await c.query("delete from changes where id = $1", [w.draft2]);
      expect(d.rowCount).toBe(0);
      await expectDenied(c, "insert into project_members (project_id, user_id, role) values ($1, $2, 'approver')", [w.p2, w.kari]);
      await expectDenied(c, "insert into changes (project_id, title, created_by) values ($1, 'x', $2)", [w.p2, w.kari]);
      await expectDenied(c, "insert into projects (company_id, code, name, created_by) values ($1, 'zzzz', 'x', $2)", [w.c2, w.kari]);
      await expectDenied(c, "insert into storage.objects (bucket_id, name) values ('prosjekter', $1)", [`${w.p2}/dokumenter/x.pdf`]);
      await expectDenied(c, "insert into documents (project_id, filename, storage_path, mime, size, from_user_id, source) values ($1,'x','x','application/pdf',1,$2,'upload')", [w.p2, w.kari]);
    });
  });

  it("brukere i andre firmaer er usynlige", async () => {
    await asUser(c, w.kari, async () => {
      const u = await c.query("select id from users where id = any($1)", [[w.kari, w.ole, w.lise, w.mads]]);
      expect(ids(u.rows)).toEqual([w.kari, w.ole, w.lise].sort());
    });
  });

  it("ikke innlogget ser ingenting", async () => {
    await asUser(c, null, async () => {
      await expectDenied(c, "select id from projects");
      await expectDenied(c, "select id from changes");
      await expectDenied(c, "select id from users");
    });
  });
});

describe("interne og eksterne deltakere", () => {
  it("ekstern godkjenner kan lese prosjektet, men ikke lage eller endre endringer", async () => {
    await asUser(c, w.lise, async () => {
      const p = await c.query("select id from projects where id = $1", [w.p1]);
      expect(p.rowCount).toBe(1);
      await expectDenied(c, "insert into changes (project_id, title, created_by) values ($1, 'x', $2)", [w.p1, w.lise]);
      const u = await c.query("update changes set title = 'x' where id = $1", [w.draft1]);
      expect(u.rowCount).toBe(0);
      const m = await c.query("update project_members set role = 'approver' where project_id = $1", [w.p1]);
      expect(m.rowCount).toBe(0);
    });
  });

  it("intern deltaker kan lage og redigere utkast", async () => {
    await asUser(c, w.ole, async () => {
      const ins = await c.query("insert into changes (project_id, title, created_by) values ($1, 'Ny', $2) returning nr", [w.p1, w.ole]);
      expect(ins.rows[0].nr).toBe(3);
      const u = await c.query("update changes set title = 'Endret', amount = 1000 where id = $1", [w.draft1]);
      expect(u.rowCount).toBe(1);
    });
  });
});

describe("endringer", () => {
  it("klienten kan ikke sende, godkjenne eller endre en sendt endring", async () => {
    await asUser(c, w.kari, async () => {
      await expectDenied(c, "update changes set status = 'sendt', amount = 1, sent_at = now() where id = $1", [w.draft1]);
      const u = await c.query("update changes set status = 'godkjent' where id = $1", [w.sent1]);
      expect(u.rowCount).toBe(0);
      const t = await c.query("update changes set amount = 1 where id = $1", [w.sent1]);
      expect(t.rowCount).toBe(0);
      await expectDenied(c, "insert into changes (project_id, title, status, amount, sent_at, created_by) values ($1,'x','godkjent',1,now(),$2)", [w.p1, w.kari]);
    });
  });

  it("svar-tokens er aldri synlige for innloggede", async () => {
    await asUser(c, w.lise, async () => {
      await expectDenied(c, "select * from reply_tokens");
    });
  });

  it("bruker kan ikke gi seg selv et annet firma eller administratorrettigheter", async () => {
    await asUser(c, w.lise, async () => {
      await expectDenied(c, "update users set company_id = $1 where id = $2", [w.c1, w.lise]);
      await expectDenied(c, "update users set is_admin = true where id = $1", [w.lise]);
      const ok = await c.query("update users set name = 'Lise Strand' where id = $1", [w.lise]);
      expect(ok.rowCount).toBe(1);
    });
  });
});

describe("loggen (events) er bevis og kan ikke endres", () => {
  it("innloggede kan ikke skrive, endre eller slette", async () => {
    await asUser(c, w.kari, async () => {
      await expectDenied(c, "insert into events (project_id, type) values ($1, 'x.y')", [w.p1]);
      await expectDenied(c, "update events set type = 'x' where project_id = $1", [w.p1]);
      await expectDenied(c, "delete from events where project_id = $1", [w.p1]);
    });
  });

  it("heller ikke serveren (service_role) eller databaseeieren kan endre eller slette", async () => {
    await c.query("begin");
    try {
      await c.query("set local role service_role");
      await expectDenied(c, "update events set type = 'x' where project_id = $1", [w.p1]);
      await expectDenied(c, "delete from events where project_id = $1", [w.p1]);
      await c.query("reset role");
      await expectDenied(c, "update events set type = 'x' where project_id = $1", [w.p1]);
      await expectDenied(c, "delete from events where project_id = $1", [w.p1]);
      await expectDenied(c, "truncate events cascade");
    } finally {
      await c.query("rollback");
    }
  });
});

describe("hver tabell har RLS", () => {
  it("ingen tabell i public mangler RLS", async () => {
    const r = await c.query(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity",
    );
    expect(r.rows).toEqual([]);
  });
});
