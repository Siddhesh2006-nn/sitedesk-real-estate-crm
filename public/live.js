const $ = (s) => document.querySelector(s);
const callback = [location.search, location.hash].some((part) =>
  new URLSearchParams(part.slice(1)).has("error"),
);
const recovering =
  new URLSearchParams(location.hash.slice(1)).get("type") === "recovery";
export const client = window.supabase.createClient(
  "https://yourprojectreference.supabase.co",
  "sb_publishable_demo_replace_me",
  { auth: { storage: sessionStorage } },
);
const fields = {
  sd_chat_summary: "*",
  re_leads:
    "email,source,property_type,location_pref,budget_min,timeline,visit_ready,updated_at,id,name,phone,project_interest,project_id,budget_max,status,bucket,score,notes,created_at,ai_paused_until,sd_handoff,assigned_staff_id,opt_in,last_inbound_at",
  re_staff: "id,name,role,active,receive_daily_summary",
  re_projects: "*",
  re_site_visits:
    "id,lead_id,project_id,visit_at,status,notes,gcal_synced_at,gcal_event_id",
  re_messages:
    "id,lead_id,direction,body,msg_type,template_name,status,created_at,wa_message_id",
  re_followup_log: "id,lead_id,stage_key,status,created_at",
  re_reminder_log: "id,visit_id,kind,status,created_at",
  re_units: "*",
  re_media: "*",
  re_escalations: "*",
  re_message_files: "*",
  re_rejected_leads: "id,source,reason,created_at",
  re_lead_sources: "id,source,lead_id,created_at",
  re_error_log: "id,workflow,node,message,execution_id,created_at,notified",
  re_daily_summary_log: "*",
  sd_workflows: "*",
  sd_runs: "*",
  sd_alert_mail: "*",
  sd_publications: "*",
  sd_tasks: "*",
  sd_outbox: "id,lead_id,body,status,created_at,wa_message_id,reason,media_id",
};
async function rows(t) {
  if (t === "sd_runs") {
    const { data, error } = await client
      .from(t)
      .select("*")
      .order("started_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    return data;
  }
  let all = [];
  for (;;) {
    const { data, error } = await client
      .from(t)
      .select(fields[t])
      .order("id", { ascending: false })
      .range(all.length, all.length + 499);
    if (error) throw error;
    all.push(...data);
    if (data.length < 500) return all;
  }
}
const cache = {};
let canApprove = false;
let lockedOut = false;
function lockWorkspace() {
  if (lockedOut) return;
  lockedOut = true;
  // Clear open dialogs and cached views before any network-dependent reload.
  document.body.className = "locked";
  document.body.replaceChildren();
  for (const k of Object.keys(cache)) delete cache[k];
  location.replace("/");
}
function watchAccess(userId) {
  let checking = false;
  async function check() {
    if (lockedOut || checking) return;
    checking = true;
    try {
      const { data, error } = await client.rpc("sd_owner");
      if (!error && data !== true) lockWorkspace();
    } finally {
      checking = false;
    }
  }
  // Independent of edit state, data polling and the dashboard debounce.
  client
    .channel("access-" + userId)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "sd_access_requests",
        filter: "user_id=eq." + userId,
      },
      ({ new: row }) => {
        if (row?.user_id === userId && row.status !== "approved")
          lockWorkspace();
        else void check();
      },
    )
    .subscribe((status) => {
      // Catch changes between initial load and subscription or during reconnect.
      if (status === "SUBSCRIBED") void check();
    });
  window.addEventListener("online", check);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) void check();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void check();
  });
  setInterval(check, 30000);
}
export async function read(changed) {
  const { data: allowed, error } = await client.rpc("sd_owner");
  if (error) throw error;
  if (allowed !== true) {
    if (changed || document.querySelector("nav a")) lockWorkspace();
    throw Object.assign(Error("Access pending"), { code: "PENDING" });
  }
  if (!changed) {
    const result = await client.rpc("sd_can_approve");
    canApprove = !result.error && result.data === true;
  }
  const data = { live: true, canApprove };
  await Promise.all(
    Object.keys(fields).map(async (t) => {
      if (
        !cache[t] ||
        !changed ||
        changed.has(t) ||
        (t === "sd_chat_summary" && changed.has("re_messages"))
      )
        cache[t] = await rows(t);
      data[t.slice(3)] = [...cache[t]];
    }),
  );
  data.followup_log.unshift(...data.tasks);
  data.messages.push(
    ...data.outbox
      .filter(
        (x) =>
          !x.wa_message_id ||
          !data.messages.some((m) => m.wa_message_id === x.wa_message_id),
      )
      .map((x) => ({ ...x, direction: "out" })),
  );
  return data;
}
export async function save(a) {
  const { data, error } = await client.rpc(
    a.type === "preference"
      ? "sd_summary_preference"
      : a.media_id
        ? "sd_media_reply"
        : ["handoff", "pause", "task", "done", "message", "result"].includes(
              a.type,
            )
          ? "sd_action"
          : "sd_desk",
    {
      a: { ...a, request_id: crypto.randomUUID() },
    },
  );
  if (error) throw error;
  return data;
}
export async function logout() {
  try {
    await client.auth.signOut({ scope: "local" });
  } finally {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith("sb-yourprojectreference-auth-token"))
        sessionStorage.removeItem(key);
    location.replace("/");
  }
}
const rules =
  "Use at least 12 characters with uppercase and lowercase letters, a number and a symbol.";
