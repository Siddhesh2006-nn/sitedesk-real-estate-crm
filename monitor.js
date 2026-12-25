const base = "https://automation.example.com/api/v1/";
const authURL = "https://yourprojectreference.supabase.co/rest/v1/rpc/sd_owner";
const active = new Set(["new", "running", "waiting"]);
const key = () => process.env.N8N_API_KEY || "";
function safe(s) {
  return String(s || "")
    .replace(/https?:\/\/\S+/gi, "[URL]")
    .replace(
      /(bearer|token|api[_-]?key|password|authorization)\s*[:=]?\s*\S+/gi,
      "[redacted]",
    )
    .replace(/[a-zA-Z0-9_-]{32,}/g, "[redacted]")
    .slice(0, 400);
}
export function monitor(request = fetch) {
  let catalog = [],
    updated = 0,
    checked = 0,
    pending,
    issue = "",
    retry = 0;
  const runs = new Map();
  async function get(path, k) {
    const res = await request(base + path, {
      headers: { "X-N8N-API-KEY": k },
      redirect: "error",
      signal: AbortSignal.timeout(24000),
    });
    if (!res.ok) throw Error(String(res.status));
    return res.json();
  }
  async function collect(k) {
    if (Date.now() - updated > 60000) {
      let cursor,
        workflows = [];
      do {
        const r = await get(
          "workflows?limit=100&excludePinnedData=true" +
            (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
          k,
        );
        for (const w of r.data) {
          if (!/^RE\s*\|/.test(w.name) || w.isArchived) continue;
          workflows.push({
            id: String(w.id),
            name: w.name,
            active: w.active,
            triggers: (w.activeVersion?.nodes || w.nodes || [])
              .filter((n) => !n.disabled && /trigger$|\.webhook$/i.test(n.type))
              .map((n) => n.name),
          });
        }
        cursor = r.nextCursor;
      } while (cursor);
      catalog = workflows;
      updated = Date.now();
    }
    const ids = new Set(catalog.map((w) => w.id));
    const apply = (x) => {
      const id = String(x.id),
        workflow_id = String(x.workflowId);
      if (!ids.has(workflow_id)) return;
      const err = x.data?.resultData?.error;
      const previous = runs.get(id);
      const observed = Object.keys(x.data?.resultData?.runData || {});
      const triggers = catalog.find((w) => w.id === workflow_id).triggers;
      runs.set(id, {
        id,
        workflow_id,
        status: x.status,
        mode: x.mode,
        started_at: x.startedAt || x.createdAt,
        stopped_at: x.stoppedAt,
        trigger_name:
          triggers.length === 1
            ? triggers[0]
            : triggers.find((n) => observed.includes(n)) ||
              previous?.trigger_name ||
              null,
        inspected: !!x.data || previous?.inspected,
        node: err?.node?.name || previous?.node,
        error: err ? safe(err.message) : previous?.error,
      });
    };
    let cursor,
      overlap = false,
      pages = 0;
    const touched = new Set();
    do {
      const r = await get(
        "executions?limit=100&includeData=false" +
          (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
        k,
      );
      for (const x of r.data) {
        if (runs.has(String(x.id))) overlap = true;
        apply(x);
        touched.add(String(x.id));
      }
      cursor = r.nextCursor;
      pages++;
    } while (cursor && !overlap && (checked || pages < 1));
    const jobs = [...runs.values()]
      .filter(
        (x) =>
          ids.has(x.workflow_id) &&
          ((active.has(x.status) && !touched.has(x.id)) ||
            (["error", "crashed"].includes(x.status) && !x.error) ||
            (!x.trigger_name &&
              !x.inspected &&
              catalog.find((w) => w.id === x.workflow_id)?.triggers.length >
                1)),
      )
      .slice(0, 4);
    await Promise.all(
      jobs.map(async (x) => {
        try {
          apply(
            await get(
              "executions/" +
                encodeURIComponent(x.id) +
                "?includeData=" +
                String(!active.has(x.status)),
              k,
            ),
          );
        } catch {
          if (["error", "crashed"].includes(x.status))
            x.error = "See n8n execution details";
        }
      }),
    );
    if (runs.size > 2000) {
      const old = [...runs.values()]
        .filter((x) => !active.has(x.status))
        .sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
      for (const x of old.slice(0, runs.size - 2000)) runs.delete(x.id);
    }
    checked = Date.now();
    issue = "";
  }
  return async (k) => {
    if (!k) return { state: "unconfigured" };
    if (!pending && Date.now() > retry && Date.now() - checked >= 2300) {
      pending = collect(k)
        .catch((e) => {
          issue = ["401", "403"].includes(e.message)
            ? "denied"
            : e.message === "429"
              ? "limited"
              : "offline";
          retry = Date.now() + (issue === "limited" ? 60000 : 15000);
        })
        .finally(() => (pending = null));
    }
    await pending;
    return {
      state: issue || "live",
      checked,
      catalog,
      runs: [...runs.values()]
        .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))
        .slice(0, 500),
    };
  };
}
const poll = monitor();
export async function feed(req, res) {
  res.setHeader("Content-Type", "application/json");
  const bearer = req.headers.authorization;
  if (!bearer?.startsWith("Bearer ")) return res.writeHead(401).end("{}");
  const r = await fetch(authURL, {
    method: "POST",
    headers: {
      apikey: "sb_publishable_demo_replace_me",
      Authorization: bearer,
      "Content-Type": "application/json",
    },
    body: "{}",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok || (await r.json()) !== true) return res.writeHead(403).end("{}");
  res.end(JSON.stringify(await poll(key())));
}
