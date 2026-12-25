import {
  preview,
  download,
  isPDF,
  validateUploads,
  clearPreview,
} from "/vault.js";
const $ = (s) => document.querySelector(s),
  esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const pages = {
  overview: ["Overview", "Sales workspace", "◈", ""],
  analytics: [
    "Analytics",
    "Analytics",
    "▥",
    "See leads, visits, WhatsApp activity and open human handoffs.",
  ],
  leads: [
    "Leads",
    "Lead pipeline",
    "◫",
    "Capture, qualify and assign leads while keeping pipeline stage separate from follow-up.",
  ],
  newlead: [
    "New lead",
    "New lead",
    "＋",
    "Register an enquiry and record its source.",
  ],
  intake: [
    "Intake & sources",
    "Lead intake",
    "↳",
    "Source attribution, repeat enquiries and rejected events in one place.",
  ],
  projects: [
    "Projects & units",
    "Property inventory",
    "▥",
    "Projects, unit availability and collateral for the sales desk.",
  ],
  inbox: [
    "WhatsApp",
    "WhatsApp workspace",
    "▤",
    "A shared inbox with clear AI and advisor ownership.",
  ],
  files: [
    "Storage Vault",
    "Storage Vault",
    "▧",
    "Browse project collateral and conversation attachments, with their message history.",
  ],
  escalations: [
    "Human Needed",
    "Human Needed",
    "↗",
    "Read the full alert and open the related lead and WhatsApp chat.",
  ],
  visits: [
    "Site visits",
    "Site visit desk",
    "◷",
    "Schedule, reschedule and track Calendar sync independently.",
  ],
  booking: [
    "Customer booking",
    "Book a site visit",
    "⊞",
    "Confirm the project, choose a slot and book.",
  ],
  followups: [
    "Reminders & sends",
    "Reminder and send history",
    "↻",
    "Review follow-ups, queued replies and provider outcomes.",
  ],
  reports: [
    "Emails",
    "Emails",
    "✉",
    "Review daily staff email results and Human Needed alerts.",
  ],
  automation: [
    "Automations & errors",
    "Automation operations",
    "ϟ",
    "Review n8n workflows, recorded activity and incidents.",
  ],
  access: [
    "Access & settings",
    "Access and permissions",
    "⚙",
    "Manage your session and review team access.",
  ],
  newproperty: [
    "Add property",
    "Add property",
    "＋",
    "Create a property listing and review who should hear about it.",
  ],
  propertyannouncements: [
    "Announcement history",
    "Property announcements",
    "↗",
    "Review publication events and announcement readiness.",
  ],
};
const groups = [
  ["Workspace", 0, 6],
  ["Client experience", 6, 11],
  ["Operations", 11, 15],
];
const defaultKeys =
  "leads projects staff site_visits messages tasks followup_log reminder_log error_log workflows units media escalations lead_sources rejected_leads daily_summary_log alert_mail message_files publications outbox".split(
    " ",
  );
let db,
  api,
  tab,
  leadId,
  projectId,
  visitId,
  fileId,
  alertId,
  mailId,
  editId,
  reviewId,
  week = 0,
  agenda = false,
  mailMode = "summary",
  category = "All",
  slots = [],
  attachment = "",
  busy = false,
  noticeTimer,
  errPage = 0,
  bookingDate = "",
  slot = "",
  updated,
  rev = 0;
const same = (a, b) => String(a) === String(b),
  get = (rows, id) => rows.find((x) => same(x.id, id)),
  pick = (rows, id) => get(rows, id) || rows[0],
  recent = (rows, key = "created_at") =>
    [...rows].sort((a, b) => Date.parse(b[key]) - Date.parse(a[key]));
