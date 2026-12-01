import { itemActivity } from "../status.js";
import { hooks, shared } from "../state.js";
import { t } from "../texts.js";
import { aged, esc, frontmatter, markdown, pill, shortDateTime } from "../util.js";
import { followMessage, pendingUnfollow, sendNote } from "./followed.js";
import { backLink, descriptionBlock, finishPage, historyPanel, stepPanel } from "./parts.js";
import { formValues, questions, questionsPanel, restoreForm, stateOf } from "./questions.js";

// The page of a PBI I follow (#pbi/<id>/<tab>). It is not mine, so it has no status and no action: a tab for each file
// of its folder in the vault (the summary, the context, the documents, my comments, the impact for us), then what the
// page reads on its own (the PBIs it is linked to in Azure DevOps, its questions, its history). Every tab says which
// file it writes, and the same files can be edited by hand in Obsidian.
export const followedTabs = ["01-summary", "context", "documents", "comments", "impact", "linked", "06-open-questions", "history"];

// The impact for our team, from the frontmatter of impact.md: none, watch, adapt, or "" when it is not set.
const impactOf = item => frontmatter(item.notes?.impact?.markdown).fields.level || "";
const impactStatus = { none: "OK", watch: "WAIT", adapt: "TODO" };
export const impactPill = (item, extra = "") => { const level = impactOf(item); return pill(impactStatus[level] ?? "", t("fpImpact")[level || "unset"], extra); };

