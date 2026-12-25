export const stages =
  "new contacted qualifying visit_booked visited negotiation won lost opted_out".split(
    " ",
  );
export function apply(db, a, id) {
  const now = new Date().toISOString();
  const lead = db.leads.find((l) => String(l.id) === a.lead_id);
  const required = (s) => {
    if (typeof s !== "string" || !s.trim())
      throw Error("Complete all required fields");
    return s.trim();
  };
  if (a.type === "lead") {
    const phone = required(a.phone).replace(/[ ()-]/g, "");
    if (!/^\+?\d{7,15}$/.test(phone)) throw Error("Check phone number");
    if (
      db.leads.some(
        (l) =>
          l !== lead && l.phone.replace(/\D/g, "") === phone.replace(/\D/g, ""),
      )
    )
      throw Error("Phone already exists");
    if (
      !stages.includes(a.status) ||
      !Number.isFinite(+a.budget_max) ||
      +a.budget_max < 0
    )
      throw Error("Invalid details");
    const fields = {
      name: required(a.name),
      phone,
      status: a.status,
      budget_max: +a.budget_max,
      project_interest: a.project_interest,
      notes: a.notes,
      assigned_staff_id: a.assigned_staff_id,
    };
    if (lead) Object.assign(lead, fields);
    else
      db.leads.unshift({
        id,
        created_at: now,
        bucket: "new",
        score: 0,
        ...fields,
      });
    return;
  }
  if (!lead) throw Error("Select a lead");
  const entry = { id, lead_id: lead.id, created_at: now };
  switch (a.type) {
    case "message":
      if (lead.status === "opted_out") throw Error("Lead opted out");
      db.messages.push({
        ...entry,
        body: required(a.body),
        direction: "out",
        status: "simulated",
      });
      break;
    case "visit":
      if (!(Date.parse(a.visit_at) > Date.now()))
        throw Error("Select a future time");
      db.site_visits.push({
        ...entry,
        visit_at: a.visit_at,
        notes: a.notes,
        project_id: a.project_id,
        status: "booked",
      });
      lead.status = "visit_booked";
      break;
    case "task":
      if (!Number.isFinite(Date.parse(a.due)))
        throw Error("Choose a valid due date");
      db.followup_log.push({
        ...entry,
        stage_key: required(a.task),
        due: new Date(a.due).toISOString(),
        status: "pending",
      });
      break;
    case "done": {
      const task = db.followup_log.find(
        (t) => String(t.id) === a.id && t.lead_id === lead.id,
      );
      if (!task) throw Error("Task unavailable for this lead");
      task.status = "completed";
      break;
    }
    case "result": {
      if (
        !["confirmed", "completed", "no_show", "cancelled"].includes(a.status)
      )
        throw Error("Invalid result");
      const visit = db.site_visits.find(
        (v) => String(v.id) === a.id && v.lead_id === lead.id,
      );
      if (!visit) throw Error("Visit unavailable for this lead");
      visit.status = a.status;
      if (a.status === "completed") lead.status = "visited";
      else if (
        ["cancelled", "no_show"].includes(a.status) &&
        lead.status === "visit_booked"
      )
        lead.status = "contacted";
      break;
    }
    case "pause":
      lead.ai_paused_until =
        Date.parse(lead.ai_paused_until) > Date.now()
          ? null
          : new Date(Date.now() + 86400000).toISOString();
      break;
    default:
      throw Error("Unknown action");
  }
}
