import { shared } from "../state.js";
import { lang, t } from "../texts.js";
import { aged, esc, frontmatter, markdown, safeHtml, shortDateTime } from "../util.js";

// Pieces the pages of a PBI and of a pull request share.

// A comment thread of a pull request, whole: its file and line, a link to Azure DevOps and its comments.
export const plainText = text => String(text ?? "").replace(/[`*_>#\[\]]/g, "").replace(/\s+/g, " ").trim();
export const conversationHtml = thread => `<div class="conversation">
    <div class="where">${thread.file ? `<code>${esc(thread.file)}${thread.line ? `:${thread.line}` : ""}</code>` : `<span>${esc(t("prLevelThread"))}</span>`}
      <a href="${esc(thread.url)}" target="_blank">${esc(t("openInAdo"))}</a></div>
    ${thread.comments.map(comment => `<div class="comment"><b>${esc(comment.author)}</b> <span class="muted">· ${aged(comment.date, t("since"))}</span>
      <div class="markdown">${markdown(comment.content ?? "")}</div></div>`).join("")}
  </div>`;

// A markdown file of the vault in a panel: where it comes from, the FR / EN switch when its French copy exists (else
// `translate`, a button that asks Claude to write it), `action` (run Claude on it again), then the file. A missing
// file says what Claude would write there.
export function filePanel(report, { translate, action, missing, cards }) {
  if (!report) return `<section class="row empty-step"><h2>${esc(missing.title)}</h2><p class="muted">${esc(missing.help)}</p>${missing.button}</section>`;
  // An older file may exist in French only: it then comes as the main one, with nothing to switch to or translate.
  const frenchOnly = report.file.endsWith(".fr.md");
  const shown = shared.docLang ?? lang;
  const doc = shown === "fr" && report.fr ? report.fr : report;
  const { fields, body } = frontmatter(doc.markdown);
  const sessions = (fields.sessions || fields.session || "").replace(/[\[\]]/g, "").split(",").filter(id => id.trim()).length;
  const language = report.fr
    ? `<span class="seg" role="group" aria-label="${esc(t("fileLanguage"))}">${["fr", "en"].map(code =>
        `<button data-doclang="${code}" aria-pressed="${code === shown}">${code.toUpperCase()}</button>`).join("")}</span>`
    : frenchOnly ? "" : translate;
  const bar = `<div class="panel-bar"><span>${[doc.file.split("/").pop(), aged(fields.updated || doc.updated, t("updatedAgo")), sessions && t("writtenBySessions")(sessions),
        !report.fr && !frenchOnly && t("englishOnly")].filter(Boolean).map(esc).join(" · ")}</span>
      <span class="row-actions">${language}${action || ""}</span></div>`;
  // `cards` (the explainers): the text before the first heading is the head of the page, each "##" section is a card,
  // and a later "#" heading (the parts of a pull request's explainer) is a divider between cards.
  if (cards) {
    const [head, ...sections] = body.split(/^(?=#{1,2} )/m).map(part => part.replace(/(\r?\n)+-{3,}\s*$/, "").trim()).filter(part => part && !/^-{3,}$/.test(part));
    const asHead = head?.startsWith("# ") ? head : null, parts = asHead ? sections : [head, ...sections].filter(Boolean);
    const vault = `data-vault="${esc(doc.file)}"`;
    return `<section class="row panel">${bar}${asHead ? `<div class="markdown ex-head" ${vault}>${markdown(asHead)}</div>` : ""}</section>
      <div class="ex-cards">${parts.map(part => part.startsWith("# ")
        ? `<div class="markdown ex-part" ${vault}>${markdown(part)}</div>`
        : `<section class="row ex-card"><div class="markdown" ${vault}>${markdown(part)}</div></section>`).join("")}</div>`;
  }
  return `<section class="row panel">${bar}
    <div class="markdown" data-vault="${esc(doc.file)}">${markdown(body)}</div></section>`;
}

// A working file of the PBI, with a button that runs Claude on this step again.
export function stepPanel(item, step) {
  const claude = (kind, label, cls) =>
    `<button class="${cls}" data-claude="${kind}/${item.id}" data-query="&amp;step=${step}" data-label="${label}">${esc(t(label))}</button>`;
  return filePanel(item.files?.[step], { cards: step === "08-explainer", translate: claude("translate", "claudeTranslate", "dashed"), action: claude("step", "claudeStep", ""),
    missing: { title: t("stepMissing")(t("steps")[step]), help: t("stepHelp")[step], button: claude("step", "claudeStepStart", "primary") } });
}

// After a PBI or PR page is drawn: links of the markdown open a new tab, and "show more" goes away when the folded
// description already shows whole.
export function finishPage(view) {
  view.querySelectorAll(".markdown a").forEach(a => a.target = "_blank");
  drawDiagrams(view);
  const desc = view.querySelector(".desc");
  if (desc && !shared.descOpen && desc.scrollHeight <= desc.clientHeight + 2) view.querySelector("[data-desc-toggle]").hidden = true;
}
// The ```mermaid blocks of the markdown (the explainer's diagram) drawn by mermaid, loaded from the CDN the first time
// one is on the page. If the CDN is unreachable the block stays as the text it is.
let mermaidLoad;
function drawDiagrams(view) {
  const blocks = [...view.querySelectorAll("code.language-mermaid")];
  if (!blocks.length) return;
  mermaidLoad ??= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement("script"), { src: "https://cdnjs.cloudflare.com/ajax/libs/mermaid/10.9.1/mermaid.min.js", onload: () => resolve(window.mermaid), onerror: reject });
    document.head.append(script);
  });
  mermaidLoad.then(mermaid => {
    mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "default" });
    const nodes = blocks.map(block => {
      const holder = Object.assign(document.createElement("div"), { className: "mermaid", textContent: block.textContent });
      block.closest("pre").replaceWith(holder);
      return holder;
    });
    return mermaid.run({ nodes });
  }).catch(() => { mermaidLoad = undefined; });
}

