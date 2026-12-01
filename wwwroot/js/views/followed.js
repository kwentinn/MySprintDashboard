import { hooks, shared } from "../state.js";
import { t } from "../texts.js";

// Following a PBI that is not mine: the server adds or removes its line in the vault's PBIs\Followed.md (POST
// /api/followed) and the page reads everything again. The note of a PBI is written in that file, in Obsidian.
let message = "", failed = false, pending = null;

// What the section says after the last action, and whether it failed.
export const followMessage = () => ({ message, failed });
// The PBI whose "stop following" waits for a second click (its line holds a note, which goes with it).
export const pendingUnfollow = () => pending;

// The message goes away by itself.
let timer;
const clearLater = () => { clearTimeout(timer); timer = setTimeout(() => { message = ""; hooks.render(); }, 8000); };

async function send(action, id) {
  pending = null;
  try {
    const response = await fetch("/api/followed", { method: "POST", headers: { "X-Dashboard": "1", "Content-Type": "application/json" }, body: JSON.stringify({ action, id }) });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).detail ?? `HTTP ${response.status}`);
    // A PBI assigned to me is in My PBIs, not in this section.
    const mine = action === "follow" && shared.lastData?.workItems.some(item => item.id === id);
    [message, failed] = [t(mine ? "followMine" : action === "follow" ? "followAdded" : "followRemoved")(id), false];
  } catch (error) {
    [message, failed] = [error.message, true];
  }
  hooks.load();
  clearLater();
  return !failed;
}

// What I keep about a followed PBI (POST /api/followed/<kind>: comment, context, impact, or document with its file as
// a FormData): the server writes it in the PBI's folder of the vault and the page reads everything again.
export async function sendNote(kind, payload) {
  const form = payload instanceof FormData;
  try {
    const response = await fetch(`/api/followed/${kind}`, { method: "POST", headers: form ? { "X-Dashboard": "1" } : { "X-Dashboard": "1", "Content-Type": "application/json" }, body: form ? payload : JSON.stringify(payload) });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).detail ?? `HTTP ${response.status}`);
    [message, failed] = [t("fpSaved")[kind], false];
  } catch (error) {
    [message, failed] = [error.message, true];
  }
  // A failure changed nothing: only the message is drawn.
  if (failed) hooks.render(); else hooks.load();
  clearLater();
  return !failed;
}

document.getElementById("followForm").onsubmit = async event => {
  event.preventDefault();
  const input = document.getElementById("followId"), button = document.getElementById("followButton");
  const value = input.value.trim().replace(/^#/, "");
  if (!/^\d{1,9}$/.test(value) || Number(value) < 1) { [message, failed] = [t("followInvalid"), true]; hooks.render(); clearLater(); return; }
  button.disabled = true;
  try { if (await send("follow", Number(value))) input.value = ""; }
  finally { button.disabled = false; }
};

// Clicks on "Follow" (a search result), "Unfollow" (a card, the PBI page); any other click drops a waiting confirmation.
export function followClick(e) {
  const follow = e.target.closest("[data-follow]"), unfollow = e.target.closest("[data-unfollow]");
  if (follow) send("follow", Number(follow.dataset.follow));
  else if (unfollow) {
    const id = Number(unfollow.dataset.unfollow);
    if (unfollow.dataset.note && pending !== id) { pending = id; hooks.render(); }
    else send("unfollow", id);
  } else if (pending !== null) { pending = null; hooks.render(); }
}