// A file of the PBI's folder as { fields, body } (without its first heading), or null when it does not exist.
function note(item, name) {
  const report = item.notes?.[name];
  if (!report) return null;
  const { fields, body } = frontmatter(report.markdown);
  return { fields, body: body.replace(/^\s*# .*\n+/, "").trim(), report };
}

// What is being edited (the context or the impact) and whether the form of a document is open: kept by the page.
let editing = null, addingDoc = false, shown = "";

const comments = item => (note(item, "comments")?.body ?? "").split(/^### /m).slice(1).map(chunk => {
  const [date, ...text] = chunk.split("\n");
  return { date: date.trim(), text: text.join("\n").trim() };
});

const pagePath = item => `PBIs/pbi-${item.id}/page.md`;
const fileBar = (item, name, report) => `<div class="panel-bar"><span>${esc(t("fpFileIn")(`PBIs/pbi-${item.id}/${name}`))}${report ? ` · ${aged(report.fields.updated || report.report.updated, t("updatedAgo"))}` : ""}</span></div>`;
const button = (attribute, label, cls = "") => `<button type="button" class="${cls}" ${attribute}>${esc(label)}</button>`;
const empty = (item, tab) => ({
  "01-summary": !item.files?.["01-summary"], context: !note(item, "context"), documents: !item.notes?.documents?.length, comments: !comments(item).length,
  impact: !note(item, "impact"), linked: !item.linked?.length, "06-open-questions": !questions.some(q => q.pbi === item.id),
})[tab] ?? false;

export function renderFollowedPbi(view, item) {
  const key = `${item.id}/${shared.pbiRoute.tab}`;
  if (key !== shown) [shown, editing, addingDoc] = [key, null, false];
  const tab = followedTabs.includes(shared.pbiRoute.tab) ? shared.pbiRoute.tab : "01-summary";
  const keptForm = formValues(view), keptFields = keepFields(view);
  const count = {
    documents: item.notes?.documents?.length, comments: comments(item).length, linked: item.linked?.length,
  };
  const tabLink = name => {
    const waiting = name === "06-open-questions" && questions.filter(q => q.pbi === item.id && stateOf(q) === "waiting").length;
    const tag = waiting ? pill("TODO", t("qCounts").waiting(waiting), "small") : name === "impact" && impactOf(item) ? impactPill(item, "small")
      : count[name] ? `<span class="pill small">${count[name]}</span>` : "";
    return `${name === "linked" ? '<span class="sep" aria-hidden="true"></span>' : ""}
      <a href="#pbi/${item.id}/${name}" role="tab" aria-selected="${name === tab}" class="${name === tab ? "on" : ""} ${empty(item, name) ? "missing" : ""}">${esc(t("fpTabs")[name])}${tag}</a>`;
  };
  const { message, failed } = followMessage();
  const where = [`#${item.id}`, item.type, item.area, item.missing ? t("followedMissing") : item.assignedTo ? t("assignedTo")(item.assignedTo) : t("unassigned"), item.iteration,
    aged(itemActivity(item), t("lastActivity"))].filter(Boolean).map(esc).join(" · ");

  view.innerHTML = `<div class="links">${backLink()}<a href="${esc(item.url)}" target="_blank" style="margin-left:auto">${esc(t("openInAdo"))}</a></div>
    <div class="pbi-head">
      <div class="row-meta">${item.missing ? "" : pill("", item.state)}${impactPill(item)}<span>${where}</span></div>
      <h1>${esc(item.title)}</h1>
    </div>
    <section class="row banner"><div class="row-text">
        <div class="label">${esc(t("myNote"))}</div>
        <div class="next">${item.myNote ? esc(item.myNote) : `<span class="muted">${esc(t("noNote"))}</span>`}</div></div>
      <span class="row-actions"><button class="link" data-unfollow="${item.id}" ${item.myNote ? 'data-note="1"' : ""} title="${esc(t("unfollowTitle"))}">${esc(t(pendingUnfollow() === item.id ? "unfollowConfirm" : "unfollow"))}</button></span></section>
    <div class="steptabs" role="tablist">${followedTabs.map(tabLink).join("")}</div>
    ${message ? `<div class="toast ${failed ? "bad" : ""}" role="status">${esc(message)}</div>` : ""}
    ${panel(item, tab)}`;
  restoreForm(view, keptForm);
  keptFields();
  finishPage(view);
}

function panel(item, tab) {
  switch (tab) {
    case "context": return contextPanel(item);
    case "documents": return documentsPanel(item);
    case "comments": return commentsPanel(item);
    case "impact": return impactPanel(item);
    case "linked": return linkedPanel(item);
    case "06-open-questions": return questionsPanel(item);
    case "history": return historyPanel(item);
    default: return `${descriptionBlock(item)}${stepPanel(item, "01-summary")}`;
  }
}

// ------------------------------------------------------------ context and impact: a text I write, edited in a form

const markdownBox = (item, text) => `<div class="markdown" data-vault="${esc(pagePath(item))}">${markdown(text)}</div>`;

function textForm(kind, item, text, extra = "") {
  return `<form class="row pad fp-form" data-keep data-fp="${kind}">${extra}
    <label>${esc(t("fpText"))}<textarea name="text" rows="10">${esc(text)}</textarea></label>
    <div class="row-actions"><button type="submit" class="primary">${esc(t("fpSave"))}</button>${button("data-fp-cancel", t("fpCancel"))}</div></form>`;
}

function contextPanel(item) {
  const context = note(item, "context");
  if (editing === "context") return textForm("context", item, context?.body ?? "");
  return `<section class="row panel">${fileBar(item, "context.md", context)}
    ${context ? markdownBox(item, context.body) : `<div class="fp-body"><p class="muted">${esc(t("fpContextEmpty"))}</p></div>`}
    <div class="fp-body"><div class="row-actions">${button('data-fp-edit="context"', t("fpEdit"))}</div></div></section>`;
}

const oursOf = item => (note(item, "impact")?.fields.ours ?? "").match(/\d+/g)?.map(Number) ?? [];

function impactPanel(item) {
  const impact = note(item, "impact"), level = impactOf(item), ours = oursOf(item);
  if (editing === "impact") {
    const levels = ["", "none", "watch", "adapt"].map(value => `<option value="${value}" ${value === level ? "selected" : ""}>${esc(t("fpImpact")[value || "unset"])}</option>`).join("");
    return textForm("impact", item, impact?.body ?? "", `<div class="fp-grid">
      <label>${esc(t("fpLevel"))}<select name="level">${levels}</select></label>
      <label>${esc(t("fpOurPbis"))}<input name="ours" value="${esc(ours.join(", "))}" inputmode="numeric" placeholder="1187, 1219"></label></div>`);
  }
  const mine = id => shared.lastData.workItems.find(workItem => workItem.id === id) ?? shared.lastData.followed?.find(workItem => workItem.id === id);
  return `<section class="row panel">${fileBar(item, "impact.md", impact)}
    <div class="fp-body"><div class="row-meta">${impactPill(item)}<span class="muted">${esc(t("fpImpactHelp")[level || "unset"])}</span></div></div>
    ${impact?.body ? markdownBox(item, impact.body) : `<div class="fp-body"><p class="muted">${esc(t("fpImpactEmpty"))}</p></div>`}
    <div class="fp-body"><div><div class="label">${esc(t("fpOurPbis"))}</div>
      ${ours.length ? `<ul class="fp-list">${ours.map(id => `<li><a href="#pbi/${id}">#${id}</a>${mine(id) ? ` ${esc(mine(id).title)}` : ""}</li>`).join("")}</ul>` : `<span class="muted">${esc(t("fpNoOurPbis"))}</span>`}</div>
    <div class="row-actions">${button('data-fp-edit="impact"', t("fpEdit"))}</div></div></section>`;
}

// ------------------------------------------------------------ comments

function commentsPanel(item) {
  const list = comments(item);
  return `<form class="row pad fp-form" data-keep data-fp="comment">
      <label>${esc(t("fpAddComment"))}<textarea name="text" rows="4" placeholder="${esc(t("fpCommentPlaceholder"))}"></textarea></label>
      <div class="row-actions"><button type="submit" class="primary">${esc(t("fpAdd"))}</button></div></form>
    ${list.length ? `<section class="row">${fileBar(item, "comments.md", note(item, "comments"))}<div class="fp-body fp-list">${list.map(entry => `<div class="fp-entry">
      <time>${esc(shortDateTime(entry.date))}</time>${markdownBox(item, entry.text)}</div>`).join("")}</div></section>` : `<div class="empty">${esc(t("fpNoComments"))}</div>`}`;
}

// ------------------------------------------------------------ documents

const size = bytes => bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;

function documentsPanel(item) {
  const documents = item.notes?.documents ?? [];
  const sources = Object.entries(t("fpSources")).map(([value, label]) => `<option value="${value}">${esc(label)}</option>`).join("");
  const form = `<form class="row pad fp-form" data-keep data-fp="document">
      <div class="fp-grid">
        <label>${esc(t("fpDocFile"))}<input type="file" name="file"></label>
        <label>${esc(t("fpDocTitle"))}<input name="title" autocomplete="off"></label>
        <label>${esc(t("fpDocSource"))}<select name="source">${sources}</select></label>
        <label>${esc(t("fpDocDate"))}<input type="date" name="date"></label>
        <label>${esc(t("fpDocFrom"))}<input name="from" autocomplete="off"></label>
        <label>${esc(t("fpDocLink"))}<input name="link" placeholder="https://..." autocomplete="off"></label>
        <label class="wide">${esc(t("fpDocText"))}<textarea name="text" rows="5"></textarea></label></div>
      <div class="muted">${esc(t("fpDocHint"))}</div>
      <div class="row-actions"><button type="submit" class="primary">${esc(t("fpDocSave"))}</button>${button("data-fp-cancel", t("fpCancel"))}</div></form>`;
  const card = document => {
    const { fields } = frontmatter(document.note.markdown);
    const link = /^https?:\/\//.test(fields.link ?? "") ? `<a href="${esc(fields.link)}" target="_blank">${esc(t("fpSourceLink"))}</a>` : "";
    const files = document.files.map(file => `<a href="/api/documents/${item.id}/${encodeURIComponent(document.folder)}/${encodeURIComponent(file.name)}" target="_blank">${esc(file.name)}</a> <span class="muted">(${size(file.size)})</span>`);
    return `<article class="row pad fp-doc"><div class="fp-head"><span class="fp-chip">${esc(t("fpSources")[fields.source] ?? fields.source ?? "")}</span>
        <span data-vault="${esc(pagePath(item))}"><a href="documents/${esc(document.folder)}/${esc(document.folder)}.md">${esc(fields.title || document.folder)}</a></span>
        <span class="muted">${esc([fields.date, fields.from].filter(Boolean).join(" · "))}</span></div>
      ${fields.summary ? `<div class="fp-summary">${esc(fields.summary)}</div>` : ""}
      ${files.length || link ? `<div class="fp-files">${[...files, link].filter(Boolean).join(" · ")}</div>` : ""}</article>`;
  };
  return `<div class="head-row"><span class="muted">${esc(t("fpDocCount")(documents.length))}</span>${addingDoc ? "" : button("data-fp-adddoc", t("fpAddDocument"), "primary")}</div>
    ${addingDoc ? form : ""}
    ${documents.length ? `<div class="fp-list">${documents.map(card).join("")}</div>` : addingDoc ? "" : `<div class="empty">${esc(t("fpNoDocuments"))}</div>`}`;
}

// ------------------------------------------------------------ the PBIs it is linked to in Azure DevOps

function linkedPanel(item) {
  const list = item.linked ?? [];
  if (!list.length) return `<div class="empty">${esc(t("fpNoLinked"))}</div><div class="muted">${esc(t("fpLinkedHint"))}</div>`;
  const known = id => shared.lastData.workItems.some(workItem => workItem.id === id) ? "mine" : shared.lastData.followed?.some(workItem => workItem.id === id) ? "followed" : "";
  return `<div class="list">${list.map(link => {
    const who = known(link.id);
    return `<article class="row"><div class="row-main"><div class="row-text">
        <div class="row-meta">${pill("", link.state)}<span>${[`#${link.id}`, t("fpLinkKinds")[link.kind] ?? link.kind, link.type, link.iteration, link.assignedTo].filter(Boolean).map(esc).join(" · ")}</span>
          ${who ? `<span class="pill small">${esc(t(who === "mine" ? "fpMine" : "followedPill"))}</span>` : ""}</div>
        <h3>${who ? `<a href="#pbi/${link.id}">${esc(link.title)}</a>` : esc(link.title)}</h3></div>
      <div class="row-actions">${who ? `<a class="btn" href="#pbi/${link.id}">${esc(t("details"))}</a>` : ""}<a class="link" href="${esc(link.url)}" target="_blank">${esc(t("openInAdo"))}</a></div></div></article>`;
  }).join("")}</div><div class="muted">${esc(t("fpLinkedHint"))}</div>`;
}

// ------------------------------------------------------------ the forms

// What was typed in the forms of the page survives a redraw (the page draws again when its data changes).
function keepFields(view) {
  const kept = new Map();
  view.querySelectorAll("form[data-keep] [name]").forEach(field => {
    if (field.type === "file") return;
    kept.set(`${field.form.dataset.fp}.${field.name}`, { value: field.value, focused: field === document.activeElement, start: field.selectionStart, end: field.selectionEnd });
  });
  return () => view.querySelectorAll("form[data-keep] [name]").forEach(field => {
    const state = kept.get(`${field.form.dataset.fp}.${field.name}`);
    if (!state || field.type === "file") return;
    field.value = state.value;
    if (state.focused) { field.focus(); try { field.setSelectionRange(state.start, state.end); } catch { } }
  });
}

document.addEventListener("click", e => {
  if (!e.target.closest("#pbiView")) return;
  const edit = e.target.closest("[data-fp-edit]"), cancel = e.target.closest("[data-fp-cancel]"), add = e.target.closest("[data-fp-adddoc]");
  if (edit) editing = edit.dataset.fpEdit;
  else if (cancel) [editing, addingDoc] = [null, false];
  else if (add) addingDoc = true;
  else return;
  hooks.renderPbi();
});

document.addEventListener("submit", async e => {
  const form = e.target.closest("form[data-fp]");
  if (!form || !form.closest("#pbiView") || !shared.pbiRoute) return;
  e.preventDefault();
  const kind = form.dataset.fp, id = shared.pbiRoute.id, data = new FormData(form);
  let payload = { id, text: data.get("text") };
  if (kind === "document") { data.set("id", id); payload = data; }
  else if (kind === "impact") Object.assign(payload, { level: data.get("level"), ours: (String(data.get("ours")).match(/\d+/g) ?? []).map(Number) });
  const submit = form.querySelector("[type=submit]");
  submit.disabled = true;
  try {
    if (await sendNote(kind, payload)) { form.reset(); [editing, addingDoc] = [null, false]; }
  } finally { submit.disabled = false; }
});
