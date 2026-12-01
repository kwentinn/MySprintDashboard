import { claudeButton, openClaude, pbiPrimary } from "../claude.js";
import { hooks, shared } from "../state.js";
import { itemAction, itemActivity, itemWaitingFor, prAction, prWaitingFor, rank, signals } from "../status.js";
import { t } from "../texts.js";
import { aged, cap, esc, latest, orderPill, pill, statusOf } from "../util.js";
import { followMessage, pendingUnfollow } from "./followed.js";
import { impactPill } from "./followedPage.js";
import { noteLine, noteSummary } from "./notifications.js";

// Who the item waits for, when it is known ("Waiting for Dan").
const waitTag = who => who ? `<span class="turn">${esc(t("waitingFor")(who))}</span>` : "";

// A row of the Today tab: the pill says what it asks of me, then what it is, one useful sentence and one main
// action. The title and Details open the page of the PBI or of the pull request, where everything else is. `extra`
// is what just happened to it: the line of its last unread notification, and a vault status that is late.
function rowHtml({ status, pillText, order = "", meta, title, href, line, lineClass = "", primary, extra = "", wait = "" }) {
  return `<article class="row ${status} ${extra ? "fresh" : ""}">
    <div class="row-main"><div class="row-text">
        <div class="row-meta">${order}${pill(status, pillText)}<span>${meta}</span>${waitTag(wait)}</div>
        <h3><a href="${href}">${esc(title)}</a></h3>
        ${line ? `<div class="row-line ${lineClass}">${line}</div>` : ""}${extra}</div>
      <div class="row-actions">${primary || ""}<a class="btn" href="${href}">${esc(t("details"))}</a></div></div></article>`;
}

// The same item as a card of the cards view: shorter, with a dot instead of the notification line (the dot says on
// hover what changed). `foot` is what the row has in its meta line, `ref` its number.
function cardHtml({ status, pillText, order = "", ref, title, href, line, lineClass = "", primary, foot, note = "", wait = "", extra = "" }) {
  const dot = note ? `<span class="dot" tabindex="0" role="img" title="${esc(t("unreadUpdate")(note))}" aria-label="${esc(t("unreadUpdate")(note))}"></span>` : "";
  return `<article class="card ${status}">${dot}
    <div class="card-top">${order}${pill(status, pillText)}<span class="muted">${ref}</span></div>
    <h3><a href="${href}" title="${esc(title)}">${esc(title)}</a></h3>
    ${line ? `<div class="card-line ${lineClass}">${line}</div>` : ""}${extra}${wait ? `<div>${waitTag(wait)}</div>` : ""}
    <div class="card-foot"><span class="muted">${foot}</span><div class="row-actions">${primary || ""}<a class="btn" href="${href}">${esc(t("details"))}</a></div></div></article>`;
}

function reviewRow(pr) {
  const [status, hint] = prAction(pr);
  // Once I approved and wrote a review, the main action is to read it again; else to review.
  const readFirst = status === "OK" && pr.review;
  const note = noteSummary("pr", pr.id);
  const common = { status, pillText: cap(hint), title: pr.title, href: `#pr/${pr.id}`, line: signals(pr), wait: status === "WAIT" ? prWaitingFor(pr) : "",
    primary: readFirst ? `<a class="btn" href="#pr/${pr.id}/review">${esc(t("readMyReview"))}</a>`
      : claudeButton("review", pr.id, "claudeReview", "", status === "TODO" ? "primary" : "") };
  const since = aged(pr.createdDate, t("since"));
  return { kind: "review", status, activity: latest(pr.lastActivity, pr.review?.updated), fresh: !!note,
    html: rowHtml({ ...common, meta: `PR ${pr.id} · ${esc(pr.repository)} · ${esc(pr.author)} · ${since}`, extra: noteLine("pr", pr.id) }),
    card: cardHtml({ ...common, ref: `PR ${pr.id} · ${esc(pr.repository)}`, foot: `${esc(pr.author)} · ${since}`, note }) };
}