// A PBI or PR page before the first data: the way back, and a spinner while the data loads (if the load failed, the
// error banner says why).
export const pagePlaceholder = () => `<div>${backLink()}</div>${shared.loading ? `<div class="row placeholder"><span class="spinner"></span>${esc(t("loading"))}</div>` : ""}`;
export const backLink = () => `<a class="link" href="#"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>${esc(t("tabToday"))}</a>`;

// The description and the acceptance criteria of a PBI, as written in Azure DevOps, folded to four lines.
export function descriptionBlock(item) {
  const description = [item.description, item.acceptanceCriteria && `<h4>${esc(t("acceptance"))}</h4>${item.acceptanceCriteria}`].filter(Boolean).join("");
  return description ? `<div class="desc-block"><div class="label">${esc(t("description"))}</div>
      <div class="desc markdown ${shared.descOpen ? "open" : ""}">${safeHtml(description)}</div>
      <div><button class="link" data-desc-toggle aria-expanded="${shared.descOpen}">${esc(t(shared.descOpen ? "descLess" : "descMore"))}</button></div></div>` : "";
}

export function historyPanel(item) {
  const text = event => ({
    created: () => t("evCreated")(event.to),
    state: () => t("evState")(event.from ?? "?", event.to),
    sprint: () => t("evSprint")(event.from ?? "-", event.to ?? "-"),
    assigned: () => t("evAssigned")(event.to),
    prCreated: () => t("evPrCreated")(event.pr),
    prMerged: () => t("evPrMerged")(event.pr),
    prAbandoned: () => t("evPrAbandoned")(event.pr),
    session: () => t("evSession"),
  })[event.type]();
  const events = historyEvents(item);
  if (!events.length) return `<div class="empty">${esc(t("noHistory"))}</div>`;
  return `<section class="row timeline">${events.map(event => `<span class="when">${shortDateTime(event.date)}</span>
    <span>${["state", "created"].includes(event.type) ? `<b>${esc(text(event))}</b>` : esc(text(event))}${event.by ? ` · ${esc(event.by)}` : ""}</span>`).join("")}</section>`;
}

// History of a PBI: state, sprint and assignment changes from Azure DevOps, PRs created and closed, Claude sessions,
// newest first.
function historyEvents(item) {
  const events = (item.history ?? []).map(event => ({ ...event }));
  item.pullRequests.forEach(pr => {
    if (pr.createdDate) events.push({ type: "prCreated", date: pr.createdDate, by: pr.author, pr: pr.id });
    if (pr.closedDate && pr.status !== "active") events.push({ type: pr.status === "completed" ? "prMerged" : "prAbandoned", date: pr.closedDate, pr: pr.id });
  });
  (item.sessions ?? []).forEach(session => events.push({ type: "session", date: session.startedAt }));
  return events.sort((a, b) => new Date(b.date) - new Date(a.date));
}