function passwordField(name, label, current = false) {
  return `<div class="secret"><label for="auth-${name}">${label}</label><div><input id="auth-${name}" type="password" name="${name}" autocomplete="${current ? "current-password" : "new-password"}" required><button type="button" class="eye" aria-label="Show ${label.toLowerCase()}" aria-pressed="false"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M3 3L21 21"/></svg></button></div></div>`;
}
function eyes(form) {
  for (const button of form.querySelectorAll(".eye"))
    button.onclick = () => {
      const input = button.previousElementSibling,
        visible = input.type === "password";
      input.type = visible ? "text" : "password";
      button.setAttribute("aria-pressed", String(visible));
      button.setAttribute(
        "aria-label",
        (visible ? "Hide " : "Show ") +
          input.labels[0].textContent.toLowerCase(),
      );
    };
}
function validate(password, repeat) {
  if (
    password.length < 12 ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !Array.from(password).some((c) =>
      "!@#$%^&*()_+-=[]{};'\\\\:\"|<>?,./`~".includes(c),
    )
  )
    throw Error(rules);
  if (password !== repeat) throw Error("Passwords must match.");
}
export function changePassword() {
  const dialog = $("dialog");
  dialog.innerHTML = `<form id="change"><h2>Change password</h2><p>${rules}</p>${passwordField("password", "New password")}${passwordField("repeat", "Confirm password")}<p role="status"></p><button type="button" data-a="close">Cancel</button> <button class="primary">Update password</button></form>`;
  dialog.onclose = () => {
    dialog.replaceChildren();
    dialog.onclose = null;
  };
  const form = $("#change");
  eyes(form);
  form.onsubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const { password, repeat } = Object.fromEntries(new FormData(form)),
      submit = form.querySelector(".primary");
    submit.disabled = true;
    try {
      validate(password, repeat);
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      dialog.close();
      alert("Password updated.");
      if (recovering) await logout();
    } catch (error) {
      form.querySelector("[role=status]").textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  };
  dialog.showModal();
}
const brand = "<small>SITEDESK　 /　 REAL ESTATE CRM</small>";
function login(signup = false, email = "", message = "") {
  document.body.className = "locked";
  $("main").innerHTML =
    `<section class="signin">${brand}<h1>${signup ? "Create account" : "Welcome back"}</h1><p>${signup ? "Verify your email, then wait for owner approval to access this workspace." : "Sign in to your workspace or check your access request."}</p>
  <form id="login"><label>Email address<input type="email" name="email" autocomplete="username" placeholder="you@gmail.com" required></label>
  ${passwordField("password", "Password", !signup)}
  ${signup ? passwordField("repeat", "Confirm password") + "<p>" + rules + "</p>" : ""}
  <button class="primary">${signup ? "Create account" : "Sign in"}</button>
  <button value="google" formnovalidate>Continue with Google</button>
  ${signup ? "" : '<button value="reset" formnovalidate>Forgot password?</button>'}
  <button type="button" class="switch">${signup ? "Already registered? Sign in" : "New here? Sign up"}</button></form><p role="status" aria-live="polite"></p></section>`;
  const form = $("#login"),
    msg = $(".signin [role=status]");
  form.elements.email.value = email;
  msg.textContent = message;
  eyes(form);
  form.querySelector(".switch").onclick = () =>
    login(!signup, form.elements.email.value);
  form.onsubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const mode = e.submitter?.value,
      fields = Object.fromEntries(new FormData(form));
    const email = fields.email.trim().toLowerCase(),
      password = fields.password,
      redirectTo = location.origin + "/";
    const buttons = form.querySelectorAll("button");
    buttons.forEach((b) => (b.disabled = true));
    msg.textContent = "Connecting…";
    try {
      if (mode === "google") {
        const settings = await fetch(client.supabaseUrl + "/auth/v1/settings", {
          headers: { apikey: client.supabaseKey },
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (!settings.ok || !(await settings.json()).external?.google)
          throw Error(
            "Google sign-in is awaiting provider setup. Use email and password for now.",
          );
        const { error } = await client.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo, queryParams: { prompt: "select_account" } },
        });
        if (error) throw error;
        return;
      }
      if (!form.elements.email.reportValidity()) {
        msg.textContent = "Enter your email address.";
        return;
      }
      if (mode === "reset") {
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo,
        });
        if (error) throw error;
        msg.textContent =
          "If your account exists, check your inbox and spam folder for a password reset link.";
        return;
      }
      if (signup) validate(password, fields.repeat);
      const { error, data } = signup
        ? await client.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: redirectTo },
          })
        : await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.session) location.replace("/");
      else
        login(
          false,
          email,
          "Check your inbox for a confirmation link. If already registered, sign in or reset your password.",
        );
    } catch (error) {
      msg.textContent =
        error.code === "email_not_confirmed" ||
        /email not confirmed/i.test(error.message)
          ? "Confirm your email before signing in."
          : error.status === 429
            ? "Too many requests. Try again later."
            : error.message;
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  };
}
async function showPendingAccess() {
  document.body.className = "locked";
  $("main").innerHTML =
    `<section class="signin">${brand}<h1>Access pending</h1><p role="status">Checking your request…</p><button class="primary" id="retry-access">Check access</button><button data-a="password">Change password</button><button data-a="logout">Sign out</button></section>`;
  $("#retry-access").onclick = () => location.reload();
  const { data, error } = await client.rpc("sd_request_access");
  if (data === "approved") return location.reload();
  $(".signin [role=status]").textContent = error
    ? "Could not register this request. Verify your email and try again, or contact the owner."
    : data === "revoked"
      ? "Your access was revoked. Contact the owner."
      : "Your request is waiting for owner approval. Check again after approval.";
}
export let state = "Connecting";
export async function start(refresh) {
  const {
    data: { session },
  } = await client.auth.getSession();
  if (
    callback ||
    recovering ||
    /access_token=|refresh_token=/.test(location.hash)
  )
    history.replaceState(null, "", "/");
  if (!session)
    return login(
      false,
      "",
      callback || recovering
        ? "This sign-in link is invalid or expired. Request a new link or sign in again."
        : "",
    );
  client.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") lockWorkspace();
  });
  if (recovering && !callback) {
    $("main").innerHTML =
      `<section class="signin">${brand}<h1>Reset password</h1><button data-a="password">Change password</button><button data-a="logout">Sign out</button></section>`;
    changePassword();
    return;
  }
  try {
    await refresh();
  } catch (error) {
    if (error.code === "PENDING") return showPendingAccess();
    $("main").innerHTML =
      '<section class="signin"><h1>Unable to open workspace</h1><p role="status"></p><button id="retry-access">Retry</button><button data-a="logout">Sign out</button></section>';
    $(".signin [role=status]").textContent = error.message;
    $("#retry-access").onclick = () => location.reload();
    return;
  }
  if (!canApprove) watchAccess(session.user.id);
  let timer;
  let pending = new Set();
  const update = (event) => {
    if (event?.table) pending.add(event.table);
    else for (const k in fields) pending.add(k);
    clearTimeout(timer);
    timer = setTimeout(() => {
      const batch = pending;
      pending = new Set();
      refresh(batch)
        .then(() => {
          if (state === "Offline · retrying") {
            state = "Polling · 30s";
            if ($("#connection")) $("#connection").textContent = state;
          }
        })
        .catch(() => {
          state = "Offline · retrying";
          if ($("#connection")) $("#connection").textContent = state;
        });
    }, 450);
  };
  const channel = client.channel("sitedesk");
  for (const table of Object.keys(fields).filter(
    (t) => t !== "sd_chat_summary",
  ))
    channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table },
      update,
    );
  channel.subscribe((s) => {
    state = s === "SUBSCRIBED" ? "Realtime connected" : "Polling · 30s";
    if ($("#connection")) $("#connection").textContent = state;
    if (s === "SUBSCRIBED") update();
  });
  setInterval(update, 30000);
}
export async function manageAccess() {
  const dialog = $("dialog");
  dialog.innerHTML =
    '<section id="requests"><h2>Access requests</h2><p>Approved users can view and edit all CRM records. Only you can approve or revoke access.</p><div role="status">Loading requests…</div><button data-a="close">Close</button></section>';
  dialog.onclose = () => {
    dialog.replaceChildren();
    dialog.onclose = null;
  };
  dialog.showModal();
  const list = dialog.querySelector("[role=status]");
  const { data, error } = await client.rpc("sd_list_access");
  if (error) {
    list.textContent =
      "Cannot load requests. Check owner access and the access migration.";
    return;
  }
  list.textContent = data.length ? "" : "No other requests.";
  for (const row of data) {
    const item = document.createElement("article");
    item.textContent = row.email + " · " + row.status + " ";
    for (const approve of row.status === "pending"
      ? [true, false]
      : [row.status === "revoked"]) {
      const button = document.createElement("button");
      button.textContent = approve
        ? "Approve access"
        : row.status === "pending"
          ? "Decline"
          : "Revoke access";
      button.onclick = async () => {
        if (
          !confirm(
            approve
              ? "Grant " +
                  row.email +
                  " full CRM access, including viewing and editing customer data?"
              : "Deny workspace access for " + row.email + "?",
          )
        )
          return;
        item.querySelectorAll("button").forEach((b) => (b.disabled = true));
        const { error } = await client.rpc("sd_decide_access", {
          target: row.user_id,
          address: row.email,
          approve,
        });
        item.textContent =
          row.email +
          " · " +
          (error
            ? "Update failed. Reopen requests and retry."
            : approve
              ? "approved"
              : "revoked");
      };
      item.append(button);
    }
    list.append(item);
  }
}