function itemRow(item) {
  const [status, reason] = itemAction(item);
  const state = statusOf(item);
  const activity = itemActivity(item);
  // The one sentence: what blocks, else the next action, else when it last moved.
  const [lineClass, line] = state?.fields.blockedBy ? ["bad", `${esc(t("blockedBy"))} ${esc(state.fields.blockedBy)}`]
    : state?.fields.next ? ["", `<span class="muted">${esc(t("nextAction"))}</span> ${esc(state.fields.next)}`]
    : ["muted", aged(activity, t("changed"))];
  // The status of the vault is late when the PBI changed state in Azure DevOps after the status was written: the
  // row says so, and offers to have Claude write the status again.
  const lastState = (item.history ?? []).filter(event => event.type === "state").sort((a, b) => new Date(a.date) - new Date(b.date)).pop();
  const written = state && (state.fields.updated || state.file.updated);
  // A date without a time is the whole day: the status is late only for a change after that day.
  const late = written && lastState && new Date(lastState.date) > new Date(written.includes("T") ? written : `${written}T23:59:59`);
  const lateLine = late ? `<div class="row-line">${pill("TODO", t("vaultLate"), "small")} ${esc(t("vaultLateLine")(lastState.to))}</div>` : "";
  const updateStatus = `<button data-claude="step/${item.id}" data-query="&amp;step=00-status" data-label="claudeStatus">${esc(t("claudeStatus"))}</button>`;
  const note = noteSummary("pbi", item.id);
  const common = { status, pillText: t("statusNames")[status], order: orderPill(item.backlogOrder, item.iteration), title: item.title, href: `#pbi/${item.id}`,
    line, lineClass, wait: status === "WAIT" ? itemWaitingFor(item) : "",
    primary: (late ? updateStatus : "") + (pbiPrimary(item, status === "TODO" ? "primary" : "") || "") };
  // The sprint only when the filter shows several.
  const sprint = selectedSprints.size !== 1 && item.iteration;
  return { kind: "item", status, activity, fresh: !!note, blocked: !!state?.fields.blockedBy,
    html: rowHtml({ ...common, meta: [`#${item.id}`, sprint, item.state, reason].filter(Boolean).map(esc).join(" · "), extra: noteLine("pbi", item.id) + lateLine }),
    card: cardHtml({ ...common, ref: [`#${item.id}`, sprint, item.state].filter(Boolean).map(esc).join(" · "), foot: esc(reason), note, extra: lateLine }) };
}

// How the Today view looks and what it shows, kept by the page: the view (rows or cards), the sections that are
// folded (localStorage), and the filter picked in the "to do now" strip (not kept: it comes back to everything).
let viewMode = "cards", folded = {}, filter = null;
try {
  viewMode = localStorage.getItem("dashboard.homeView") === "list" ? "list" : "cards";
  folded = JSON.parse(localStorage.getItem("dashboard.folded")) ?? {};
} catch { }
const keep = () => { try { localStorage.setItem("dashboard.homeView", viewMode); localStorage.setItem("dashboard.folded", JSON.stringify(folded)); } catch { } };

// The strip counts what asks something of me and filters the rows on a click.
const cats = [
  { key: "review", tone: "TODO", test: row => row.kind === "review" && row.status === "TODO" },
  { key: "todo", tone: "TODO", test: row => row.kind === "item" && row.status === "TODO" },
  { key: "blocked", tone: "bad", test: row => row.kind === "item" && row.blocked },
  { key: "updated", tone: "fresh", test: row => row.fresh },
  { key: "waiting", tone: "quiet", test: row => row.status === "WAIT" }
];

// Rows go by status (to do, in progress, waiting, done), then by last activity, most recent first. Only the rows
// the filter lets through are drawn; a section with none is hidden. Returns all the rows.
function fill(id, rows, empty) {
  rows.sort((a, b) => rank[a.status] - rank[b.status] || (b.activity ?? "").localeCompare(a.activity ?? ""));
  const test = filter ? cats.find(cat => cat.key === filter).test : () => true;
  const shown = rows.filter(test);
  const list = document.getElementById(id);
  list.classList.toggle("cards", viewMode === "cards");
  list.innerHTML = shown.length ? shown.map(row => viewMode === "cards" ? row.card : row.html).join("") : filter ? "" : `<div class="empty">${esc(empty)}</div>`;
  list.closest(".group").hidden = !!filter && !shown.length;
  document.getElementById(`${id}Count`).textContent = `· ${filter ? `${shown.length} / ${rows.length}` : rows.length}`;
  // A folded section says how many of its items were updated.
  const fresh = rows.filter(row => row.fresh).length, badge = document.getElementById(`${id}Fresh`);
  badge.hidden = !fresh;
  badge.textContent = t("updatedCount")(fresh);
  return rows;
}