const fmt = (t, o) =>
    t
      ? new Date(t).toLocaleString("en-IN", { ...o, timeZone: "Asia/Kolkata" })
      : "—",
  stamp = (t) =>
    fmt(t, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
  clock = (t) => fmt(t, { hour: "2-digit", minute: "2-digit" }),
  iso = (t) => new Date(+new Date(t) + 19800000).toISOString().slice(0, 10),
  today = () => iso(Date.now()),
  pretty = (d) => fmt(d, { weekday: "short", day: "numeric", month: "short" }),
  rupees = (n) => (n ? "₹" + Number(n).toLocaleString("en-IN") : "—");
const box = (h, b) => `<section class="paper"><h2>${h}</h2>${b}</section>`,
  help = (t) => `<p class="hint">${t}</p>`,
  banner = (h, s) =>
    `<div class="banner"><strong>${h}</strong><span>${s}</span></div>`,
  split = (a, b, room = false) =>
    `<div class="split${room ? " roomy" : ""}">${a + b}</div>`,
  toolbar = (...x) => `<div class="toolbar">${x.join("")}</div>`,
  btn = (label, a, id = "", cls = "") =>
    `<button type="button" class="btn action-btn ${cls}" data-a="${a}" data-id="${esc(id)}">${label}</button>`,
  go = (label, to) => `<a class="btn" href="#${to}">${label}</a>`,
  stat = (k, n, h) =>
    `<div class="stat"><small>${k}</small><b>${n}</b><span>${h}</span></div>`;
const tag = (t) =>
  `<span class="tag ${/^(sent|active|confirmed|completed|published|delivered|read|resolved|ready|success|won|synced|received)$/i.test(t) ? "green" : /fail|error|no_show|cancel|blocked|lost|opted_out/i.test(t) ? "red" : /pending|queued|human|paused|waiting|processing|draft/i.test(t) ? "amber" : "blue"}">${esc(t || "—").replaceAll("_", " ")}</span>`;
const stack = (obj) =>
    `<dl class="kv">${Object.entries(obj)
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v || "—"}</dd></div>`)
      .join("")}</dl>`,
  table = (heads, rows, empty = "No records yet.") =>
    rows.length
      ? `<div class="scroll"><table><thead><tr>${heads
          .split("|")
          .map((h) => `<th>${h}</th>`)
          .join(
            "",
          )}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${v ?? "—"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
      : help(empty);
const desc = (label, body) =>
    `<label class="inputfield"><span>${label}</span>${body}</label>`,
  input = (label, key, value = "", kind = "text", attrs = "") =>
    desc(
      label,
      `<input type="${kind}" name="${key}" value="${esc(value)}" ${attrs}>`,
    ),
  area = (label, key, v = "") =>
    desc(
      label,
      `<textarea name="${key}" rows="3" maxlength="3000">${esc(v)}</textarea>`,
    ),
  select = (label, key, items, value = "", attrs = "") =>
    desc(
      label,
      `<select name="${key}" ${attrs}>${items
        .map((x) => {
          const [id, n] = Array.isArray(x) ? x : [x, x];
          return `<option value="${esc(id)}" ${same(value, id) ? "selected" : ""}>${esc(n)}</option>`;
        })
        .join("")}</select>`,
    ),
  form = (type, body, label, tail = "") =>
    `<form class="form-grid" data-type="${type}">${body}<div class="full"><button class="btn primary">${label}</button> ${tail}</div></form>`;
const lead = () => pick(db.leads, leadId),
  name = (l) => esc(l?.name || l?.phone || "Unknown lead"),
  property = (l) =>
    esc(
      get(db.projects, l?.project_id)?.name ||
        l?.project_interest ||
        "Undecided",
    ),
  link = (id) => btn(name(get(db.leads, id)), "lead", id),
  staff = (id) => esc(get(db.staff, id)?.name || "Unassigned"),
  choices = (rows) => rows.map((x) => [x.id, x.name || x.phone]),
  agents = () => [
    ["", "Unassigned"],
    ...choices(db.staff.filter((x) => x.active)),
  ],
  paused = (l) => Date.parse(l.ai_paused_until) > Date.now(),
  active = (v) => ["booked", "confirmed"].includes(v.status),
  pending = () => db.escalations.filter((x) => !x.resolved_at),
  booked = () =>
    db.site_visits.filter(
      (v) => active(v) && Date.parse(v.visit_at) > Date.now(),
    ),
  syncTag = (v) =>
    tag(v.gcal_event_id ? "Synced" : active(v) ? "Pending" : "No event"),
  closed = (l) => ["won", "lost", "opted_out"].includes(l.status);
function notice(s, bad = false) {
  clearTimeout(noticeTimer);
  const el = $("#notice");
  el.className = bad ? "bad" : "";
  el.textContent = s;
  noticeTimer = setTimeout(() => (el.textContent = ""), 8500);
}
function readable(v) {
  const labels = {
    whatsapp_inbound: "Incoming WhatsApp message",
    website: "Website",
    audit_test: "Audit test",
    asked_for_human: "Buyer requested an advisor",
    action_failed: "Automation could not complete a request",
    stuck: "Conversation needs help",
    negotiation: "Price negotiation",
    invalid_phone: "Invalid phone number",
    missing_phone: "Phone number missing",
    opted_out: "Opted out",
    sitedesk: "SiteDesk",
  };
  const raw = String(v ?? "").trim();
  return Object.hasOwn(labels, raw)
    ? labels[raw]
    : raw.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
}
function messageText(v) {
  return esc(v)
    .replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>")
    .replace(/\r?\n/g, "<br>");
}
function reasonText(v) {
  const raw = String(v || "").trim();
  return (raw.match(/^(?:WHY:|🎯\s*\*?Why:\*?)\s*(.+)$/im)?.[1] || raw).replace(
    /project list UI failed to send/gi,
    "the project list could not be sent",
  );
}
function handoffCard(v) {
  const raw = String(v || "").trim();
  if (!raw) return help("No summary recorded.");
  const [head, ...rest] = raw.split(
    /(?:CONVERSATION\s*\(oldest to latest\):|💬\s*\*?Last messages\*?)/i,
  );
  const why = reasonText(head),
    fields = [],
    other = [];
  for (const line of head
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)) {
    if (/^(WHY:|🎯|👤|📋)/i.test(line)) continue;
    if (/^LEAD:/i.test(line)) {
      for (const part of line.slice(5).split(/,\s*(?=[\w ]+=)/)) {
        const pair = part.trim().match(/^([^=]+)=(.+)$/);
        if (pair && !/^[-—]$/.test(pair[2].trim())) fields.push(pair.slice(1));
      }
    } else if (line.startsWith("•")) {
      const pair = line
        .slice(1)
        .trim()
        .match(/^([^:]+):\s*(.+)$/);
      if (pair) fields.push(pair.slice(1));
      else other.push(line.slice(1));
    } else if (why !== head) other.push(line.replace(/^📝\s*/, ""));
  }
  const turns = [];
  for (const line of rest.join("\n").trim().split("\n")) {
    const m = line.match(
      /^(\d{1,2}\s+\S+\s+\d\d:\d\d)\s+(buyer|ai|advisor|human):\s*(.*)/i,
    );
    if (m) turns.push({ time: m[1], who: m[2].toLowerCase(), text: m[3] });
    else if (turns.length) turns.at(-1).text += "\n" + line;
    else if (line) other.push(line);
  }
  return `<div class="handoff-card"><section><b>Why this needs attention</b><p>${messageText(why)}</p>${other.map((t) => `<p>${messageText(t)}</p>`).join("")}</section>${fields.length ? `<h3>Buyer details at handoff</h3><dl>${fields.map(([k, v]) => `<div><dt>${esc(readable(k))}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}${
    turns.length
      ? `<h3>Conversation · oldest first</h3>${turns
          .map((t) => {
            const failed = /^\[FAILED\]/i.test(t.text);
            return `<div class="handoff-turn ${failed ? "missed" : ""}"><b>${t.who === "ai" ? "AI" : esc(readable(t.who))}</b> <small>${esc(t.time)}</small> ${failed ? tag("Failed") : ""}<p>${messageText(failed ? t.text.replace(/^\[FAILED\]\s*/i, "").replace(/project list sent:/i, "Project list attempted:") : t.text)}</p></div>`;
          })
          .join("")}`
      : ""
  }<details><summary>Original record</summary>${esc(raw)}</details></div>`;
}
function incident(v) {
  const raw = String(v || "Unknown error");
  const tip = /429|rate limit|too many requests/i.test(raw)
    ? "Request limit reached. Check the retry schedule."
    : /401|403|unauthorized|forbidden/i.test(raw)
      ? "Access denied. Ask the administrator to check the connection."
      : /timeout|timed out/i.test(raw)
        ? "The service took too long. Check delivery before retrying."
        : "Check the failed step before retrying.";
  return `<div class="incident">${tip}<details><summary>Technical details</summary>${esc(raw)}</details></div>`;
}
function activity() {
  const rows = [];
  for (const [key, label, to] of [
    ["leads", "Lead created", "leads"],
    ["lead_sources", "Enquiry received", "intake"],
    ["messages", "WhatsApp", "inbox"],
    ["site_visits", "Visit", "visits"],
    ["escalations", "Human Needed", "escalations"],
    ["reminder_log", "Visit reminder", "followups"],
    ["followup_log", "Follow-up", "followups"],
    ["message_files", "Media archived", "files"],
    ["daily_summary_log", "Daily summary", "reports"],
    ["publications", "Listing published", "propertyannouncements"],
    ["error_log", "Workflow error", "automation"],
  ]) {
    for (const x of db[key])
      if (x.created_at)
        rows.push({
          created_at: x.created_at,
          row: [
            stamp(x.created_at),
            go(label, to),
            x.lead_id
              ? link(x.lead_id)
              : esc(
                  x.workflow ||
                    x.subject ||
                    get(db.projects, x.id)?.name ||
                    x.kind ||
                    "—",
                ),
            tag(
              x.status ||
                readable(x.source) ||
                (x.resolved_at ? "Resolved" : "Recorded"),
            ),
          ],
        });
  }
  return box(
    "Automation activity",
    table(
      "Time (IST)|Event|Record|Result",
      recent(rows)
        .slice(0, 12)
        .map((x) => x.row),
    ),
  );
}
function overview() {
  const visits = booked(),
    n = pending().length;
  return (
    toolbar(
      go("Analytics", "analytics"),
      go(`Human Needed (${n})`, "escalations"),
    ) +
    `<div class="metrics">${stat("Active leads", db.leads.filter((l) => !closed(l)).length, db.leads.filter((l) => l.created_at && iso(l.created_at) === today()).length + " new today") + stat("Booked visits", visits.length, "Upcoming site appointments") + stat("Files ready", assets().filter((x) => x.path || x.url).length, "Projects and WhatsApp archive")}</div>` +
    split(
      box(
        "Start here",
        toolbar(
          go("＋ New lead", "newlead"),
          go("WhatsApp", "inbox"),
          go("Site calendar", "visits"),
          go("Emails", "reports"),
          go("Files", "files"),
        ) +
          help(
            "Open a record to review the latest activity. All times are in IST.",
          ),
      ),
      box(
        "Today’s priorities",
        table("What|Next step", [
          [n + " awaiting an advisor", go("Open handoffs", "escalations")],
          [
            visits.filter((v) => !v.gcal_event_id).length +
              " pending calendar sync",
            go("Open calendar", "visits"),
          ],
          [
            db.tasks.filter(
              (x) => x.status === "pending" && Date.parse(x.due) <= Date.now(),
            ).length + " overdue tasks",
            go("Follow-ups", "followups"),
          ],
        ]),
      ),
    ) +
    activity()
  );
}
function chart(rows, key) {
  const counts = new Map();
  for (const x of rows) {
    let k = x[key] || "Unknown";
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return rows.length
    ? `<div class="mini-bars">${[...counts]
        .sort((a, b) => b[1] - a[1])
        .map(
          ([k, v]) =>
            `<div><span>${esc(readable(k))}</span><progress max="${rows.length}" value="${v}"></progress><b>${v}</b></div>`,
        )
        .join("")}</div>`
    : help("No records yet.");
}
function analytics() {
  return (
    `<div class="analytics-kpis">${stat("Leads", db.leads.length, "All enquiries") + stat("Booked visits", booked().length, booked().filter((x) => !x.gcal_event_id).length + " waiting for calendar sync") + stat("WhatsApp chats", new Set(db.messages.map((x) => x.lead_id)).size, "Unique conversations") + stat("Human Needed", pending().length, "Open advisor handoffs")}</div>` +
    split(
      box("Leads by source", chart(db.leads, "source")),
      box("Pipeline stages", chart(db.leads, "status")),
    ) +
    split(
      box("Visit outcomes", chart(db.site_visits, "status")),
      box(
        "Automation activity",
        stack({
          "Staff summary results": db.daily_summary_log.length + "",
          "Reminders and follow-ups":
            db.reminder_log.length + db.followup_log.length + "",
          "Archived files": db.message_files.length + "",
          "WhatsApp messages": db.messages.length + "",
        }),
      ),
    )
  );
}
function leads() {
  const l = lead();
  return (
    split(
      box(
        "Lead list",
        `<input class="search" data-search="tr" placeholder="Find name, property or stage">` +
          table(
            "Lead|Property|Stage",
            db.leads.map((x) => [
              btn(name(x), "lead", x.id),
              property(x),
              tag(x.status),
            ]),
          ) +
          go("＋ New lead", "newlead"),
      ),
      box(
        "Selected lead",
        !l
          ? help("Choose a lead.")
          : stack({
              Name: name(l),
              Project: property(l),
              Source: esc(readable(l.source)),
              Stage: tag(l.status),
              Phone: esc(l.phone),
              Email: esc(l.email),
              Budget: rupees(l.budget_max),
              Notes: messageText(l.notes),
            }) +
              toolbar(
                btn("Edit lead", "edit", l.id),
                btn("Book visit", "book", l.id),
                btn("WhatsApp inbox", "chat", l.id),
                go("Visit calendar", "visits"),
              ),
      ),
      true,
    ) +
    (l
      ? box(
          "Qualification checklist",
          stack({
            Preferences: esc(
              [l.property_type, l.location_pref].filter(Boolean).join(" · "),
            ),
            Timing:
              esc(l.timeline || "Unknown") +
              (l.visit_ready ? " · Ready for visit" : ""),
            Consent: tag(l.opt_in ? "Opted in" : "No consent"),
            Assignment: staff(l.assigned_staff_id),
            Score: esc(l.score),
            Bucket: tag(l.bucket),
          }),
        ) + taskForm(l)
      : "")
  );
}
function newlead() {
  const l = get(db.leads, editId) || {};
  return split(
    box(
      l.id ? "Edit enquiry" : "Enquiry details",
      form(
        "lead",
        input("Lead name", "name", l.name, "text", 'required maxlength="90"') +
          input(
            "Phone with country code",
            "phone",
            l.phone,
            "tel",
            l.id ? "readonly" : "required",
          ) +
          input("Email (optional)", "email", l.email, "email") +
          input("Source", "source", l.source || "Website", "text", "required") +
          select(
            "Project",
            "project_id",
            [["", "Undecided"], ...choices(db.projects)],
            l.project_id,
          ) +
          select(
            "Stage",
            "status",
            "new contacted qualifying visit_booked visited negotiation won lost opted_out".split(
              " ",
            ),
            l.status,
          ) +
          input(
            "Minimum budget (₹ lakh)",
            "budget_min",
            l.budget_min / 1e5 || "",
            "number",
            'min="0" step=".01"',
          ) +
          input(
            "Maximum budget (₹ lakh)",
            "budget_max",
            l.budget_max / 1e5 || "",
            "number",
            'min="0" step=".01"',
          ) +
          input("Location", "location_pref", l.location_pref) +
          input("Property type", "property_type", l.property_type) +
          select(
            "Advisor",
            "assigned_staff_id",
            agents(),
            l.assigned_staff_id,
          ) +
          select(
            "Purchase timeline",
            "timeline",
            [["", "Unknown"], "0-3m", "3-6m", "6m+"],
            l.timeline,
          ) +
          select(
            "Ready for visit",
            "visit_ready",
            [
              ["false", "No"],
              ["true", "Yes"],
            ],
            String(!!l.visit_ready),
          ) +
          area("Notes", "notes", l.notes),
        l.id ? "Save changes" : "Create lead",
        go("Back to leads", "leads"),
      ),
    ),
    box(
      "What happens next",
      stack({
        Intake: "The enquiry and source are saved in Supabase.",
        Duplicate:
          "A repeat phone logs a new source against the existing lead.",
        WhatsApp: "Manual leads start without outreach consent.",
        Assignment: "Review the assigned advisor in Leads.",
      }),
    ),
    true,
  );
}
function intake() {
  return (
    box(
      "Incoming enquiries",
      help(
        "Each row is an event. A buyer who sends three WhatsApp messages can appear three times.",
      ) +
        table(
          "Time (IST)|Lead|Source|Reference ID",
          db.lead_sources.map((x) => [
            stamp(x.created_at),
            link(x.lead_id),
            esc(readable(x.source)),
            x.source_ref
              ? `<code>${esc(x.source_ref)}</code>`
              : `<small>Not supplied</small>`,
          ]),
        ),
    ) +
    split(
      box(
        "Events by source",
        help("Counts include repeat enquiries.") +
          chart(db.lead_sources, "source"),
      ) +
        box(
          "What is a reference ID?",
          help(
            "The original source can send a tracking code with an enquiry. Use it to find the matching submission in that system. A blank ID means no code was recorded. The enquiry can still be valid.",
          ) +
            banner(
              "Demo example",
              "A website form sends WEB-1042. Search the website’s form records for WEB-1042 to check that submission.",
            ),
        ),
      box(
        "Rejected events · " + db.rejected_leads.length,
        help(
          "These submissions were flagged during intake. Review the reason and correct the source before trying again. These are separate from failed WhatsApp deliveries.",
        ) +
          banner(
            "Demo example",
            "A website enquiry with a missing phone number could be rejected. Check the original form for the correct number.",
          ) +
          table(
            "Received|Source|Reason",
            db.rejected_leads.map((x) => [
              stamp(x.created_at),
              esc(readable(x.source)),
              esc(readable(x.reason)),
            ]),
            "No rejected enquiries.",
          ),
      ),
    )
  );
}

function propText(p) {
  return `New property: ${p.name} in ${p.location}. ${(p.property_types || []).join(", ")} homes from ${rupees(p.price_min)}. Reply if you’d like more details or a site visit.`;
}
function projectFiles(p) {
  const files = assets().filter((f) => f.pid === p.id);
  return box(
    "Project photos & brochures",
    table(
      "File|Type|Actions",
      files.map((f) => [
        esc(f.label),
        f.demoURL ? tag("Demo image") : tag(isPDF(f) ? "PDF" : f.type),
        toolbar(
          btn("Preview", "file", f.id),
          f.path || f.url
            ? btn(isPDF(f) ? "Download PDF" : "Download", "download", f.id)
            : "",
        ),
      ]),
      "No photos or brochures uploaded yet.",
    ) +
      (api
        ? form(
            "moreFiles",
            '<input type="hidden" name="project_id" value="' +
              esc(p.id) +
              '">' +
              input(
                "Add photos or PDFs · 10 MB per file",
                "media",
                "",
                "file",
                'required multiple accept="image/png,image/jpeg,application/pdf"',
              ) +
              '<p class="full uploadNames" role="status"></p>',
            "Upload files",
            btn("Open in Storage Vault", "projectFiles", p.id),
          )
        : ""),
  );
}
function projects() {
  const p = pick(db.projects, projectId);
  return (
    box(
      "Property announcements",
      toolbar(
        go("＋ Add property", "newproperty"),
        go("Announcement history", "propertyannouncements"),
      ) +
        help(
          "Save a private draft, review it and publish the listing to inventory.",
        ),
    ) +
    box(
      "Properties",
      table(
        "Property|Locality|Unit type|Status|",
        db.projects.map((x) => [
          esc(x.name),
          esc(x.location),
          esc(x.property_types?.join(", ")),
          tag(x.active ? "Published" : "Draft") +
            (x.demo_data ? " " + tag("Demo inventory") : ""),
          btn("Open", "project", x.id),
        ]),
      ),
    ) +
    (p
      ? split(
          box(
            esc(p.name),
            `<div class="property"><span>${esc(p.city)} · ${esc(p.location)}</span><b>${rupees(p.price_min)} – ${rupees(p.price_max)}</b></div>` +
              stack({
                Address: esc(p.address),
                RERA: esc(p.rera_no),
                Possession: esc(p.possession),
                Highlights: esc(p.highlights),
              }) +
              toolbar(
                p.active
                  ? btn("Book a visit", "projectBook", p.id)
                  : btn("Review draft", "review", p.id),
                btn("View collateral", "projectFiles", p.id),
              ),
          ),
          box(
            "Unit availability",
            table(
              "Type|Carpet ft²|Price|Available",
              db.units
                .filter((x) => x.project_id === p.id)
                .map((x) => [
                  esc(x.unit_type),
                  esc(x.carpet_sqft),
                  rupees(x.price),
                  btn(esc(x.available_count ?? "Set count"), "units", x.id),
                ]),
            ) + help("Select an available count to update inventory."),
          ),
        ) + projectFiles(p)
      : "")
  );
}
function newproperty() {
  const p = get(db.projects, reviewId);
  if (!p)
    return split(
      box(
        "Property details",
        form(
          "property",
          input(
            "Property name",
            "name",
            "",
            "text",
            'required maxlength="85"',
          ) +
            input("City", "city", "", "text", "required") +
            input("Locality", "location", "", "text", "required") +
            select("Unit type", "unit_type", [
              "3 BHK",
              "2 BHK",
              "1 BHK",
              "4 BHK",
              "Plot",
              "Commercial",
            ]) +
            input(
              "Starting price (₹ lakh)",
              "min_price",
              "",
              "number",
              'required min="1" step=".01"',
            ) +
            input(
              "Maximum price (₹ lakh)",
              "max_price",
              "",
              "number",
              'min="1" step=".01"',
            ) +
            input(
              "Available units",
              "units",
              "",
              "number",
              'required min="1" max="9999"',
            ) +
            input("RERA number", "rera_no") +
            input(
              "Photos and brochure",
              "media",
              "",
              "file",
              'multiple accept="image/png,image/jpeg,application/pdf"',
            ) +
            '<p class="full uploadNames" role="status">PNG, JPEG or PDF · 10 MB per file</p>' +
            area("Highlights", "highlights"),
          "Save draft and review",
          go("Back to Projects", "projects"),
        ),
      ),
      box(
        "What happens on publish",
        stack({
          "1. Save a draft": "Review location, price and availability.",
          "2. Check consent":
            "General WhatsApp consent does not establish marketing consent.",
          "3. Publish":
            "Make the listing available for bookings. RE 10 remains in dry-run mode.",
        }),
      ),
      true,
    );
  return (
    box(
      "Review " + esc(p.name),
      stack({
        Location: esc(p.location + ", " + p.city),
        Units: db.units
          .filter((x) => x.project_id === p.id)
          .map(
            (x) => esc(x.unit_type) + " · " + x.available_count + " available",
          )
          .join(", "),
        Price: rupees(p.price_min) + " – " + rupees(p.price_max),
        Files: db.media
          .filter((x) => x.project_id === p.id)
          .map((x) => esc(x.caption))
          .join(", "),
        State: tag(p.active ? "Published" : "Draft"),
      }),
    ) +
    projectFiles(p) +
    split(
      box("Announcement preview", banner("Draft message", esc(propText(p)))),
      box(
        "Eligible audience",
        stack({
          "General WhatsApp opt-ins": String(
            db.leads.filter((x) => x.opt_in).length,
          ),
          "Verified marketing permissions": "None recorded",
        }) + help("RE 10 is a dry run. Publishing does not send messages."),
      ),
    ) +
    box(
      "Publish property",
      toolbar(
        p.active
          ? tag("Published")
          : btn("Publish without announcement", "publish", p.id, "primary"),
        btn("Start another draft", "newDraft"),
        go("Announcement history", "propertyannouncements"),
      ),
    )
  );
}
function propertyannouncements() {
  return box(
    "Publication history",
    table(
      "Published|Property|Message preview|Dispatch",
      db.publications.map((x) => [
        stamp(x.created_at),
        btn(esc(get(db.projects, x.id)?.name), "project", x.id),
        messageText(x.body),
        tag("No send · dry run"),
      ]),
      "No properties published through this desk yet.",
    ) + go("＋ Add property", "newproperty"),
  );
}
function assets() {
  return [
    ...db.media.map((m) => ({
      id: "p" + m.id,
      label: m.caption || m.tag || m.kind,
      type: m.kind,
      demoURL: /^https:\/\/placehold\.co\/\d+x\d+\/png\?/.test(m.url)
        ? m.url
        : null,
      src: "Projects",
      pid: m.project_id,
      path: m.url?.startsWith("storage:") ? m.url.slice(8) : null,
      url: m.url?.startsWith(
        "https://yourprojectreference.supabase.co/storage/v1/object/public/",
      )
        ? m.url
        : null,
    })),
    ...db.message_files.map((f) => ({
      id: "m" + f.id,
      label: f.path.split("/").pop(),
      type: f.mime || f.kind,
      path: f.path,
      src: "WhatsApp archive",
      sid: f.sid,
      lid: f.lead_id,
    })),
  ];
}
function files() {
  const all = assets(),
    rows = all.filter(
      (x) => category === "All" || x.src === category || x.pid === category,
    ),
    f = pick(rows, fileId),
    uses = f
      ? db.messages.filter((m) =>
          f.sid
            ? m.wa_message_id === f.sid
            : (m.wa_message_id &&
                db.outbox.some(
                  (o) =>
                    o.wa_message_id === m.wa_message_id &&
                    "p" + o.media_id === f.id,
                )) ||
              (f.url && m.body?.includes(f.url)),
        )
      : [];
  return (
    split(
      box(
        "Storage Vault",
        toolbar(
          ...["All", "Projects", "WhatsApp archive"].map((x) =>
            btn(x, "filter", x, x === category ? "primary" : ""),
          ),
        ) +
          table(
            "File|Type|Source|State",
            rows.map((a) => [
              btn(esc(a.label), "file", a.id),
              esc(a.type),
              esc(a.src),
              tag(
                a.demoURL
                  ? "Demo image"
                  : a.path || a.url
                    ? "Ready"
                    : "Unavailable",
              ),
            ]),
          ),
      ),
      box(
        "Selected file",
        f
          ? `<div class="asset-preview" data-asset="${esc(f.id)}"></div><strong>${esc(f.label)}</strong>${f.demoURL ? help("Demo placeholder supplied with the project. Upload a property photo in Projects & units.") : ""}` +
              stack({
                Source: f.src,
                Project: esc(get(db.projects, f.pid)?.name),
                "File type": esc(f.type),
                Attribution: uses.length + " matching messages",
              }) +
              toolbar(
                f.path || f.url
                  ? btn(
                      isPDF(f) ? "Download PDF" : "Download file",
                      "download",
                      f.id,
                      "primary",
                    )
                  : "",
                f.src === "Projects" &&
                  get(db.projects, f.pid)?.active &&
                  (f.path || f.url)
                  ? btn("Attach to draft", "attach", f.id)
                  : "",
                go("WhatsApp draft", "inbox"),
              )
          : help("No file selected."),
      ),
      true,
    ) +
    box(
      "Who sent it, and to whom",
      table(
        "From|To|Message|Outcome",
        uses.map((x) => [
          x.direction === "in" ? link(x.lead_id) : "Sales desk",
          x.direction === "out" ? link(x.lead_id) : "Sales desk",
          btn("Open conversation", "chat", x.lead_id),
          tag(x.status),
        ]),
        "No verified message link for this file.",
      ),
    ) +
    box("Draft attachments", draft())
  );
}
function draft() {
  const a = get(assets(), attachment);
  return a
    ? toolbar(esc(a.label), btn("Remove", "detach"))
    : help("No files attached.");
}
async function assetUrl(f) {
  if (f.url) return f.url;
  const { data, error } = await api.client.storage
    .from("re-media")
    .createSignedUrl(f.path, 900);
  if (error) throw error;
  return data.signedUrl;
}
const drafts = new Map(),
  notes = new Map();
function chatSummary(l, can) {
  const s = get(db.chat_summary || [], l.id);
  const issue = recent(db.escalations || []).find(
    (x) => same(x.lead_id, l.id) && !x.resolved_at,
  );
  const visit = (db.site_visits || [])
    .filter(
      (x) =>
        same(x.lead_id, l.id) &&
        ["booked", "confirmed", "rescheduled"].includes(x.status) &&
        Date.parse(x.visit_at) > Date.now(),
    )
    .sort((a, b) => Date.parse(a.visit_at) - Date.parse(b.visit_at))[0];
  const pending = db.outbox?.some(
    (x) =>
      same(x.lead_id, l.id) &&
      ["queued", "processing", "sending"].includes(x.status),
  );
  const waiting =
    s?.buyer_at &&
    (!s.reply_at || Date.parse(s.buyer_at) > Date.parse(s.reply_at));
  const next =
    l.status === "opted_out"
      ? "Buyer opted out. Do not message."
      : !l.opt_in
        ? "Confirm consent before messaging."
        : pending
          ? "A reply is in progress. Check delivery before sending again."
          : issue
            ? "An advisor needs to review the open request."
            : waiting
              ? can
                ? "The buyer wrote last. Check whether they need a reply."
                : "Review the last buyer message. The reply window is closed."
              : visit
                ? "Prepare for the upcoming visit."
                : !s
                  ? "No conversation recorded yet."
                  : "Wait for the buyer’s next message.";
  const budget =
    l.budget_min && l.budget_max
      ? rupees(l.budget_min) + " – " + rupees(l.budget_max)
      : l.budget_max
        ? "Up to " + rupees(l.budget_max)
        : l.budget_min
          ? "From " + rupees(l.budget_min)
          : "Budget unknown";
  const row = (title, value, time) =>
    value
      ? `<div class="brief-row"><b>${title}</b><p>${value}</p>${time ? `<small>${stamp(time)}</small>` : ""}</div>`
      : "";
  const quote = (v) =>
    v ? `“${esc(v.slice(0, 156).trim())}${v.length > 156 ? "…" : ""}”` : "";
  return `<section class="brief" data-lead="${esc(l.id)}"><header><h3>Chat summary</h3><strong>${name(l)}</strong><small>${s ? `${s.message_count} messages · ${stamp(s.latest_at)}` : "No sent or received messages"}</small></header>
<div class="brief-next"><b>Next step</b><p>${next}</p></div>
${row("Buyer preferences", [property(l), esc(l.property_type), esc(l.location_pref), budget, esc(l.timeline)].filter(Boolean).join(" · "))}
${row("Open request", esc(reasonText(issue?.summary || readable(issue?.reason))), issue?.created_at)}
${row("Upcoming visit", visit && esc(get(db.projects, visit.project_id)?.name || visit.status), visit?.visit_at)}
${row("Advisor note", esc(l.sd_handoff))}
${row("Topics discussed", s?.topics?.map((x) => esc(x)).join(" · "))}
${row("Last buyer message", quote(s?.buyer), s?.buyer_at)}
${row("Last sent reply", quote(s?.reply), s?.reply_at)}
${row("Earlier request", s?.earlier !== s?.buyer && quote(s?.earlier))}
</section>`;
}
function inbox() {
  const l = lead(),
    all = assets(),
    threads = db.leads
      .map((x) => {
        const m = db.messages.find((m) => m.lead_id === x.id);
        return `<button class="thread ${x === l ? "selected" : ""}" data-a="chat" data-id="${esc(x.id)}"><span class="avatar">${name(x).slice(0, 1)}</span><span>${name(x)}<small>${esc((m?.body || m?.msg_type || x.phone).slice(0, 45))}</small></span><em>${clock(m?.created_at)}</em></button>`;
      })
      .join("");
  if (!l) return box("WhatsApp", go("＋ New lead", "newlead"));
  let day = "";
  const conversation = db.messages
    .filter((m) => m.lead_id === l.id)
    .reverse()
    .map((m) => {
      const mediaId =
          m.media_id ||
          (m.wa_message_id &&
            db.outbox.find((o) => o.wa_message_id === m.wa_message_id)
              ?.media_id),
        f = all.find(
          (a) => (a.sid && a.sid === m.wa_message_id) || a.id === "p" + mediaId,
        ),
        date = iso(m.created_at),
        header =
          day === date
            ? ""
            : `<span class="datechip">${pretty(date)} · ${date.slice(0, 4)}</span>`;
      day = date;
      const advisor = db.outbox?.some(
        (o) =>
          o.lead_id === l.id &&
          (m.wa_message_id
            ? o.wa_message_id === m.wa_message_id
            : o.id === m.id),
      );
      return (
        header +
        `<article class="bubble ${m.direction === "out" ? "ours" : "their"}">${f ? btn(esc(f.type) + " · View file", "file", f.id) : ""}${messageText(m.body || readable(m.template_name || m.msg_type))}<small>${m.direction === "out" ? (advisor ? "Advisor · " : "Automation · ") : ""}${clock(m.created_at)} · ${esc(m.status)}</small></article>`
      );
    })
    .join("");
  const can =
    !db.live ||
    (l.opt_in &&
      l.status !== "opted_out" &&
      Date.parse(l.last_inbound_at) > Date.now() - 86400000);
  return (
    `<div class="wa ${db.live ? "with-brief" : ""}"><div class="threads"><div class="wahead"><b>WhatsApp</b>${tag(db.leads.length + " contacts")}</div><input data-search=".thread" placeholder="Search chats">${threads}</div><div class="conversation"><div class="wahead"><div><b>${name(l)}</b><small>${esc(l.phone)} · ${staff(l.assigned_staff_id)}</small></div>${btn(paused(l) ? "Resume AI" : "Take over · 24h", "pause", l.id)}</div><div class="talk">${conversation || help("No messages yet.")}</div><div><div class="wa-info">${paused(l) ? "Advisor until " + stamp(l.ai_paused_until) : "AI active"} · ${can ? "Sending a reply pauses AI for 24h." : !l.opt_in || l.status === "opted_out" ? "Consent required. Draft only." : "Draft only. A new buyer message opens a 24h reply window."}</div><form class="compose" data-type="message">${btn("＋ File", "pickFile")}<input class="replybox" name="body" placeholder="Write a reply" maxlength="${attachment ? 850 : 1500}" ${attachment ? "" : "required"}><button class="btn primary" ${can ? "" : "disabled"}>${db.live ? "Send WhatsApp" : "Simulate reply"}</button></form></div></div>${db.live ? chatSummary(l, can) : ""}</div>` +
    (db.live
      ? box(
          "Private handoff",
          `<form data-type="handoff"><textarea class="search" name="note" maxlength="800" placeholder="What did you agree with the buyer? What should happen next?">${esc(notes.get(l.id) ?? l.sd_handoff ?? "")}</textarea><div class="toolbar"><button class="btn">Save note</button><small>Shared with AI on the next AI-handled message. Never sent as a reply.</small></div></form>`,
        )
      : "") +
    box(
      "Conversation details",
      toolbar(
        btn("Open lead", "lead", l.id),
        btn("Book visit", "book", l.id),
        go("Human Needed", "escalations"),
        go("Storage Vault", "files"),
      ) +
        (attachment ? draft() : "") +
        help(
          paused(l)
            ? "AI paused until " + stamp(l.ai_paused_until)
            : "No AI pause recorded.",
        ),
    )
  );
}
function mailBody(x) {
  if (!x?.body_html) return "";
  const doc = new DOMParser().parseFromString(x.body_html, "text/html");
  doc
    .querySelectorAll("script,style,head,iframe,object")
    .forEach((n) => n.remove());
  doc
    .querySelectorAll("br,p,div,tr,li,h1,h2,h3")
    .forEach((n) => n.append("\n"));
  doc.querySelectorAll("td,th").forEach((n) => n.append("  "));
  const email = doc.body.textContent.replace(/\n\s*\n/g, "\n\n").trim();
  return box(
    "Full email · " + esc(x.subject),
    `<div class="full-email-body">${email
      .split(/\n{2,}/)
      .map((line) => `<p>${messageText(line)}</p>`)
      .join("")}</div>`,
  );
}
function escalations() {
  const rows = [...db.escalations].sort(
      (a, b) => Number(!!a.resolved_at) - Number(!!b.resolved_at),
    ),
    x = pick(rows, alertId),
    l = get(db.leads, x?.lead_id),
    mail = get(db.alert_mail, x?.id);
  return (
    box(
      "Human Needed · advisor queue",
      table(
        "Time (IST)|Lead|Reason|Status",
        rows.map((h) => [
          stamp(h.created_at),
          btn(name(get(db.leads, h.lead_id)), "alert", h.id),
          esc(readable(h.reason)),
          tag(h.resolved_at ? "Resolved" : "Needs human"),
        ]),
        "No advisor requests yet.",
      ),
    ) +
    (x
      ? (mail?.body_html
          ? `<details class="archive-copy"><summary>View archived notification email</summary>${mailBody(mail)}</details>`
          : "") +
        box(
          "Human Needed · alert detail",
          banner(
            x.resolved_at ? "Resolved" : "A buyer needs a person",
            esc(readable(x.reason)),
          ) +
            stack({
              Lead: name(l),
              Project: property(l),
              "Time (IST)": stamp(x.created_at),
              "WhatsApp control": paused(l || {})
                ? "Advisor takeover"
                : "No pause recorded",
              "Notification recorded": stamp(x.notified_at),
              "Email archive": mail
                ? "Captured after Gmail send"
                : "Original email unavailable",
            }) +
            handoffCard(x.summary) +
            toolbar(
              btn("Open WhatsApp conversation", "chat", x.lead_id),
              btn("Open lead", "lead", x.lead_id),
              x.resolved_at ? "" : btn("Mark resolved", "resolve", x.id),
            ) +
            form(
              "assign",
              select(
                "Advisor",
                "assigned_staff_id",
                agents(),
                l?.assigned_staff_id,
              ) +
                `<input type="hidden" name="lead_id" value="${esc(x.lead_id)}">`,
              "Assign advisor",
            ),
        )
      : "")
  );
}
function reports() {
  const x = get(db.daily_summary_log, mailId);
  return (
    box(
      "Automation emails",
      toolbar(
        btn(
          "Daily summaries",
          "mailMode",
          "summary",
          mailMode === "summary" ? "primary" : "",
        ),
        btn(
          `Human Needed (${pending().length})`,
          "mailMode",
          "handoff",
          mailMode === "handoff" ? "primary" : "",
        ),
      ),
    ) +
    (mailMode === "handoff"
      ? escalations()
      : box(
          "Daily summaries",
          table(
            "Date|Subject|Staff member|Status|",
            db.daily_summary_log.map((m) => [
              esc(m.summary_date),
              esc(m.subject),
              staff(m.staff_id),
              tag(m.status),
              btn("View message", "mail", m.id),
            ]),
          ),
        ) +
        (x?.error ? box("Email error", incident(x.error)) : "") +
        mailBody(x))
  );
}

function visits() {
  const d = new Date(today() + "T00:00:00Z"),
    start = d.getTime() + (week * 7 - ((d.getUTCDay() + 6) % 7)) * 86400000,
    days = Array.from({ length: 7 }, (_, i) => iso(start + i * 86400000));
  const all = [...db.site_visits].sort(
      (a, b) => Date.parse(a.visit_at) - Date.parse(b.visit_at),
    ),
    rows = all.filter((x) => days.includes(iso(x.visit_at))),
    v = get(all, visitId) || rows[0] || all.at(-1);
  const grid = `<div class="week-grid">${days
    .map(
      (day) =>
        `<div class="daybox ${day === today() ? "today" : ""}"><h3>${pretty(day)}</h3>${rows
          .filter((x) => iso(x.visit_at) === day)
          .map(
            (x) =>
              `<button class="cal-event" data-a="visit" data-id="${x.id}"><b>${clock(x.visit_at)}</b><span>${name(get(db.leads, x.lead_id))}</span><small>${esc(x.status)}</small></button>`,
          )
          .join("")}</div>`,
    )
    .join("")}</div>`;
  const list = (items) =>
    table(
      "Time (IST)|Lead|Project|Visit|Calendar",
      items.map((x) => [
        stamp(x.visit_at),
        btn(name(get(db.leads, x.lead_id)), "visit", x.id),
        property(x),
        tag(x.status),
        syncTag(x),
      ]),
      "No visits this week.",
    );
  return (
    box(
      "Site visit calendar · IST",
      toolbar(
        btn("‹ Prev", "week", -1),
        btn("This week", "week", 0),
        btn("Next ›", "week", 1),
        `<strong>${pretty(days[0])} – ${pretty(days[6])}</strong>`,
        btn(agenda ? "Calendar" : "Agenda", "agenda"),
        go("Customer booking", "booking"),
      ) + (agenda ? list(rows) : grid),
    ) +
    split(
      box(
        "Selected visit",
        v
          ? stack({
              "Lead / project": link(v.lead_id) + " · " + property(v),
              Slot: stamp(v.visit_at) + " IST",
              Status: tag(v.status),
              "Google Calendar": syncTag(v),
              Notes: messageText(v.notes),
              Reminder: db.reminder_log
                .filter((x) => x.visit_id === v.id)
                .map((x) => tag(x.kind + " · " + x.status))
                .join(" "),
            }) +
              toolbar(
                ...(active(v)
                  ? [
                      btn("Reschedule", "reschedule", v.id),
                      ...["confirmed", "completed", "no_show", "cancelled"]
                        .filter((s) => v.status !== s)
                        .map((s) =>
                          btn(
                            {
                              confirmed: "Confirm",
                              completed: "Completed",
                              no_show: "No show",
                              cancelled: "Cancel",
                            }[s],
                            "result",
                            s + "|" + v.id,
                          ),
                        ),
                    ]
                  : []),
                go("Send history", "followups"),
              )
          : help("Select a visit."),
      ),
      box(
        "How the calendar updates",
        help(
          "RE 08 records customer bookings. RE 06 checks calendar sync every five minutes. RE 03 checks reminders separately. A booking can exist before a calendar event is recorded.",
        ),
      ),
    ) +
    box("All visits", list(all.reverse()))
  );
}
function booking() {
  const projects = db.projects.filter((x) => x.active !== false),
    p = pick(projects, projectId),
    l = lead();
  if (!l || !p)
    return box(
      "Book a visit",
      help("Choose an active project and a lead first.") +
        go("Leads", "leads") +
        go("Projects", "projects"),
    );
  return `<div class="customer">${box("Choose a visit", form("slots", select("Lead", "lead_id", choices(db.leads), l.id) + select("Project", "project_id", choices(projects), p.id) + input("Visit date · IST", "date", bookingDate || today(), "date", `required min="${today()}"`), "Check availability", btn("Create booking link", "bookingLink")) + '<div id="bookingLink"></div>')}${slots.length ? box("Available times · IST", `<div class="slots">${slots.map((x) => btn(clock(x.slot_at), "slot", x.slot_at, x.slot_at === slot ? "primary" : "")).join("")}</div>` + (slot ? form("book", area("Visit notes", "notes"), "Confirm visit") : help("Select a time to continue."))) : ""}${box("Booking details", help("Availability is checked again when you confirm. A new booking for the same lead and project reschedules their upcoming visit."))}</div>`;
}
function taskForm(l) {
  return box(
    "Add follow-up",
    form(
      "task",
      `<input type="hidden" name="lead_id" value="${esc(l.id)}">` +
        input("Task", "task", "", "text", "required") +
        input("Due · IST", "due", "", "datetime-local", "required"),
      "Add task",
      go("Follow-ups", "followups"),
    ),
  );
}
function followups() {
  return (
    box(
      "Advisor tasks",
      table(
        "Lead|Task|Due (IST)|Status|",
        db.tasks.map((x) => [
          link(x.lead_id),
          esc(readable(x.stage_key)),
          stamp(x.due),
          tag(x.status),
          x.status === "pending" ? btn("Done", "done", x.id) : "",
        ]),
      ),
    ) +
    box(
      "Visit reminders",
      table(
        "Time|Lead|Reminder|Workflow|Provider",
        db.reminder_log.map((x) => [
          stamp(x.created_at),
          link(get(db.site_visits, x.visit_id)?.lead_id),
          esc(readable(x.kind)),
          tag(x.status),
          tag(
            x.wa_message_id
              ? db.messages.find((m) => m.wa_message_id === x.wa_message_id)
                  ?.status
              : null,
          ),
        ]),
      ),
    ) +
    box(
      "Follow-up drip",
      table(
        "Time|Lead|Stage|Template|Result",
        db.followup_log
          .filter((x) => !x.due)
          .map((x) => [
            stamp(x.created_at),
            link(x.lead_id),
            esc(readable(x.stage_key)),
            esc(readable(x.template_key)),
            tag(x.status),
          ]),
      ),
    ) +
    box(
      "WhatsApp send history",
      table(
        "Time|Lead|Message|Status",
        db.messages
          .filter((m) => m.direction === "out")
          .map((m) => [
            stamp(m.created_at),
            btn(name(get(db.leads, m.lead_id)), "chat", m.lead_id),
            `<details class="sent-copy"><summary>${esc((m.body || readable(m.template_name) || "Media").slice(0, 85))}${m.body?.length > 85 ? "…" : ""}</summary>${messageText(m.body || readable(m.template_name) || "Media")}</details>`,
            tag(m.status),
          ]),
      ),
    )
  );
}
function heartbeat() {
  const t = db.workflows.find((x) => x.last_poll)?.last_poll;
  return t
    ? "n8n reply queue · " +
        (Date.now() - Date.parse(t) > 150000 ? "Last check overdue · " : "") +
        fmt(t, { hour: "2-digit", minute: "2-digit", second: "2-digit" }) +
        " IST"
    : "Waiting for n8n reply queue";
}

let stream = { state: "connecting" },
  runFilter = "",
  statusFilter = "",
  runPage = 0,
  polling = false;
const runTime = (t) =>
  fmt(t, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
function renderFeed() {
  const directory = stream.catalog?.length
    ? stream.catalog.map((w) => ({ ...get(db.workflows, w.id), ...w }))
    : db.workflows;
  const combined = new Map((db.runs || []).map((x) => [x.id, x]));

  for (const x of stream.runs || []) combined.set(x.id, x);
  const mapped = new Map(db.error_log.map((x) => [String(x.execution_id), x]));
  const runs = recent([...combined.values()], "started_at");
  const matches = runs.filter(
    (x) =>
      (!runFilter || x.workflow_id === runFilter) &&
      (!statusFilter || x.status === statusFilter),
  );
  const active = runs.filter((x) =>
    ["running", "new", "waiting"].includes(x.status),
  );
  const failed = runs.filter((x) => ["error", "crashed"].includes(x.status));
  const status = {
    connecting: "Connecting to n8n…",
    live: "Live · n8n API checked " + runTime(stream.checked) + " IST",
    unconfigured:
      "Supabase events connected · n8n API key needed for full coverage",
    denied: "n8n access denied · check workflow and execution permissions",
    limited: "Rate limited · retrying in one minute",
    offline: "n8n unavailable · showing last known runs",
  }[stream.state];
  const runLink = (w, id) =>
    `<a target="_blank" rel="noopener noreferrer" href="https://automation.example.com/workflow/${encodeURIComponent(w)}${id ? "/executions/" + encodeURIComponent(id) : ""}">${id ? "#" + esc(id) : esc(get(directory, w)?.name || w)}</a>`;
  const runRows = matches.slice(runPage * 20, runPage * 20 + 20).map((x) => {
    const w = get(directory, x.workflow_id),
      err = mapped.get(x.id);
    const problem = x.error || err?.message;
    return [
      runLink(x.workflow_id, x.id),
      esc(w?.name || x.workflow_id),
      esc(x.trigger_name || x.mode || "—") +
        (x.trigger_name ? `<br>${tag(x.mode)}` : ""),
      runTime(x.started_at),
      x.stopped_at
        ? Math.max(
            0,
            (Date.parse(x.stopped_at) - Date.parse(x.started_at)) / 1000,
          ).toFixed(1) + "s"
        : "—",
      tag(x.status),
      problem
        ? `<b>${esc(x.node || err?.node)}</b><br>${incident(problem)}`
        : "—",
    ];
  });
  const pages = Math.max(1, Math.ceil(matches.length / 20));
  return (
    `<section class="live-panel"><div><b>${status}</b><small>${heartbeat()}</small></div>${btn("Check now", "checkRuns")}</section>` +
    `<div class="analytics-kpis">${stat("Workflows", directory.length, directory.filter((w) => w.active).length + " published") + stat("Recent runs", runs.length, "Loaded history") + stat("In progress", active.length, "Including waits") + stat("Failed", failed.length, "In loaded history")}</div>` +
    box(
      "Execution stream",
      toolbar(
        select(
          "Workflow",
          "workflowFilter",
          [["", "All workflows"], ...choices(directory)],
          runFilter,
        ),
        select(
          "Status",
          "statusFilter",
          [
            ["", "All statuses"],
            "new",
            "running",
            "waiting",
            "success",
            "error",
            "crashed",
            "canceled",
            "unknown",
          ],
          statusFilter,
        ),
        runPage > 0 ? btn("‹ Previous", "runPage", -1) : "",
        `Page ${runPage + 1} of ${pages}`,
        runPage + 1 < pages ? btn("Next ›", "runPage", 1) : "",
      ) +
        table(
          "Run|Workflow|Trigger|Started (IST)|Duration|Status|Error",
          runRows,
          "No matching runs.",
        ),
    ) +
    box(
      "n8n workflows",
      help(
        stream.state === "live"
          ? "Definitions refresh every minute. Open a run for its full trace."
          : "Definitions last checked " +
              stamp(directory[0]?.checked_at) +
              " IST. Supabase error records continue to update.",
      ) +
        table(
          "Workflow|Triggers|Publication|Latest observed run|Outcome",
          directory.map((w) => {
            const x = runs.find((r) => r.workflow_id === w.id),
              use =
                x &&
                (!w.last_run ||
                  Date.parse(x.started_at) >= Date.parse(w.last_run));
            return [
              runLink(w.id),
              esc(w.triggers?.join(" · ")),
              tag(w.active ? "Published" : "Inactive"),
              runTime(use ? x.started_at : w.last_run),
              tag(use ? x.status : w.status),
            ];
          }),
        ),
    )
  );
}
async function fetchRuns() {
  if (!api || !db || tab !== "automation" || polling || document.hidden) return;
  polling = true;
  try {
    const {
      data: { session },
    } = await api.client.auth.getSession();
    if (!session) return;
    const r = await fetch("/api/automations", {
      headers: { Authorization: "Bearer " + session.access_token },
    });
    if (!r.ok) throw Error();
    stream = await r.json();
    stream.checked ??= Date.now();
  } catch {
    stream.state = "offline";
  } finally {
    polling = false;
  }
  const node = $("#feed");
  if (node) {
    if (
      node.contains(document.activeElement) &&
      document.activeElement.tagName === "SELECT"
    ) {
      const temp = document.createElement("div");
      temp.innerHTML = renderFeed();
      const current = node.querySelectorAll(".scroll");
      temp.querySelectorAll(".scroll").forEach((el, i) => {
        if (current[i]) current[i].innerHTML = el.innerHTML;
      });
      for (const sel of [".live-panel", ".analytics-kpis"])
        node.querySelector(sel).innerHTML = temp.querySelector(sel).innerHTML;
      return;
    }
    const scroll = node.querySelector(".scroll")?.scrollTop || 0;
    node.innerHTML = renderFeed();
    if (node.querySelector(".scroll"))
      node.querySelector(".scroll").scrollTop = scroll;
  }
}
setInterval(() => {
  if (
    stream.state !== "unconfigured" ||
    !stream.checked ||
    Date.now() - stream.checked > 15000
  )
    fetchRuns();
}, 3500);

function automation() {
  const errors = db.error_log;
  return (
    '<div id="feed">' +
    renderFeed() +
    "</div>" +
    activity() +
    box(
      "Error log · " + errors.length,
      toolbar(
        errPage ? btn("Previous", "errors", -1) : "",
        `Page ${errPage + 1} of ${Math.max(1, Math.ceil(errors.length / 25))}`,
        errors.length > (errPage + 1) * 25 ? btn("Next", "errors", 1) : "",
      ) +
        table(
          "Time|Workflow|Node|Incident|Execution",
          errors
            .slice(errPage * 25, errPage * 25 + 25)
            .map((x) => [
              stamp(x.created_at),
              esc(x.workflow),
              esc(x.node),
              incident(x.message),
              esc(x.execution_id),
            ]),
        ),
    )
  );
}
function access() {
  return (
    split(
      box(
        "Workspace access",
        table(
          "Name|Role|Access|Daily summary",
          db.staff.map((x) => [
            name(x),
            tag(x.role),
            tag(x.active ? "Active" : "Inactive"),
            x.active
              ? btn(
                  x.receive_daily_summary ? "Enabled" : "Off",
                  "preference",
                  x.id,
                )
              : "Inactive",
          ]),
        ),
      ),
      box(
        "My account",
        stack({
          Workspace: "New Real Estate",
          Session: db.live ? "Supabase Auth" : "Local test",
          Updates: esc(api?.state || "Local"),
          "Last sync": stamp(updated),
        }) +
          toolbar(
            btn("Refresh", "refresh"),
            db.live
              ? (db.canApprove ? btn("Access requests", "requests") : "") + btn("Change password", "password") + btn("Sign out", "logout")
              : "",
          ),
      ),
    ) +
    box(
      "Automation settings",
      stack({
        "Site visit reminders": "Every 5 minutes",
        "Follow-up drip": "Hourly",
        "Calendar sync": "Every 5 minutes",
        "WhatsApp replies": "Queued every minute",
      }),
    ) +
    go("Automations & errors", "automation")
  );
}
const screens = {
  overview,
  analytics,
  leads,
  newlead,
  intake,
  projects,
  inbox,
  files,
  escalations,
  visits,
  booking,
  followups,
  reports,
  automation,
  access,
  newproperty,
  propertyannouncements,
};
function draw() {
  if (!db) return;
  tab = location.hash.slice(1);
  if (!Object.hasOwn(screens, tab)) tab = "overview";
  if (["leads", "inbox", "booking"].includes(tab) && lead()) {
    if (leadId !== lead().id) attachment = "";
    leadId = lead().id;
  }
  const [label, title, , sub] = pages[tab];
  document.title = "SiteDesk · " + label;
  document.body.classList.remove("locked");
  $("#nav").innerHTML = groups
    .map(
      ([g, i, j]) =>
        `<div class="nav-group"><p>${g}</p>${Object.keys(pages)
          .slice(i, j)
          .map(
            (id) =>
              `<a href="#${id}" ${tab === id ? 'aria-current="page"' : ""}><span aria-hidden="true">${pages[id][2]}</span>${pages[id][0]}</a>`,
          )
          .join("")}</div>`,
    )
    .join("");
  $(".crumb span:last-child").textContent = label;
  const owner = db.staff.find((x) => x.role === "owner");
  $(".userdot").textContent =
    owner?.name
      ?.split(" ")
      .map((x) => x[0])
      .join("")
      .slice(0, 2) || "SD";
  $("footer").innerHTML = db.live ? btn("Sign out", "logout") : "Local test";
  $("#connection").textContent = api?.state || "Local test";
  const hours = Number(fmt(Date.now(), { hour: "2-digit", hourCycle: "h23" }));
  const hero = `<header class="hero"><div><p class="eyebrow">SITE DESK / SALES WORKSPACE</p><h1>Good ${hours < 12 ? "morning" : hours < 17 ? "afternoon" : "evening"}, ${esc(owner?.name?.split(" ")[0] || "Advisor")}.</h1><p>Here’s what needs your attention today.</p><a href="#leads" class="hero-action">View lead pipeline <span aria-hidden="true">↗</span></a></div><div class="skyline">${$("#sky").innerHTML}</div></header>`;
  const panel = `<section class="live-panel"><div><b>${db.live ? "Supabase · New Real Estate" : "Local test"}</b><small>${db.live ? heartbeat() : clock(updated)} · ${pending().length} open handoffs</small></div>${btn("Refresh", "refresh")}</section>`;
  $("main").innerHTML =
    (tab === "overview"
      ? hero
      : `<header class="head"><p class="eyebrow">SITE DESK / ${label.toUpperCase()}</p><h1>${editId && tab === "newlead" ? "Edit lead" : title}</h1><p>${sub}</p></header>`) +
    (["overview", "automation"].includes(tab) ? panel : "") +
    screens[tab]();
  if ($(".asset-preview") && api)
    preview(
      $(".asset-preview"),
      get(assets(), $(".asset-preview").dataset.asset),
      api.client,
    ).catch(showError);
  else clearPreview();
  if ($(".replybox")) $(".replybox").value = drafts.get(leadId) || "";
  if (tab === "automation") fetchRuns();
  if ($(".talk")) $(".talk").scrollTop = $(".talk").scrollHeight;
}
function goto(page) {
  if (location.hash === "#" + page) draw();
  else location.hash = page;
}
function showError(e) {
  notice(e.message || "Request failed. Please refresh.", true);
}
async function local(a) {
  const r = await fetch(
    "/api",
    a
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(a),
        }
      : {},
  );
  const data = await r.json();
  if (!r.ok) throw Error(data.error);
  return data;
}
async function refresh(changed) {
  if (changed && busy) return;
  const current = ++rev;
  const next = api ? await api.read(changed) : await local();
  if (current !== rev) return;
  for (const k of defaultKeys) next[k] ??= [];
  if (!api) next.tasks = next.followup_log.filter((t) => t.due);
  for (const k of [
    "messages",
    "escalations",
    "daily_summary_log",
    "error_log",
    "reminder_log",
    "leads",
    "lead_sources",
    "publications",
  ])
    next[k] = recent(next[k]);
  updated = Date.now();
  if (changed && JSON.stringify(next) === JSON.stringify(db)) return;
  if (
    changed &&
    [...changed].every((k) => ["sd_workflows", "sd_runs"].includes(k)) &&
    !["automation", "overview"].includes(tab)
  ) {
    db.workflows = next.workflows;
    db.runs = next.runs;
    return;
  }
  if (
    changed &&
    tab === "files" &&
    ["media", "message_files", "messages", "outbox", "projects"].every(
      (k) => JSON.stringify(db[k]) === JSON.stringify(next[k]),
    )
  ) {
    db = next;
    return;
  }
  const prev = $(".talk"),
    near =
      prev && prev.scrollHeight - prev.scrollTop - prev.clientHeight > 90
        ? prev.scrollTop
        : null;
  const fields = [
      ...document.querySelectorAll("main input,main textarea,main select"),
    ],
    focus = fields.indexOf(document.activeElement);
  if (
    changed &&
    ($("dialog").open ||
      fields.some((x) => x.type === "file" && x.files.length) ||
      $("#bookingLink")?.textContent)
  ) {
    notice("Updates available. Refresh after finishing this form.");
    return;
  }
  const values = fields.map((x) => [x.name, x.value, x.selectionStart]);
  db = next;
  draw();
  if (changed) {
    const nodes = [
      ...document.querySelectorAll("main input,main textarea,main select"),
    ];
    nodes.forEach((x, i) => {
      if (
        x.type === "file" ||
        x.name === "body" ||
        x.closest("[data-type=handoff]") ||
        x.type === "hidden" ||
        values[i]?.[0] !== x.name
      )
        return;
      x.value = values[i][1];
      if (x.dataset.search) filter(x);
      if (i === focus) {
        x.focus({ preventScroll: true });
        if (values[i][2] != null)
          x.setSelectionRange(values[i][2], values[i][2]);
      }
    });
    if (near !== null && $(".talk")) $(".talk").scrollTop = near;
  }
}

async function write(a) {
  if (busy) throw Error("A change is still saving.");
  busy = true;
  try {
    const r =
      a.type === "moreFiles"
        ? { id: a.project_id }
        : api
          ? await api.save(
              a.type === "property" ? { ...a, files: undefined } : a,
            )
          : await local(a);
    if (a.type === "lead") leadId = r.id || a.lead_id || r.leads[0].id;
    if (a.type === "property" || a.type === "moreFiles") {
      if (a.type === "property") reviewId = r.id;
      projectId = r.id;
      let saved = 0;
      for (const file of a.files) {
        const path = `projects/${r.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { error } = await api.client.storage
          .from("re-media")
          .upload(path, file, { contentType: file.type, upsert: false });
        if (error) {
          await refresh();
          throw Error(
            "Property saved. " +
              saved +
              " files uploaded. " +
              file.name +
              " failed: " +
              error.message,
          );
        }
        try {
          await api.save({
            type: "asset",
            project_id: r.id,
            path,
            kind: file.type === "application/pdf" ? "brochure" : "photo",
            caption: file.name,
          });
        } catch {
          await refresh().catch(() => {});
          throw Error(
            "The property was saved and " + file.name +
            " reached storage. Its link to the property could not be confirmed. " +
            "Check the property files before retrying. Storage path: " + path,
          );
        }
        saved++;
      }
    }
    if (a.type === "book") {
      visitId = r.visit_id;
      week = Math.floor(
        ((Date.parse(iso(a.visit_at)) - Date.parse(today())) / 86400000 +
          ((new Date(today()).getUTCDay() + 6) % 7)) /
          7,
      );
    }
    if (a.type === "handoff") notes.delete(a.lead_id);
    if (a.type === "message") {
      attachment = "";
      drafts.delete(a.lead_id);
    }
    await refresh();
    notice(
      r.duplicate
        ? "Existing phone found. Recorded the new source without overwriting this lead."
        : a.type === "message" && api
          ? "Reply queued for n8n."
          : api
            ? "Saved to Supabase."
            : "Saved locally.",
    );
    return r;
  } finally {
    busy = false;
  }
}
function filter(el) {
  const q = el.value.toLowerCase();
  $("main")
    .querySelectorAll(el.dataset.search)
    .forEach((x) => {
      if (!x.closest("thead"))
        x.hidden = !x.textContent.toLowerCase().includes(q);
    });
}
document.oninput = (e) => {
  if (e.target.matches("[data-type=handoff] textarea"))
    notes.set(leadId, e.target.value);
  if (e.target.matches(".replybox")) drafts.set(leadId, e.target.value);
  if (e.target.dataset.search) filter(e.target);
};
document.onchange = (e) => {
  if (e.target.name === "media") {
    const out = e.target.form.querySelector(".uploadNames");
    out.textContent = Array.from(e.target.files)
      .map((f) => f.name + " (" + Math.ceil(f.size / 1024) + " KB)")
      .join(" · ");
    return;
  }
  if (["workflowFilter", "statusFilter"].includes(e.target.name)) {
    if (e.target.name === "workflowFilter") runFilter = e.target.value;
    else statusFilter = e.target.value;
    runPage = 0;
    $("#feed").innerHTML = renderFeed();
    return;
  }
  if (e.target.closest("[data-type=slots]")) {
    slots = [];
    slot = "";
    $("#bookingLink").textContent = "";
    $("main .customer .slots")?.closest("section").remove();
  }
};
document.onclick = async (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const { a, id } = b.dataset;
  try {
    switch (a) {
      case "requests":
        return api.manageAccess();
      case "logout":
        return api.logout();
      case "preference": {
        const enabled = !get(db.staff, id).receive_daily_summary;
        if (
          confirm(
            (enabled ? "Enable" : "Disable") +
              " future daily summary email for this team member?",
          )
        )
          await write({ type: "preference", id, enabled });
        return;
      }
      case "password":
        return api.changePassword();
      case "close":
        return $("dialog").close();
      case "refresh":
        await refresh();
        return notice("Workspace refreshed.");
      case "lead":
        leadId = id;
        return goto("leads");
      case "edit":
        editId = id;
        return goto("newlead");
      case "chat":
        if (lead()?.id !== id) attachment = "";
        leadId = id;
        return goto("inbox");
      case "pause":
        return await write({
          type: "pause",
          lead_id: id,
          resume: paused(lead()),
        });
      case "done":
        return await write({
          type: "done",
          id,
          lead_id: get(db.tasks, id).lead_id,
        });
      case "project":
        projectId = id;
        break;
      case "review":
        reviewId = id;
        return goto("newproperty");
      case "newDraft":
        reviewId = null;
        break;
      case "publish":
        if (
          confirm(
            "Publish this property to live inventory without messaging customers?",
          )
        ) {
          await write({
            type: "publish",
            project_id: id,
            body: propText(get(db.projects, id)),
          });
          goto("propertyannouncements");
        }
        return;
      case "units": {
        const v = prompt("Available units", get(db.units, id).available_count);
        if (v === null) return;
        if (!/^\d+$/.test(v)) throw Error("Enter a non-negative whole number.");
        return await write({
          type: "unit",
          project_id: get(db.units, id).project_id,
          id,
          count: v,
        });
      }
      case "projectFiles":
        category = id;
        fileId = null;
        return goto("files");
      case "filter":
        category = id;
        fileId = null;
        break;
      case "file":
        fileId = id;
        if (tab !== "files") category = "All";
        return goto("files");
      case "download": {
        b.disabled = true;
        try {
          await download(get(assets(), id), api.client);
        } finally {
          b.disabled = false;
        }
        return;
      }
      case "pickFile":
        category = "Projects";
        return goto("files");
      case "attach":
        leadId = lead()?.id;
        attachment = id;
        return goto("inbox");
      case "detach":
        attachment = "";
        break;
      case "alert":
        alertId = id;
        break;
      case "resolve":
        return await write({
          type: "resolve",
          id,
          lead_id: get(db.escalations, id).lead_id,
        });
      case "mail":
        mailId = id;
        break;
      case "mailMode":
        mailMode = id;
        break;
      case "week":
        week = id === "0" ? 0 : week + Number(id);
        visitId = null;
        break;
      case "agenda":
        agenda = !agenda;
        break;
      case "visit":
        visitId = id;
        break;
      case "reschedule": {
        const v = get(db.site_visits, id);
        leadId = v.lead_id;
        projectId = v.project_id;
        return goto("booking");
      }
      case "book":
        leadId = id;
        projectId = get(db.leads, id).project_id;
        return goto("booking");
      case "projectBook":
        projectId = id;
        return goto("booking");
      case "slot":
        slot = id;
        break;
      case "bookingLink": {
        const data = Object.fromEntries(new FormData(b.form));
        const url = await api.save({ ...data, type: "link" });
        if (!url.startsWith("https://automation.example.com/webhook/re-book?t="))
          throw Error("Unexpected booking URL.");
        $("#bookingLink").innerHTML =
          `<p>Private booking link for ${name(get(db.leads, data.lead_id))}</p><input class="search" readonly value="${esc(url)}"><a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open booking page</a>`;
        return;
      }
      case "result": {
        const [status, vid] = id.split("|");
        if (db.live && !confirm("Change visit status to " + status + "?"))
          return;
        return await write({
          type: "result",
          status,
          id: vid,
          lead_id: get(db.site_visits, vid).lead_id,
        });
      }
      case "checkRuns":
        b.blur();
        return fetchRuns();
      case "runPage":
        runPage += Number(id);
        $("#feed").innerHTML = renderFeed();
        return;
      case "errors":
        errPage += Number(id);
        break;
      default:
        return;
    }
    draw();
  } catch (err) {
    showError(err);
  }
};
document.onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target,
    type = f.dataset.type;
  if (!type || busy) return;
  const data = new FormData(f),
    a = { type, ...Object.fromEntries(data) };
  try {
    if (type === "lead") {
      a.lead_id = editId || "";
      a.phone = a.phone.trim().replace(/[ ()+-]/g, "");
      if (a.phone.length === 10) a.phone = "91" + a.phone;
      if (!/^[1-9]\d{7,14}$/.test(a.phone))
        throw Error("Enter a valid phone including country code.");
      a.budget_max = Number(a.budget_max) * 1e5;
      a.budget_min = Number(a.budget_min) * 1e5;
      if (a.budget_max && a.budget_min > a.budget_max)
        throw Error("Check the budget range.");
      await write(a);
      editId = null;
      return goto("leads");
    }
    if (type === "task") {
      a.due = new Date(a.due + ":00+05:30").toISOString();
      await write(a);
      return goto("followups");
    }
    if (type === "slots") {
      leadId = a.lead_id;
      projectId = a.project_id;
      bookingDate = a.date;
      slot = "";
      slots = api
        ? await api.save(a)
        : [{ slot_at: a.date + "T11:00:00+05:30" }];
      draw();
      if (!slots.length)
        notice("No open slots on this date. Choose another day.");
      return;
    }
    if (type === "book") {
      if (!slot) throw Error("Select a slot.");
      if (
        api &&
        !confirm(
          "Book this live visit? This may reschedule an existing visit and trigger reminders.",
        )
      )
        return;
      await write({
        ...a,
        type: api ? "book" : "visit",
        lead_id: leadId,
        project_id: projectId,
        visit_at: slot,
      });
      return goto("visits");
    }
    if (type === "property" || type === "moreFiles") {
      a.files = data.getAll("media").filter((x) => x.name);
      delete a.media;
      if (type === "moreFiles" && !a.files.length)
        throw Error("Choose a file first.");
      const submit = f.querySelector(".primary"),
        label = submit.textContent;
      submit.disabled = true;
      submit.textContent = "Saving…";
      try {
        await validateUploads(a.files);
        await write(a);
      } finally {
        submit.disabled = false;
        submit.textContent = label;
      }
      return;
    }
    if (type === "handoff") a.lead_id = lead().id;
    if (type === "message") {
      if (
        api &&
        !confirm(
          "Pause AI for 24 hours and queue this WhatsApp reply to " +
            lead().phone +
            "?",
        )
      )
        return;
      a.lead_id = lead().id;
      if (attachment) {
        const file = get(assets(), attachment);
        a.body = a.body.trim() || file.label;
        a.media_id = file.id.slice(1);
        a.media_url = await assetUrl(file);
      }
    }
    await write(a);
  } catch (err) {
    showError(err);
  }
};
window.onhashchange = () => {
  if (tab === "newlead") editId = null;
  if (tab === "newproperty") reviewId = null;
  if (tab === "booking") {
    slots = [];
    slot = "";
    bookingDate = "";
  }
  draw();
  window.scrollTo(0, 0);
};
async function boot() {
  if ((await (await fetch("/mode.json")).json()).live) {
    api = await import("/live.js");
    await api.start(refresh);
  } else await refresh();
}
boot().catch(showError);
