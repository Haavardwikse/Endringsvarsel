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

/** Lager en sendt endring for alvor (committet), slik at flere tilkoblinger ser den. */
async function committedSentChange(amount = 10000) {
  const id = (await c.query(
    `insert into changes (project_id, title, amount, status, sent_at, created_by) values ($1, 'Til svar', $2, 'sendt', now(), $3) returning id`,
    [w.p1, amount, w.kari],
  )).rows[0].id as string;
  return id;
}

const asService = async <T>(fn: () => Promise<T>) => {
  await c.query("begin");
  try {
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "service_role" })]);
    await c.query("set local role service_role");
    return await fn();
  } finally {
    await c.query("rollback");
  }
};

describe("sende endring", () => {
  it("intern deltaker sender: status, før-sum, mottakere med rolle og logg", async () => {
    await asUser(c, w.ole, async () => {
      await c.query("update changes set amount = 25000, title = 'Fjell i stedet for løsmasser' where id = $1", [w.draft1]);
      const r = (await c.query("select * from public.send_change($1)", [w.draft1])).rows[0];
      expect(r.status).toBe("sendt");
      expect(r.sent_by).toBe(w.ole);
      expect(Number(r.before_sum)).toBe(1_000_000); // ingen godkjente endringer ennå
      const rec = await c.query("select user_id, role_at_send from change_recipients where change_id = $1 order by email", [w.draft1]);
      expect(rec.rows).toHaveLength(3);
      expect(rec.rows.find((x) => x.user_id === w.lise)?.role_at_send).toBe("approver");
      const ev = await c.query("select data from events where change_id = $1 and type = 'change.sent'", [w.draft1]);
      expect(ev.rows[0].data).toMatchObject({ amount: 25000, recipients: 3 });
      // Kan ikke sendes to ganger, og kan ikke redigeres etterpå.
      await expectDenied(c, "select public.send_change($1)", [w.draft1]);
      const u = await c.query("update changes set amount = 1 where id = $1", [w.draft1]);
      expect(u.rowCount).toBe(0);
    });
  });

  it("uten beløp kan endringen ikke sendes (0 er lov)", async () => {
    await asUser(c, w.ole, async () => {
      await expectDenied(c, "select public.send_change($1)", [w.draft1]);
      await c.query("update changes set amount = 0 where id = $1", [w.draft1]);
      const r = (await c.query("select status from public.send_change($1)", [w.draft1])).rows[0];
      expect(r.status).toBe("sendt");
    });
  });

  it("ekstern deltaker og andre firmaer kan ikke sende", async () => {
    await asUser(c, w.lise, async () => {
      await expectDenied(c, "select public.send_change($1)", [w.draft1]);
    });
    await asUser(c, w.mads, async () => {
      await expectDenied(c, "select public.send_change($1)", [w.draft1]);
    });
  });
});

describe("registrere svar", () => {
  it("manuelt: intern registrerer at Lise godkjente på telefon, og det logges hvem som registrerte", async () => {
    await asUser(c, w.kari, async () => {
      const r = (await c.query("select * from public.decide_change($1, $2, 'godkjent', 'Godkjent muntlig', 'manual')", [w.sent1, w.lise])).rows[0];
      expect(r.status).toBe("godkjent");
      expect(r.decided_by).toBe(w.lise);
      const ev = await c.query("select data from events where change_id = $1 and type = 'change.decided'", [w.sent1]);
      expect(ev.rows[0].data).toMatchObject({ via: "manual", registered_by: w.kari, status: "godkjent" });
    });
  });

  it("det første svaret gjelder: et nytt svar endrer ingenting", async () => {
    await asUser(c, w.kari, async () => {
      await c.query("select public.decide_change($1, $2, 'godkjent', null, 'manual')", [w.sent1, w.lise]);
      const r = (await c.query("select * from public.decide_change($1, $2, 'avvist', 'Nei', 'manual')", [w.sent1, w.lise])).rows[0];
      expect(r.status).toBe("godkjent");
    });
  });

  it("avvisning krever kommentar", async () => {
    await asUser(c, w.kari, async () => {
      await expectDenied(c, "select public.decide_change($1, $2, 'avvist', '  ', 'manual')", [w.sent1, w.lise]);
    });
  });

  it("ekstern kan ikke registrere svar manuelt, og innloggede kan ikke late som de er bekreftelsessiden", async () => {
    await asUser(c, w.lise, async () => {
      await expectDenied(c, "select public.decide_change($1, $2, 'godkjent', null, 'manual')", [w.sent1, w.lise]);
      await expectDenied(c, "select public.decide_change($1, $2, 'godkjent', null, 'confirm_page')", [w.sent1, w.lise]);
    });
  });

  it("via bekreftelsessiden: bare godkjennere kan svare", async () => {
    await asService(async () => {
      await expectDenied(c, "select public.decide_change($1, $2, 'godkjent', null, 'confirm_page')", [w.sent1, w.ole]);
      const r = (await c.query("select * from public.decide_change($1, $2, 'godkjent', null, 'confirm_page', '10.0.0.1', 'Testleser')", [w.sent1, w.lise])).rows[0];
      expect(r.status).toBe("godkjent");
      expect(r.decision_via).toBe("confirm_page");
      const ev = await c.query("select ip::text, user_agent from events where change_id = $1 and type = 'change.decided'", [w.sent1]);
      expect(ev.rows[0]).toEqual({ ip: "10.0.0.1/32", user_agent: "Testleser" });
    });
  });

  it("to samtidige svar gir ett resultat", async () => {
    const id = await committedSentChange();
    const c2 = await connect();
    try {
      const run = async (cl: Client) => {
        await cl.query("begin");
        await cl.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "service_role" })]);
        await cl.query("set local role service_role");
        return cl;
      };
      await run(c);
      await run(c2);
      const first = c.query("select status from public.decide_change($1, $2, 'godkjent', null, 'confirm_page')", [id, w.lise]);
      await first;
      // Den andre venter på låsen til den første er ferdig.
      const second = c2.query("select status from public.decide_change($1, $2, 'avvist', 'For dyrt', 'confirm_page')", [id, w.lise]);
      await new Promise((r) => setTimeout(r, 150));
      await c.query("commit");
      const r2 = await second;
      await c2.query("commit");
      expect(r2.rows[0].status).toBe("godkjent");
      const final = await c.query("select status, decision_comment from changes where id = $1", [id]);
      expect(final.rows[0]).toEqual({ status: "godkjent", decision_comment: null });
      const n = await c.query("select count(*)::int n from events where change_id = $1 and type = 'change.decided'", [id]);
      expect(n.rows[0].n).toBe(1);
    } finally {
      await c2.end();
    }
  });
});

describe("utkast kan slettes selv om de står i loggen", () => {
  it("sletter utkast", async () => {
    await asUser(c, w.ole, async () => {
      const d = await c.query("delete from changes where id = $1", [w.draft1]);
      expect(d.rowCount).toBe(1);
    });
  });
});