// A PBI I follow, as a row or a card like my own, but nothing is asked of me: no status, no action. It shows its state in
// Azure DevOps, who it is assigned to and my note (the text after its link in PBIs\Followed.md).
function followedRow(item) {
  const note = noteSummary("pbi", item.id);
  const unfollow = `<button class="link" data-unfollow="${item.id}" ${item.myNote ? 'data-note="1"' : ""} title="${esc(t("unfollowTitle"))}">${esc(t(pendingUnfollow() === item.id ? "unfollowConfirm" : "unfollow"))}</button>`;
  const assigned = item.missing ? "" : item.assignedTo ? t("assignedTo")(item.assignedTo) : t("unassigned");
  const mine = item.myNote ? `<span class="muted">${esc(t("myNote"))} ·</span> ${esc(item.myNote)}` : `<span class="muted">${esc(t("noNote"))}</span>`;
  const common = { status: "", pillText: item.missing ? t("followedMissing") : item.state, order: impactPill(item), title: item.title, href: `#pbi/${item.id}`, primary: unfollow };
  return { activity: itemActivity(item), fresh: !!note,
    html: rowHtml({ ...common, meta: [`#${item.id}`, item.area, item.type, assigned].filter(Boolean).map(esc).join(" · ") + ` · ${aged(item.changedDate, t("changed"))}`, line: mine, extra: noteLine("pbi", item.id) }),
    card: cardHtml({ ...common, ref: [`#${item.id}`, item.area].filter(Boolean).map(esc).join(" · "), line: esc(assigned), extra: `<div class="card-note">${mine}</div>`, foot: aged(item.changedDate, t("changed")), note }) };
}

// The section of the followed PBIs: the last changed first. It leaves when the strip filters, which is about what is to do.
function renderFollowed() {
  const rows = (shared.lastData.followed ?? []).map(followedRow).sort((a, b) => (b.activity ?? "").localeCompare(a.activity ?? ""));
  const list = document.getElementById("followed");
  list.classList.toggle("cards", viewMode === "cards");
  list.innerHTML = rows.length ? rows.map(row => viewMode === "cards" ? row.card : row.html).join("") : `<div class="empty">${esc(t("followedEmpty"))}</div>`;
  list.closest(".group").hidden = !!filter;
  document.getElementById("followedCount").textContent = `· ${rows.length}`;
  const fresh = rows.filter(row => row.fresh).length, badge = document.getElementById("followedFresh");
  badge.hidden = !fresh;
  badge.textContent = t("updatedCount")(fresh);
  const { message, failed } = followMessage(), box = document.getElementById("followedMessage");
  box.hidden = !message;
  box.textContent = message;
  box.classList.toggle("bad", failed);
}

// Sprint filter on my PBIs: one chip per sprint, several can be on. An empty selection means all sprints. It starts
// on the current sprint and is kept in localStorage; a sprint that no longer has PBIs drops out.
let selectedSprints = null;
const sprintOf = item => item.iterationPath?.includes("\\") ? item.iterationPath : "";
const sprintLabel = path => path ? path.split("\\").pop() : t("noSprint");

function sprintsFilter() {
  const counts = new Map();
  shared.lastData.workItems.forEach(item => counts.set(sprintOf(item), (counts.get(sprintOf(item)) ?? 0) + 1));
  const sprints = [...counts.keys()].sort((a, b) => (a === "") - (b === "") || a.localeCompare(b, undefined, { numeric: true }));
  const current = shared.lastData.currentSprint?.path;
  if (selectedSprints === null) {
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem("dashboard.sprints")); } catch { }
    selectedSprints = new Set(Array.isArray(stored) ? stored : counts.has(current) ? [current] : []);
  }
  selectedSprints.forEach(path => { if (!counts.has(path)) selectedSprints.delete(path); });

  const chip = (value, label, on) => `<button data-sprint="${esc(value)}" aria-pressed="${on}" class="${on ? "on" : ""}">${esc(label)}</button>`;
  document.getElementById("sprints").innerHTML =
    sprints.map(path => chip(path, sprintLabel(path) + (path === current ? ` · ${t("currentSprint")}` : ""), selectedSprints.has(path))).join("")
    + chip("*", t("allSprints"), !selectedSprints.size);
  return shared.lastData.workItems.filter(item => !selectedSprints.size || selectedSprints.has(sprintOf(item)));
}

export function toggleSprint(value) {
  if (value === "*") selectedSprints.clear();
  else if (selectedSprints.has(value)) selectedSprints.delete(value);
  else selectedSprints.add(value);
  try { localStorage.setItem("dashboard.sprints", JSON.stringify([...selectedSprints])); } catch { }
  hooks.render();
}

