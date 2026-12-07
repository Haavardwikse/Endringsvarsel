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

describe("prosjektkoder", () => {
  it("lages fra forbokstavene i navnet", async () => {
    const r = await c.query(
      `select public.project_code_base('Fjordby skole – grunnarbeider') a, public.project_code_base('Solbakken') b,
              public.project_code_base('Ås sentrum') c, public.project_code_base('E6 Øyer') d, public.project_code_base('12') e`,
    );
    expect(r.rows[0]).toEqual({ a: "fsg", b: "sol", c: "ass", d: "eox", e: "xxx" });
  });

  it("er unike på tvers av firmaer: samme navn i to firmaer gir ulike koder", async () => {
    const name = `Zq${w.tag.replace(/[^a-z]/g, "")} Yv Xw`; // unikt for denne testkjøringen
    const a = await asUser(c, w.kari, async () => (await c.query("select code from public.create_project($1)", [name])).rows[0].code);
    // asUser ruller tilbake, så vi lager det første for alvor og prøver igjen fra firma 2.
    await c.query("begin");
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: w.kari, role: "authenticated" })]);
    await c.query("set local role authenticated");
    const first = (await c.query("select code from public.create_project($1)", [name])).rows[0].code;
    await c.query("commit");
    const second = await asUser(c, w.mads, async () => (await c.query("select code from public.create_project($1)", [name])).rows[0].code);
    expect(a).toBe(first);
    expect(first).toMatch(/^zyx\d*$/);
    expect(second).toMatch(/^zyx\d+$/);
    expect(second).not.toBe(first);
    // Koden er ledig når den deles ut (sjekket på tvers av alle firmaer).
    const taken = await c.query("select count(*)::int n from projects where code = $1", [second]);
    expect(taken.rows[0].n).toBe(0);
  });
});

describe("opprette prosjekt", () => {
  it("intern bruker kan opprette, blir deltaker selv, og det logges", async () => {
    await asUser(c, w.ole, async () => {
      const p = (await c.query("select * from public.create_project('Nytt bygg', 'Kommunen', 'NS 8405', 2500000)")).rows[0];
      expect(p.byggherre).toBe("Kommunen");
      expect(Number(p.contract_sum)).toBe(2_500_000);
      const m = await c.query("select role from project_members where project_id = $1 and user_id = $2", [p.id, w.ole]);
      expect(m.rows).toEqual([{ role: "copy" }]);
      const ev = await c.query("select type, actor_user_id from events where project_id = $1 order by id", [p.id]);
      expect(ev.rows.map((r) => r.type)).toEqual(["project.created", "member.added"]);
      expect(ev.rows[0].actor_user_id).toBe(w.ole);
    });
  });

  it("ekstern bruker (uten firma) kan ikke opprette prosjekter", async () => {
    await asUser(c, w.lise, async () => {
      await expectDenied(c, "select public.create_project('Hack')");
    });
  });

  it("ikke innlogget kan ikke opprette prosjekter", async () => {
    await asUser(c, null, async () => {
      await expectDenied(c, "select public.create_project('Hack')");
    });
  });
});

describe("deltakere og logg", () => {
  it("rollebytte og fjerning logges med hvem som gjorde det", async () => {
    await asUser(c, w.kari, async () => {
      await c.query("update project_members set role = 'approver' where project_id = $1 and user_id = $2", [w.p1, w.ole]);
      await c.query("delete from project_members where project_id = $1 and user_id = $2", [w.p1, w.lise]);
      const ev = await c.query(
        "select type, actor_user_id, data from events where project_id = $1 and type like 'member.%' and actor_user_id = $2 order by id",
        [w.p1, w.kari],
      );
      expect(ev.rows.map((r) => r.type)).toEqual(["member.role_changed", "member.removed"]);
      expect(ev.rows[0].data).toMatchObject({ fra: "copy", til: "approver" });
    });
  });

  it("siste deltaker fra firmaet kan ikke fjernes", async () => {
    await asUser(c, w.kari, async () => {
      await c.query("delete from project_members where project_id = $1 and user_id = $2", [w.p1, w.ole]);
      await expectDenied(c, "delete from project_members where project_id = $1 and user_id = $2", [w.p1, w.kari]);
    });
  });

  it("endring av prosjektopplysninger logges med fra og til", async () => {
    await asUser(c, w.kari, async () => {
      await c.query("update projects set contract_sum = 1200000 where id = $1", [w.p1]);
      const ev = await c.query("select data from events where project_id = $1 and type = 'project.updated' order by id desc limit 1", [w.p1]);
      expect(ev.rows[0].data.contract_sum).toEqual({ fra: 1000000, til: 1200000 });
    });
  });

  it("invitasjoner er aldri synlige for innloggede", async () => {
    await asUser(c, w.kari, async () => {
      await expectDenied(c, "select * from invite_tokens");
    });
  });

  it("ordlisten godtar ikke samme ord to ganger", async () => {
    await asUser(c, w.kari, async () => {
      await c.query("insert into project_words (project_id, word) values ($1, 'Pigging')", [w.p1]);
      await expectDenied(c, "insert into project_words (project_id, word) values ($1, 'pigging')", [w.p1]);
    });
  });
});
