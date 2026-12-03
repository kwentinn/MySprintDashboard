import { claudeButton, docLink, implemented, pbiPrimary, resumeThreadsButton, threadsButton } from "../claude.js";
import { shared } from "../state.js";
import { itemAction, itemActivity, prAction, signals, votesText } from "../status.js";
import { t } from "../texts.js";
import { aged, cap, esc, markdown, orderPill, pbiSteps, pill, safeHtml, shortDateTime, statusOf } from "../util.js";
import { renderFollowedPbi } from "./followedPage.js";
import { backLink, conversationHtml, descriptionBlock, finishPage, historyPanel, pagePlaceholder, plainText, stepPanel } from "./parts.js";
import { formValues, questions, questionsPanel, restoreForm, stateOf } from "./questions.js";

// The page of one PBI (#pbi/<id>/<tab>): its header (backlog order, status, description folded to four lines), the
// next action of its status file, then one tab per working file of the vault, its pull requests and its history.
export function renderPbi() {
  if (!shared.pbiRoute) return;
  const view = document.getElementById("pbiView");
  if (!shared.lastData) { view.innerHTML = pagePlaceholder(); return; }
  // My PBI, or one I follow (which is not mine: its own page, in followedPage.js).
  const item = [...shared.lastData.workItems, ...shared.lastData.followed ?? []].find(workItem => workItem.id === shared.pbiRoute.id);
  if (!item) { view.innerHTML = `<div>${backLink()}</div><div class="empty">${esc(t("pbiNotFound")(shared.pbiRoute.id))}</div>`; return; }
  if (item.followed) { renderFollowedPbi(view, item); return; }

  const [status] = itemAction(item);
  const state = statusOf(item), keptForm = formValues(view);
  // The explainer comes right after the overview: it is the way in for a reader who does not code.
  const tabs = ["overview", "08-explainer", ...pbiSteps.filter(step => step !== "08-explainer"), ...(item.pullRequests.length ? ["pr"] : []), "history"];
  const tab = tabs.includes(shared.pbiRoute.tab) ? shared.pbiRoute.tab : "overview";
  const openThreads = item.pullRequests.reduce((sum, pr) => sum + (pr.openThreads ?? 0), 0);
  const tabLink = name => {
    const step = pbiSteps.includes(name);
    const label = step ? t("steps")[name] : name === "pr" ? t("tabPr") : name === "overview" ? t("overview") : t("history");
    const waiting = name === "06-open-questions" && questions.filter(q => q.pbi === item.id && stateOf(q) === "waiting").length;
    const tag = waiting ? pill("TODO", t("qCounts").waiting(waiting), "small")
      : name === "pr" && openThreads ? pill("TODO", t("openThreads")(openThreads), "small") : "";
    return `${name === "pr" || (name === "history" && !tabs.includes("pr")) ? '<span class="sep" aria-hidden="true"></span>' : ""}
      <a href="#pbi/${item.id}/${name}" role="tab" aria-selected="${name === tab}" class="${name === tab ? "on" : ""} ${step && !item.files?.[name] && !(name === "06-open-questions" && questions.some(q => q.pbi === item.id)) ? "missing" : ""}">${esc(label)}${tag}</a>`;
  };
  const firstLine = state && plainText(state.body.split(/\r?\n/).find(line => line.trim()) ?? "");

  view.innerHTML = `<div class="links">${backLink()}<a href="${esc(item.url)}" target="_blank" style="margin-left:auto">${esc(t("openInAdo"))}</a></div>
    <div class="pbi-head">
      <div class="row-meta">${orderPill(item.backlogOrder, item.iteration)}${pill(status, t("statusNames")[status])}
        <span>${[`#${item.id}`, item.type, item.iteration, item.state, item.tags, aged(itemActivity(item), t("lastActivity"))].filter(Boolean).map(esc).join(" · ")}</span></div>
      <h1>${esc(item.title)}</h1>
    </div>
    ${descriptionBlock(item)}
    <section class="row banner"><div class="row-text">
        ${state ? `<div class="label">${aged(state.fields.updated || state.file.updated, t("nextHead"))}</div>
          <div class="next">${esc(state.fields.next || firstLine)}</div>
          <div class="${state.fields.blockedBy ? "bad" : "muted"}">${state.fields.blockedBy ? `${esc(t("blockedBy"))} ${esc(state.fields.blockedBy)}` : esc(t("notBlocked"))}
            · ${docLink(`pbi:${item.id}:00-status`, t("readStatus"))}</div>`
          : `<div class="muted">${esc(t("noStatus"))}</div>`}</div>
      <span class="row-actions">${item.lastSession && !implemented(item) ? claudeButton("pbi", item.id, "claudePbi", "", "link") : ""}${pbiPrimary(item, "primary")}</span></section>
    <div class="steptabs" role="tablist">${tabs.map(tabLink).join("")}</div>
    ${tab === "overview" ? overviewPanel(item, state) : tab === "pr" ? pullRequestsPanel(item) : tab === "history" ? historyPanel(item)
      : tab === "06-open-questions" ? questionsPanel(item) : stepPanel(item, tab)}`;
  restoreForm(view, keptForm);
  finishPage(view);
}

const icon = path => `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;

// The PBI at a glance: its steps, its active pull requests (a stack when one targets the branch of another), then the
// key points and what is left, two lists Claude writes in the frontmatter of the status (workspace CLAUDE.md).
function overviewPanel(item, state) {
  const steps = pbiSteps.map(step => {
    const asked = step === "06-open-questions" ? questions.filter(q => q.pbi === item.id) : [];
    const waiting = asked.filter(q => stateOf(q) === "waiting").length;
    const kind = waiting ? "waiting" : step === state?.fields.step ? "current" : item.files?.[step] || asked.length ? "done" : "missing";
    const mark = waiting ? String(waiting) : kind === "done" ? icon("M5 12l5 5L20 7") : kind === "current" ? icon("M12 5v14M5 12h14") : "";
    return `<a class="ov-step ${kind}" href="#pbi/${item.id}/${step}"><span class="ov-dot">${mark}</span>${esc(t("steps")[step])}</a>`;
  }).join("");

  const arrow = icon("M19 12H5M11 6l-6 6 6 6");
  const pullRequests = item.pullRequests.filter(pr => pr.status === "active").map(pr => {
    const [status, hint] = prAction(pr);
    if (!pr.base) return `<div class="ov-pr-line">${pill(status, cap(hint))}<a href="#pr/${pr.id}">PR ${pr.id} · ${esc(pr.title)}</a>
      <span class="muted">${esc(pr.repository)} → ${esc(pr.targetBranch)}</span></div>`;
    const base = pr.base;
    return `<div class="label">${esc(t("ovStack"))}</div>
      <div class="ov-stack"><span class="ov-branch">${esc(base.targetBranch)}</span>${arrow}
        <a class="ov-pr TODO" href="${esc(base.url)}" target="_blank"><b>PR ${base.id} · ${esc(base.author)}</b><span>${esc(base.title)}${base.openThreads ? ` · ${esc(t("openThreads")(base.openThreads))}` : ""}</span></a>${arrow}
        <a class="ov-pr WAIT" href="#pr/${pr.id}"><b>PR ${pr.id} · ${esc(pr.isMine ? t("ovMine") : pr.author)}</b><span>${esc(pr.title)} · ${esc(hint)}</span></a></div>
      <div class="bad">${esc(t("ovStackWait")(pr.id, base.id, base.targetBranch))}</div>`;
  });

  const fields = state?.fields ?? {};
  const highlights = (Array.isArray(fields.highlights) ? fields.highlights : []).filter(card => typeof card === "object" && (card.title || card.text));
  const left = (Array.isArray(fields.left) ? fields.left : []).map(line => typeof line === "string" ? line : Object.values(line).join(": "));
  const rewrite = `<button data-claude="step/${item.id}" data-query="&amp;step=00-status" data-label="claudeOverview">${esc(t("claudeOverview"))}</button>`;

  return `<section class="row ov-steps" aria-label="${esc(t("ovSteps"))}">${steps}</section>
    ${pullRequests.length ? `<section class="row pad ov-prs">${pullRequests.join("")}</section>` : ""}
    ${highlights.length ? `<section class="ov-cards" aria-label="${esc(t("ovHighlights"))}">${highlights.map(card =>
      `<div class="row ov-card"><div class="label">${esc(card.title ?? "")}</div><div>${esc(card.text ?? "")}</div></div>`).join("")}</section>` : ""}
    ${left.length ? `<section class="row pad ov-left"><div class="label">${esc(t("ovLeft"))}</div>
      <div class="ov-chips">${left.map(line => `<span class="pill">${esc(line)}</span>`).join("")}</div></section>` : ""}
    <div class="ov-foot"><span>${highlights.length || left.length ? aged(fields.updated || state.file.updated, t("ovWritten")) : esc(t("ovNone"))}</span>${rewrite}</div>`;
}

// The pull requests of the PBI: what each asks, then its open comment threads whole. Resolved threads are only counted.
function pullRequestsPanel(item) {
  return `<div class="list">${item.pullRequests.map(pr => {
    const [status, hint] = prAction(pr);
    const active = pr.status === "active";
    const resolved = (pr.totalThreads ?? 0) - (pr.openThreads ?? 0);
    return `<section class="row ${active ? "" : "dim"}"><div class="row-main"><div class="row-text">
          <div class="row-meta">${pill(status, cap(hint))}<span>PR ${pr.id} · ${esc(pr.repository)}${active ? ` → ${esc(pr.targetBranch)} · ${aged(pr.createdDate, t("since"))}` : ""}</span></div>
          <h3><a href="#pr/${pr.id}">${esc(pr.title)}</a></h3>
          ${active ? `<div class="row-line">${signals(pr)}</div><div class="muted">${esc(t("votesLabel"))} ${votesText(pr)}</div>` : ""}</div>
        <div class="row-actions">${threadsButton(pr, "primary") || ""}${resumeThreadsButton(pr, "") || ""}<a class="btn" href="#pr/${pr.id}">${esc(t("details"))}</a></div></div></section>
      ${(pr.threads ?? []).map(thread => `<section class="row pad">${conversationHtml(thread)}</section>`).join("")}
      ${active && resolved > 0 ? `<section class="row pad muted">${esc(t("resolvedThreads")(resolved))}</section>` : ""}`;
  }).join("")}</div>`;
}