// Draws the strip and the rows of the Today view; returns how many rows are to do.
export function renderToday() {
  const items = sprintsFilter();
  const reviews = shared.lastData.reviews.map(reviewRow), mine = items.map(itemRow);
  const everything = [...reviews, ...mine];
  if (filter && !everything.some(cats.find(cat => cat.key === filter).test)) filter = null;
  fill("reviews", reviews, t("emptyReviews"));
  fill("items", mine, t(shared.lastData.workItems.length ? "emptyFilter" : "emptyItems"));
  renderFollowed();

  const count = status => everything.filter(row => row.status === status).length;
  const legend = [["TODO", "todo"], ["WIP", "wip"], ["WAIT", "wait"], ["OK", "done"]]
    .map(([status, label]) => `<span class="legend ${status}" title="${esc(t("statusHelp")[status])}"><i></i>${esc(t(label)(count(status)))}</span>`).join("");
  const buttons = cats.map(cat => {
    const n = everything.filter(cat.test).length;
    return `<button class="cat ${cat.tone}" type="button" data-cat="${cat.key}" aria-pressed="${filter === cat.key}" ${n ? "" : "disabled"}><b>${n}</b><span>${esc(t("cats")[cat.key])}</span></button>`;
  }).join("");
  document.getElementById("todoStrip").innerHTML = `<div class="strip-head"><h2>${esc(t("stripTitle"))}</h2><div class="counts">${legend}</div></div>
    <div class="cats">${buttons}</div>${filter ? `<div><button class="link" type="button" data-cat="">${esc(t("showEverything"))}</button></div>` : ""}`;

  document.querySelectorAll("[data-home-view]").forEach(button => button.setAttribute("aria-pressed", button.dataset.homeView === viewMode));
  document.querySelectorAll("[data-fold]").forEach(button => {
    const open = !folded[button.dataset.fold];
    button.setAttribute("aria-expanded", open);
    button.title = button.ariaLabel = t(open ? "fold" : "unfold");
    button.closest(".group").classList.toggle("folded", !open);
  });
  return count("TODO");
}

// Clicks on the view switch, the chevrons of the sections and the counters of the strip (called by the page's click listener).
export function homeClick(e) {
  const view = e.target.closest("[data-home-view]"), fold = e.target.closest("[data-fold]"), cat = e.target.closest("[data-cat]");
  if (view) viewMode = view.dataset.homeView;
  else if (fold) folded[fold.dataset.fold] = !folded[fold.dataset.fold];
  else if (cat) filter = cat.dataset.cat && cat.dataset.cat !== filter ? cat.dataset.cat : null;
  else return;
  keep();
  hooks.render();
  // The strip was drawn again: the counter that was clicked takes the focus back.
  if (cat) document.querySelector(`[data-cat="${filter ?? ""}"]`)?.focus();
}

// Review of any PBI or pull request typed in the box, picked by the PBI / PR selector. "#249499" means a PBI and
// "!55769" or "PR 55769" a pull request, whatever the selector says. Anything else is refused before calling the server.
const reviewKind = () => document.getElementById("reviewKind").value;
export const updateReviewPlaceholder = () =>
  document.getElementById("pbiReviewId").placeholder = t(reviewKind() === "pr" ? "prReviewPlaceholder" : "pbiReviewPlaceholder");
const clearReviewError = () => {
  document.getElementById("pbiReviewId").classList.remove("invalid");
  const note = document.getElementById("pbiReviewError");
  note.textContent = note.title = "";
  note.classList.remove("ok");
};
document.getElementById("pbiReview").onsubmit = event => {
  event.preventDefault();
  const input = document.getElementById("pbiReviewId");
  let value = input.value.trim(), kind = reviewKind();
  if (/^#/.test(value)) { kind = "pbi"; value = value.slice(1); }
  else if (/^(!|pr\s*)/i.test(value)) { kind = "pr"; value = value.replace(/^(!|pr\s*)/i, ""); }
  document.getElementById("reviewKind").value = kind;
  const valid = /^\d{1,9}$/.test(value) && Number(value) > 0;
  clearReviewError();
  input.classList.toggle("invalid", !valid);
  document.getElementById("pbiReviewError").textContent = valid ? "" : t(kind === "pr" ? "prReviewInvalid" : "pbiReviewInvalid");
  const button = document.getElementById("pbiReviewButton");
  if (!valid || button.disabled) return;
  if (kind !== "pr") { openClaude(button, `pbi-review/${Number(value)}`); return; }
  // A typed PR: the server first adds me as an optional reviewer, then the PR shows in my code reviews.
  openClaude(button, `review/${Number(value)}`, "&addReviewer=1").then(result => {
    const note = document.getElementById("pbiReviewError");
    note.classList.toggle("ok", result?.reviewer !== "failed");
    note.textContent = result?.reviewer ? t("reviewerOutcome")[result.reviewer] : "";
    if (result?.reviewer === "failed") note.title = result.detail ?? "";
    if (result?.reviewer === "added") hooks.load();
  });
};
document.getElementById("pbiReviewId").oninput = clearReviewError;
document.getElementById("reviewKind").onchange = () => { clearReviewError(); updateReviewPlaceholder(); };
