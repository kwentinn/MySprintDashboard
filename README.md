# MySprintDashboard

A local web page that turns Azure DevOps into a to-do list for the day: the pull requests waiting for my review,
and my open PBIs and bugs with their pull requests. Handy for the daily meeting.

The screenshots use fictional data (organization contoso, colleagues Alice, Bob, Carol, Dan and Eve): see Screenshots
to retake them.

![The Today view in cards: what to do now, then one card per pull request to review and per PBI](docs/today.png)

## Files

| File | Role |
| :--- | :--- |
| `dashboard.csproj` | The server, a .NET 10 program (minimal API) that calls the Azure DevOps REST API and serves the page. Its code is the files below. |
| `Program.cs` | The start: settings, the Azure DevOps client, and the routes. |
| `Ado.cs` | Azure DevOps: my PBIs, the pull requests, their threads, votes and CI, the backlog order. |
| `Daily.cs` | What I did on a day, for the daily tab, and its AI summary. |
| `VaultStore.cs` | The vault: reports, PBI working files, and the record of the Claude sessions. |
| `Search.cs` | The search in Azure DevOps and in the vault (see Search). |
| `Live.cs` | The live updates: the reading every five minutes, what changed, the notifications (see Live updates). |
| `FollowedNotes.cs`, `Eml.cs` | What is kept about a followed PBI (context, comments, impact, documents) and the reader of an .eml e-mail (see The page of a followed PBI). |
| `Followed.cs` | The PBIs I follow without being assigned to them: `PBIs/Followed.md`, read and written (see Followed PBIs). |
| `VaultQuestions.cs` | The questions of the vault, read and written (see Questions). |
| `Claude.cs` | The Claude sessions: the terminal tab that runs one and its prompts. |
| `Settings.cs` | Reads `dashboard.settings.json`. |
| `docs/` | The screenshots of this README, and `demo/`: the fictional data and the script that retake them (see Screenshots). |
| `CHANGELOG.md` | What each version holds (see Versions). |
| `tests/` | The tests of the vault's questions, on a temporary folder (see Tests). |
| `wwwroot/` | The page, plain HTML, CSS and JavaScript with no build step: `index.html` (the markup), `css/app.css` (the styles) and `js/` (the script, as modules: see The page's script). The server serves this folder and nothing else; the browser asks for each file again on every load, so you can edit them without restarting the server. |
| `dashboard.settings.json` | The settings of this machine (not committed): copy `dashboard.settings.example.json` and fill it in (below). |
| `<vault>/Reviews/pr-<pr>/review.md` | My review notes, shown on the matching pull request when the file exists. |
| `<vault>/Reviews/pr-<pr>/threads.md` | The analysis of a pull request's unresolved threads, written by an **Analyze with Claude** session. |
| `*.fr.md` next to a report | Its French translation, written when the page is in French (see Languages). |
| `<vault>/PBIs/pbi-<id>/` | The working files of a PBI (`00-status.md` ... `07-pr-description.md`) and `sessions.jsonl`, the Claude sessions the dashboard started for it. |

`<vault>` is a folder (an Obsidian vault in my case) where the PBI working files and the review reports live; the
Claude sessions the dashboard opens get it with `claude --add-dir`, since they run in the workspace (the folder of the
checkouts, the parent of the dashboard folder by default).

## Prerequisites

- The .NET 10 SDK (`dotnet --version` shows 10.x). It runs a lone `.cs` file without a project.
- A personal access token with **Work Items (Read)**, **Code (Read & Write)** (write only to add me as a reviewer) and
  **Build (Read)** in an environment variable (`AZURE_DEVOPS_PAT` unless the settings name another one). The server
  only puts it in the `Authorization` header and never logs it.
- Network access to `dev.azure.com` and to `cdnjs.cloudflare.com` for the markdown libraries.
- For the Claude buttons: Windows Terminal (`wt.exe`), PowerShell 7 (`pwsh`) and Claude Code (`claude`) on the `PATH`.

## Settings

Copy `dashboard.settings.example.json` to `dashboard.settings.json` and fill it in:

| Key | Meaning |
| :-- | :------ |
| `organization` | Azure DevOps organization URL, `https://dev.azure.com/<organization>` |
| `project` | The project of the work items and pull requests |
| `team` | The team whose sprint backlog gives the PBIs' order |
| `vault` | The folder of the PBI working files (`PBIs\`) and the reviews (`Reviews\`) |
| `patVariable` | Optional: the environment variable that holds the PAT (`AZURE_DEVOPS_PAT` by default) |
| `workspace` | Optional: the folder of the checkouts, where the Claude sessions run and git commits are read (the parent folder by default) |

## Run

```powershell
dotnet run
```

Run it in this folder. Then open http://localhost:5099. The first start compiles the program, which takes a few seconds. Stop it with Ctrl+C.

The server reads Azure DevOps again every five minutes while the page is open (see Live updates). Use the refresh button to read at once; `?refresh=<seconds>` sets the
interval the page falls back to when it cannot listen to the server (for example http://localhost:5099/?refresh=120).

### As an executable

To start the dashboard with a double-click, publish it as a single executable (it uses the installed .NET 10
runtime) into the `publish` folder, which git ignores:

```powershell
.\publish.ps1
```

The script stops the dashboard of this repository if it runs (a running executable cannot be replaced), publishes
straight into `publish`, copies the page (`wwwroot`) and `dashboard.settings.json` next to `dashboard.exe`, and starts it
(`-NoStart` leaves it stopped). If the build fails, the executable is unchanged and the dashboard that was stopped
is started again. By hand, it is:

```powershell
dotnet publish dashboard.csproj -o publish -r win-x64 -p:PublishAot=false -p:PublishSingleFile=true --self-contained false
Copy-Item wwwroot, dashboard.settings.json publish -Recurse -Force
```

With the `wwwroot` folder next to it, `dashboard.exe` reads the page and `dashboard.settings.json` from its own folder and
opens the browser when it starts. The `publish` folder is such a copy: publish again after a change of the server's
code, of the page or of the settings. The folder can be copied elsewhere; set `workspace` in its settings then, if
the folder of the checkouts is not the parent of this repository. Without `wwwroot` next to it, the executable
reads both files from this repository, like `dotnet run`, and does not open the browser. The default native (AOT)
publish also works, with the Desktop Development for C++ workload of Visual Studio installed.

## Language

The page is in English or French; pick one with the selector at the top right. The choice is kept in the browser
(`localStorage`), and `?lang=en` or `?lang=fr` forces one. Without either, the page follows the browser's language,
and falls back to English.

All texts sit in the `texts` object of `wwwroot/js/texts.js`, one dictionary per language. To add a
language, copy the `en` dictionary under a new code (`de`, ...), translate it, and add an `<option>` to the
`#lang` selector. Data from Azure DevOps (titles, states, work item types) is shown as it is.

## What the page shows

The browser tab shows a checklist icon; when rows are to do, it gets an orange badge with their number and the tab
title starts with it ("(3) Today"), so the tab tells whether something waits without opening it.

The date is in the header. The Today tab counts how many rows are **to do** (orange), **in progress** (grey),
**waiting** (blue) and **done** (green) in its "To do now" strip; hovering a counter explains its status. Everywhere an age shows ("2 minutes ago", "5 h ago",
"3 d ago": minutes under an hour, hours under two days, then days), hovering it gives the date and time. The page has six views (and a notifications panel, see Live updates), kept in the address so that a
reload and the browser's back button work:

| View | Address | Content |
| :--- | :------ | :------ |
| Today | `/` | the pull requests waiting for my review, then my PBIs, one row each |
| Daily | `#daily` | what I did on the previous working day |
| Search | `#search/<words>` | what the words typed in the header find in Azure DevOps and in the vault |
| Questions | `#questions` | every question asked to the PO or the team, the ones waiting for an answer first |
| Pull request | `#pr/<id>/<tab>` | one pull request: its threads, my review, the analysis of its threads |
| PBI | `#pbi/<id>/<tab>` | one PBI: its working files, its pull requests, its history |

### Today tab

The tab opens on the **To do now** strip, then two sections, one item per pull request to review (**Code reviews**)
and per PBI (**My PBIs**). Three controls help to find where things stand:

- the **strip** counts what asks something of me (pull requests to review, PBIs to do, PBIs blocked, unread updates,
  items waiting for others, each one disabled at zero) next to the four status counters; a click on a count shows only
  those items (**Show everything** or a second click brings the rest back);
- the **List | Cards** switch in the header: cards put three or so on a line, with a dot instead of the "Updated" line
  (hover it to read what changed); the list is one row per item. The choice is kept in the browser;
- the **chevron** before a section title folds it, to look at the other one; a folded section keeps its count and
  says how many of its items were updated. Kept in the browser too.

An item that waits for someone says for whom ("Waiting for Carol": the author of a pull request I review, the
reviewers who did not vote on mine). A row shows, and nothing more:

- a pill with what it asks of me ("To review", "To do", "Waiting"...), in the color of its status;
- what it is: `PR 4220 · repository · author · age`, or `#1201 · state · why` for a PBI ("PR 4215: 1 open thread"),
  with its sprint when the filter shows several;
- its title;
- one sentence: for a pull request, its conflicts, draft state, comment threads ("2 open threads out of 5") and CI;
  for a PBI, what blocks it (`blockedBy` of its status file, in red), else its next action (`next`), else its last
  activity;
- one main button, filled when the row is to do: **Review with Claude** for a pull request (**Read my review** once
  I approved and a review exists), **Resume session** for a PBI (**Start with Claude** when it has no session yet);
- **Details**, which opens the page of the pull request or of the PBI, like the title does.

Rows go by status (to do, in progress, waiting, done), then by last activity, most recent first:

- a pull request: its creation, its closing, or the last change of any of its threads (comments, votes, pushes and
  policy updates all leave a system thread), and my review file;
- a PBI: its last change in Azure DevOps, the last activity of its pull requests, its working files and its last
  Claude session.

A PBI row starts with its **backlog order** in a blue pill, before the status: its position in the team's sprint
backlog in Azure DevOps (the **Order** column). The server rebuilds that column the way the backlog does: the
sprint's PBIs and bugs of the team's area paths (the `team` of the settings, from its team field values), all states
but Removed (Done included), sorted by Backlog Priority with the unprioritized ones last; an item's order is its
position in that list. A PBI outside the team's areas has no order. The same pill shows before the work items of a
pull request on its page, and in the daily.

#### Sprint filter

Chips next to the "My PBIs" title, one per sprint of my PBIs, then **All**. Several sprints can be on at once;
**All** clears the selection. The current sprint of the project's default team
(`_apis/work/teamsettings/iterations?$timeframe=current`) is marked "current" and is the selection on first load.
The choice is kept in the browser (`localStorage`); a sprint that no longer has PBIs drops out of it. PBIs without a
sprint get a **No sprint** chip. The filter only applies to my PBIs: the code reviews stay visible whatever their
sprint, and the counters in the header follow what is shown.

### Followed PBIs

A section under My PBIs for PBIs that are not assigned to me but that I want to keep an eye on (another team's PBI
that mine depends on, for instance). They are not in what is to do: no status, no action button, not in the counts
of the "To do now" strip (which hide the section when it filters).

![The followed PBIs, under My PBIs](docs/today.png)

The list is the vault file `PBIs/Followed.md`, one line per PBI: the link to its folder, then my note after a dash.

```markdown
- [[PBIs/pbi-244441/pbi-244441|#244441]] - Needed before #1187 can ship the export. Ask Marc when the API is ready.
```

- **Follow**: the box in the section header (a PBI number), or **Follow** on a search result that is a PBI or a bug not
  mine. The server checks the PBI exists in Azure DevOps, adds its line to `Followed.md` (the file is created when
  missing), creates its folder `PBIs/pbi-<id>/` with a hub note when there is none, and adds a line under `## Followed`
  of `PBIs/PBIs.md` when that file exists. Existing folders and hub notes are left as they are.
- **My note**: written in Obsidian, after the link. The page reads the file at each reading (every five minutes, or
  the refresh button) and shows the note on the card and on the PBI's page.
- **Unfollow**: removes only the PBI's line, with its note, and leaves the folder in the vault. A PBI with a note asks
  for a second click first. A line can also be deleted by hand.
- A card shows the PBI's state in Azure DevOps, the impact for our team (a pill: none, to watch, to adapt, or not set),
  who it is assigned to, the last activity and the note. Its title and **Details** open its own page (below).
- **Notifications**: a followed PBI tells in the bell when its state, its assignee or its sprint changes, or when
  Azure DevOps says it changed (a comment, the description, a link). The first reading after following says nothing. A
  followed PBI that gets assigned to me moves to My PBIs.
- A line may also be written by hand as `- #244441 - note` or `- 244441`: it is read the same.

#### The page of a followed PBI

A followed PBI is not worked like mine, and no process is fixed for it, so its page is the files of its folder in the
vault, one tab each. Every tab says which file it writes; the same files can be edited by hand in Obsidian.

![The page of a followed PBI: its documents](docs/followed.png)

| Tab | File | What it holds |
| :-- | :--- | :------------ |
| Summary | `01-summary.md` | what the PBI asks, as for my PBIs (with **Run Claude on this step**), under the description from Azure DevOps |
| Context | `context.md` | why it exists, what it touches, who decides; **Edit** opens a form |
| Documents | `documents/<date>-<title>/` | e-mails, Teams conversations, minutes, files (below) |
| Comments | `comments.md` | my notes on it, newest first, one dated entry each |
| Impact for us | `impact.md` | what it means for our team: the level (`level: none`, `watch` or `adapt` in its frontmatter, shown as a pill on the card), what changes and where, and the numbers of our PBIs for it (`ours: [1187]`) |
| Linked PBIs | none | read from the links of the work item in Azure DevOps (related, parent, child, predecessor, successor), with a mark when one is mine or followed |
| Questions | `questions/` | the same questions and forms as on my PBIs |
| History | none | what Azure DevOps says happened to it |

A tab with nothing yet is in italics. **Documents**: **Add a document** takes a file (an .eml, a PDF, anything) and/or
a title, a source (e-mail, Teams, meeting, file, other), a date, an author, a link and a text. It writes a folder
`documents/<date>-<title>/` holding a note `<folder>.md` (frontmatter `title`, `source`, `date`, `from`, `link`,
`summary`, then the text), the original file and, for an e-mail, the attachments:

- An **.eml** is read by the server (no library): subject, sender, recipients, date, the text (the plain part, else the
  HTML turned into text) go in the note, and each attachment is saved next to it. A logo in a signature is not an
  attachment. A file that runs when opened (`.exe`, `.bat`, `.ps1`, `.js`, `.lnk`...) is not saved and the note says
  so; an attachment over 25 MB is not saved either; names are made safe (no folder, no odd character).
- An attachment that is text (`.txt`, `.csv`, `.json`, `.yaml`, `.xml`, `.sql`, `.log`...) also gets a Markdown copy
  (`name.csv.md`), so that the search of the vault finds its content. Other attachments (PDF, Word, Excel) are stored
  as they are: their content is not searched; Claude can read one when asked.
- A **PDF**, an **.msg** or any other file is stored as it is, with a note made from the form (title, text).
- The note opens in the reader of the page; the files open from the card (`GET /api/documents/<pbi>/<folder>/<name>`:
  a PDF or an image shows, any other type is downloaded, never run by the browser).

Comments, context and impact are written by `POST /api/followed/{comment|context|impact|document}`, only for a PBI
that is followed. A search in the page finds the documents and notes, since they are Markdown files of the vault.

### Daily tab

![The daily view with its AI summary](docs/daily.png)

The **Yesterday · daily** tab (named after the day on a Monday: "Friday · daily") lists what I did on the previous
working day, to prepare the daily meeting. The arrows move one working day; the day is loaded when the tab opens and
the refresh button reloads it (`GET /api/daily?day=yyyy-MM-dd`).

On top, **To say at the daily**: **Write the summary** asks Claude for a short summary of the shown day, a few
bullets, one per task, each starting with its backlog order and id ("5 #251726 ..."), a PR folded into its work item,
a colleague's PR named after them, in the page language. The server (`POST /api/daily-summary`) gives the day's
activity to `claude -p` (print mode, model `sonnet`, no tool, no MCP server, no saved session) through stdin; it takes
about 20 seconds and uses the Claude Code account of the machine. A summary is kept per day and language until the
page reloads.

Below, one card per work item or pull request, newest activity first, each with the day's events in time order. A
work item card shows its backlog order and its sprint; a pull request of mine goes into the card of its work item
when that item has one that day ("with my PR 4215"), so a task reads in one place; another pull request shows whose
it is ("Alice's PR") and its linked work items with their order.

| Source | Events |
| :----- | :----- |
| Work items (`EVER [System.ChangedBy] = @Me` since that day, then their revisions and comments) | my state, sprint and assignment changes, fields I edited, my comments ("Mentioned in !PR" notes that ADO writes are left out) |
| Pull requests I review or wrote, active or closed since that day | PR created or completed by me, my new threads and replies, my votes |
| `git log --all` in the workspace repositories (not the worktrees, which share them), author = the repository's `user.email` | my commits whose message names a PBI (`#251726 ...`) |
| The vault | PBI working files and review reports by their frontmatter `updated` (not the file date, which link passes also change), and the dashboard's Claude sessions |

### Pull request page

![A pull request page: its open threads](docs/pr.png)

Opened from a code review row, or from the pull requests of a PBI. It works for the active pull requests where I am
a reviewer and not the author, and for the pull requests linked to my open PBIs.

The header shows what the pull request asks of me, its repository and target branch, its author and age, its title,
the same sentence as its row (threads, CI), the reviewers with their votes (mine in bold), and its work items with
their backlog order and state (one of my PBIs opens its page). The description of the pull request follows, folded
to four lines. Then the buttons that start or resume a Claude session on it, and four tabs:

| Tab | Content |
| :-- | :------ |
| In plain words | `Reviews/pr-<pr>/explainer.md`, read before reviewing: what the PR must do, then how it does it, its dependencies on other teams and systems, and where it stands, as cards (one per `##`) with the Mermaid diagram drawn. The tab opens first when the note exists and there is no review and no open thread. Without a note, **Explain with Claude**. |
| Comment threads | every open conversation in full: the file and line it is on (or "General PR comment"), all its comments rendered as markdown, and a link to the thread in Azure DevOps. The resolved threads are only counted. |
| My review | `Reviews/pr-<pr>/review.md`, with the same bar as a PBI working file (below). Without a review, what Claude would write and **Review with Claude**. |
| Threads analysis | `Reviews/pr-<pr>/threads.md`, the same way; without one, **Analyze the threads with Claude** when threads are open. |

### PBI page

![A PBI page: the next action, then its overview: steps, pull request, key points, what is left](docs/pbi.png)

Opened from a PBI row. It works for my open Product Backlog Items and Bugs in the project (state not Done, Removed
or Closed).

The header shows the backlog order, the status, the id, type, sprint, state, tags and last activity, then the title. The
description written in Azure DevOps follows, with the acceptance criteria, folded to four lines; **Show the whole
description** unfolds it. Then the **next action**: the `next` of `00-status.md` (or the first line of its text),
what blocks it or "Nothing blocks", **Read the status** for the whole file, and **Resume session**.

The tabs are **Overview**, then the steps of the work, one per working file of the vault (Summary, Analysis, Job
done, AI review, Tests, Questions, PR description), then **Pull request** when the PBI has some and **History**. A
step without a file is in grey italics. The page opens on the overview.

- **Overview** is the PBI at a glance:
  - the seven steps, each done (its file exists), current (the `step` of the status), waiting (questions waiting
    for an answer, with their number) or not started; each opens its tab;
  - its active pull requests, each with what it asks. A pull request opened on top of another one (its target
    branch is the source branch of another active pull request of the repository) shows as a **stack**: the
    branch, the pull request it waits for with its author and open threads, then mine, and a line saying it can only
    be merged after the other one;
  - the **key points** (cards of a title and a text) and what is **left to do**, the two lists `highlights` and
    `left` that Claude writes in the frontmatter of `00-status.md` at the end of each step;
  - **Rewrite with Claude**: a session that brings the status up to date, these two lists included.

- **A step with a file** shows it, under a bar with its name, its last change, how many sessions wrote it, and:
  - **FR / EN**, when the file has its French copy (`<step>.fr.md`): switches the language shown, for every tab,
    until the page language changes;
  - **Create the French copy**, when it has none: opens a Claude session that writes `<step>.fr.md`;
  - **Run Claude on this step again**: opens a Claude session on this step (see Claude sessions).
- **A step without a file** says what Claude would write there, with **Run Claude on this step**.
- **Questions** is not a file: it lists the questions of the PBI (see Questions below) and carries how many wait for
  an answer.
- **Pull request** lists the PBI's pull requests, each with what it asks, its sentence and votes, then its open
  conversations in full; the resolved threads are only counted. Merged and abandoned pull requests are dimmed. The
  tab shows as soon as a pull request exists, whatever the state of the PBI, and carries the number of open threads.
- **History** is the timeline of the PBI, newest first:

| Event | Source |
| :---- | :----- |
| creation, state change (in bold) | work item revisions (`_apis/wit/workitems/<id>/updates`) |
| sprint change, assignment | work item revisions |
| pull request created, merged, abandoned | the PBI's pull requests |
| Claude session started from the dashboard | `PBIs/pbi-<id>/sessions.jsonl` |

Revisions that change none of these (description, links, comments) are left out. If the revisions of a PBI cannot be
read, its history is empty and the rest of the page still loads (the error goes to the server console).

### Questions

![The questions waiting for an answer](docs/questions.png)

A question to the PO or the team is one file of the vault, so that it can be followed whatever the channel it
travels on (Azure DevOps, Teams, e-mail): `PBIs/pbi-<id>/questions/q<NN>-<slug>.md` for a PBI,
`Questions/q-<date>-<slug>.md` for a question tied to no PBI. Its frontmatter holds its state, who it was asked to,
on which channel, when, and the link of the message; its body the question, then its answers, each with its date,
author, source and link. A question can follow another one (`follows`).

| State | Meaning |
| :---- | :------ |
| Draft | written, not asked yet |
| Waiting | asked, no answer that settles it (orange, with how long it has waited; "to chase" after a week) |
| Resolved | settled by an answer, or by my own decision |
| Dropped | no longer needs an answer |

The **Questions** tab of the header carries the number of waiting questions. Its view lists every question of the
vault under three filters (Waiting, the oldest first; Drafts; Resolved and dropped), each with its PBI. The Questions
tab of a PBI page lists the questions of that PBI, and **Have Claude write them** opens a session that drafts them.
A card shows the state, who the question was asked to, where and when, **Open the message**, the questions it
follows or led to, and its answers. The forms write the files of the vault themselves, with no Claude session:

| Button | What it writes |
| :----- | :------------- |
| **New question** | a new file, numbered after the last one of its PBI, as a draft or already asked, and its line in the index (`06-open-questions.md` and its French copy, or `Questions/Questions.md`) |
| **I asked it** (draft) | who it was asked to, the channel, the date and the link of the message; the question becomes waiting |
| **Record an answer** (waiting) | an answer with its source, author, date, link and text; the question becomes resolved, or stays waiting when the answer does not settle it |
| **Settle it myself** (waiting) | the same, with the source "my decision" |
| **Ask a follow-up question** | a new question that follows this one |
| **Drop**, **Reopen** | the state only |
| **Copy the text** (draft) | nothing: the text of the question goes to the clipboard, to paste it where it is asked |

The link of a message is pasted by hand (in Teams: the "..." menu of the message, then "Copy link"); only an
`http(s)` address is accepted. The server reads the files with `GET /api/questions` (no Azure DevOps call, so the
view shows at once) and writes them with `POST /api/questions/<create|ask|answer|state>`, under the same guard as the
Claude sessions (`Origin` and `X-Dashboard: 1`). It only writes question files and their index, at a path it builds
or checks itself. A file written by the dashboard names `dashboard` as its session. A first question on a PBI that
has no folder in the vault also gives it its hub note (`pbi-<id>.md`) and its line in `PBIs/PBIs.md`. An open form
keeps what is typed in it, its focus and its cursor when the page refreshes. A question file that cannot be read is
left out of the list, with the reason on the server console.

### Live updates

![The notifications panel](docs/notifications.png)

The page no longer asks for its data every ten minutes: the server reads Azure DevOps and the vault again **every
five minutes** while a page is open, and pushes the result. The header says so: **Live · ADO checked 2 min ago**, or in
red that the connection to the server is lost (the browser then reconnects on its own, and the page asks on its
own meanwhile, every ten minutes or `?refresh=<seconds>`). The refresh button still forces a reading at once.

Each reading is compared with the one before, and what differs becomes a **notification**:

| About | Notification |
| :---- | :----------- |
| One of my PBIs | a new one, one that left my open ones, a change of state or of sprint, or "changed in Azure DevOps" when only its change date moved (a comment, the description, a link) |
| A pull request of mine | a vote of a reviewer, threads opened or resolved, the CI succeeding, failing or expiring, merged or abandoned |
| A pull request I review | a new one, new commits or an answer of its author, the same votes, threads and CI, and its closing |
| The vault | a working file or a report written (by the `updated` of its frontmatter), a question created, answered, or changing state |

My own votes and my own pushes are not notified. The bell of the header carries the number of unread ones and opens
a panel: the notifications of the last seven days, the newest first, by day, with a filter by source (Azure DevOps,
Vault) and **Mark all as read**. One that leads somewhere opens the page of its PBI or pull request. A banner under
the header announces the ones that just arrived, and in the Today view a row whose PBI or pull request has an
unread notification gets an accent edge and a line, **Updated 10:42** with what changed.

A PBI row also says **Vault is late** when the PBI changed state in Azure DevOps after its `00-status.md` was
written; its main button becomes **Update the status**, which opens a Claude session that rewrites the status from
what Azure DevOps and the working files say.

Notifications are not in the vault, since they only serve this page: they are in a `notifications` folder next to
the application (next to the executable for a published one, in this repository otherwise, ignored by git).

| File | Content |
| :--- | :------ |
| `<yyyy-mm-dd>.jsonl` | the notifications of a day, one JSON object per line, appended as they come; removed after seven days |
| `read.json` | the time up to which the notifications were read |
| `snapshot.json` | what the last reading saw, so that what changed while the application was stopped is notified at the next start |

The server sends its messages as server-sent events (`GET /api/events`): no library on either side, and the
browser reconnects by itself. `GET /api/today` answers the last reading when it is under five minutes old, a new one
otherwise or with `?refresh=1`; `GET /api/notifications` gives the seven days and `POST /api/notifications/read`
marks them read. Nothing is read from Azure DevOps while no page listens, and a hidden tab stops listening until it shows again: the server rests when nobody looks, and many tabs do not each hold a connection.

### Search

![A search in Azure DevOps and the vault](docs/search.png)

The box of the header (the `/` key goes to it) looks for the words typed in Azure DevOps and in the vault. Every
word must be found, whatever its case. A number alone opens what it names when it is mine: `#1201` the page of that
PBI, `!4215` or `PR 4215` the page of that pull request; otherwise it is searched like any word.

| Where | What is searched | A result shows |
| :---- | :--------------- | :------------- |
| Work items of the project | title, description, acceptance criteria and comments, as words that start with the ones typed ("allergen" finds "allergens"); the id | type, id, sprint, state, who it is assigned to, and where the words are (title, description with its passage, or comments) |
| Pull requests of the project | title and the first 400 characters of the description of the 200 last active ones; the id | id, repository and target branch, author, and where the words are |
| Markdown files of the vault | the text (not the frontmatter) and the path of every `.md` file, any part of a word | its folder or PBI, its path, its last change, how many lines hold a word and the first three, the state of a question |

The 30 first work items and pull requests are shown: the item whose id was typed, then the ones whose title holds
the words, each last changed first. **Closed ones too** adds the work items that are Done, Removed or Closed and
the 500 last pull requests whatever their status. The 40 first files of the vault are shown: those whose title or
path holds the words, then those with the most passages, then the last changed; French copies (`.fr.md`) and
hidden folders are left out. Chips filter by source and by folder of the vault.

One of my open PBIs, or a pull request the dashboard already shows, opens its page. Another PBI or bug gets
**Review with Claude** and a link to Azure DevOps (a Feature or a Test Suite only the link); another active pull
request too, and that review adds me to its reviewers. A file of the vault opens in the reader. The refresh button
of the header runs the search shown again.

The server answers `GET /api/search?q=<words>&closed=1`. Work items go through a WIQL query on the full-text index
(`CONTAINS WORDS`): a part of a word in the title (`CONTAINS`) scans the whole project and times out. A word is cut
at its punctuation ("rows[0]" is "rows" and "0"); a piece of one character is left out and one of two is looked for
whole, since a wildcard on so little times out too. A work item whose id is typed is found whatever its state.
Azure DevOps has no text search on pull requests, so they are listed and filtered by the server: the list cuts a
description at 400 characters, and comment threads are not searched. If Azure DevOps fails, the results of the vault still show, with the error above them; work items and pull
requests fail separately, so one still shows when the other does not.

### Reader of the vault's files

A link from one markdown file of the vault to another opens in the page, in a reader, instead of leading nowhere:
in a working file, a report, a question, its answers and notes, and in the reader itself.

| Link | Opens |
| :--- | :---- |
| relative, `[job done](../03-job-done.md)` | the file, from the folder of the file the link is in |
| Obsidian, `[[PBIs/pbi-1201/00-status\|Status]]` or `[[Note#Section]]` | the note, from the root of the vault; a note named without its folder is looked for in the whole vault |
| to another kind of file (a PDF, an image) | nothing: the reader says it only shows markdown, and where the file is |
| to a site | the site, in a new tab, as before |

The reader shows the path of the file, its last change and the sessions that wrote it, then its text; **Back**
returns to the file the last link was followed from. The server gives a file with `GET /api/vault?path=<path>`,
only a `.md` file inside the vault folder.

### Status of a row

| Status | Pull request I review | My own pull request |
| :----- | :-------------------- | :------------------ |
| To do | "To review": I have neither commented nor voted. "To review again": the author pushed commits or answered after my last comment or vote | conflicts, draft, CI failed or expired, open threads, a reviewer waiting for me, or approved and ready to merge |
| Waiting | "Reviewed, waiting for the author": I commented (or voted "waiting for author") and nothing came after | waiting for the reviewers, or approved while the CI still runs |
| Done | I approved | merged or abandoned |

For a pull request I review, the server reads who acted last from its threads: my last comment or vote, against the
last push (the `RefUpdate` system threads) and the author's last comment. A pull request I reviewed therefore leaves
the "to do" counter by itself, and comes back when there is something new to look at. A push counts whoever made it,
and a vote that a push reset to "no vote" leaves the pull request "to review again".

A PBI takes the most urgent status of its active pull requests. Without an active pull request it is
**in progress**, or **waiting** when it is On Hold or already in Code review or Testing.

### Comment threads and CI

A thread counts once, whatever its number of replies, and system threads (votes, pushes, policy updates) are left
out. A thread is open when Active or Pending, resolved when Fixed, Closed, By design or Won't fix. The server sends
the open threads with the rest; it reads them anyway to count them, so this costs no extra Azure DevOps call.

The CI is the state of the **Build** branch policies of the pull request; with several, the worst one wins: succeeded,
running (queued or running), failed, or expired (the build has to be queued again). The text links to the build.
Code coverage statuses are not shown: they are not blocking policies.

### Claude sessions

A button opens an interactive Claude Code session in a new Windows Terminal tab, in the workspace, with a fixed
prompt:

| Button | Prompt |
| :----- | :----- |
| **Explain with Claude** (pull request page, "In plain words" tab) | write `Reviews/pr-<pr>/explainer.md` for a reader who does not code: what the PR must do, how it does it, its dependencies, in the format named by the Reviews row of the workspace `CLAUDE.md`, without posting a comment or voting |
| **Review with Claude** (code review row, pull request page) | review the pull request and write `Reviews/pr-<pr>/review.md` in the format of the existing reports, without posting a comment or voting |
| **Analyze the threads with Claude** (pull request page, pull request of a PBI with unresolved threads) | for each open thread, sum up the request, check it against the code and propose a reply or a fix, in `Reviews/pr-<pr>/threads.md`, without posting, resolving or changing code |
| **Review**, box next to the "Code reviews" title, **PBI** selected (`#249499` forces it) | read any PBI, its acceptance criteria and comments, find its pull requests and review them against what it asks, in `PBIs/pbi-<id>/04-ai-review.md`, without commenting, voting or changing the PBI |
| same box, **PR** selected (`!55769` or `PR 55769` force it) | the same review as the button of a code review row, for any pull request, in `Reviews/pr-<pr>/review.md`. First, the server adds me to the PR's reviewers as **optional** (unless I am one already, which would reset my vote), so the PR then shows in my code reviews; the box says "added", "already a reviewer" or "could not add" (hover for the error). Adding a reviewer needs the PAT's **Code (Read & Write)** scope; the review starts either way. |
| **Start with Claude** (PBI row without a session, PBI page) | read the PBI, its acceptance criteria and comments, sum up what is asked, list the open questions and propose a plan, with no code before the plan is approved |
| **Run Claude on this step** (a step tab of the PBI page) | read the PBI and its working files, then do that one step and write its file: sum up, analyze and plan, carry out the plan (after my approval), review, write the test instructions, list the questions, or write the PR description |
| **Create the French copy** (a file that only exists in English) | write `<name>.fr.md` next to the file, same structure, without changing anything else |

#### Languages

The prompts are always in English. The language picked in the page decides the language Claude answers in, and
whether a French copy of the report is written next to the English one, which always exists:

| Page language | Claude answers in | Report files |
| :------------ | :---------------- | :----------- |
| English | English | `<name>.md` |
| French | French | `<name>.md` (English) and `<name>.fr.md` (French, same structure) |

The page shows a file in its own language when that copy exists, the English one otherwise (and a report that only
exists as `<name>.fr.md`, like the older French ones, as it is). The FR / EN switch of a file overrides this until the
page language changes. A resumed session keeps the language it was started with.

#### Review sessions

**Review with Claude** and **Analyze the threads with Claude** pick the session id themselves
(`claude --session-id <uuid>`) and append one line to `Reviews/sessions.jsonl`:

```json
{"pr":56330,"kind":"review","sessionId":"c557080d-...","startedAt":"2026-11-02T10:01:03Z"}
```

The prompt asks the report to start with the session frontmatter (`updated`, `session`, `sessions`). Once a pull
request has a recorded session, **Resume the review** (or **Resume the analysis**) reopens the last one with
`claude --resume <id>`, on the pull request page. A record may carry a `cwd` (relative to the workspace): the session
is then resumed from that folder, since `claude --resume` only finds a session from the folder it ran in. The reviews
written before this were matched to their sessions from the Claude Code transcripts and recorded with
`"backfilled":true`. A French copy asked from the page is recorded with the kind `review-translate` or
`threads-translate`, which **Resume** ignores.

#### PBI sessions and working files

**Start with Claude**, the PBI review, **Run Claude on this step** and **Create the French copy** pick the session id
themselves (`claude --session-id <uuid>`) and append one line to `PBIs/pbi-<id>/sessions.jsonl` (created on first
use), with the kind `work`, `review`, `step` or `translate`:

```json
{"pbi":249499,"kind":"work","sessionId":"3f2c...","startedAt":"2026-10-22T11:30:00+02:00"}
```

A session on a PBI keeps its files in `PBIs/pbi-<id>/`, following the rule "PBI working files" of the workspace
`CLAUDE.md` (so sessions started outside the dashboard do it too):

| File | Content |
| :--- | :------ |
| `00-status.md` | where the PBI stands, created first and kept tiny: frontmatter `step`, `next`, `blockedBy`, the lists `highlights` (`title`, `text`) and `left`, plus one to three lines |
| `01-summary.md` | what the PBI asks |
| `02-analysis.md` | what has to change and how, with the plan |
| `03-job-done.md` | the work done |
| `04-ai-review.md` | the AI code review (also where the PBI review writes) |
| `05-test-instructions.md` | endpoints, payloads, account (S2S token or user), expected results |
| `06-open-questions.md` | the index of the questions for the PO or the team, one file each in `questions/` (see Questions) |
| `07-pr-description.md` | a PR description ready to paste |
| `08-explainer.md` | the PBI in plain words, shown as cards in the "In plain words" tab (sections `##`, Mermaid diagram drawn by the page) |

Each file starts with a YAML frontmatter naming the sessions that wrote it (`updated`, `session`, `sessions`). French
copies (`<step>.fr.md`) are written when the page is in French. `00-status.md` feeds the sentence of the PBI's row
and the next action of its page; the other files are the step tabs of the page. Claude follows the rule as an
instruction, nothing enforces it: in a long session, remind it to update the status.

Once a PBI has a recorded session, **Resume session** reopens the last one (`claude --resume <id>`) in a new tab,
whatever its kind except `translate`: a session that only wrote a French copy is not one to resume. **Start with Claude** stays on the PBI page, next to it, until the PBI is Implemented. Sessions
started outside the dashboard are not recorded.

The prompts are `ReviewPrompt`, `ThreadsPrompt`, `PbiReviewPrompt`, `PbiPrompt`, `StepPrompt` (with what each step
takes in `StepTasks`) and `TranslatePrompt` in `Claude.cs`, in English; keep `;` out of them, Windows Terminal
reads it as a command separator. The session runs `claude` (npm install) through `pwsh`, so both must be on the
`PATH` along with `wt.exe`. It is a normal session: permissions are asked as usual. Once a session has written its
file, the next refresh shows it.

The page calls `POST /api/sessions/<kind>/<id>`, with `?step=<file name>` for a step or its French copy. Only the
numeric id and a step name checked against the known ones reach the prompt, never a title read from Azure DevOps. The
server refuses the call (403) unless the `Origin` is the dashboard itself and the `X-Dashboard: 1` header is present,
so another site open in the browser cannot start a session.

## The page's script

`wwwroot/js` holds native JavaScript modules, loaded by the browser as they are (`<script type="module">`, no build
step). A module imports only from the ones above it in this table, so nothing goes in circles, and exports only what
another module uses:

| Module | Content |
| :----- | :------ |
| `texts.js` | the texts in French and English, the language, `t()` |
| `state.js` | what the modules share: `shared` (the last data, the view and page of the address, the folded description, the language of the files shown) and `hooks` (see below) |
| `util.js` | escaping, dates, pills, Markdown and its frontmatter |
| `status.js` | what a pull request or a PBI asks of me (`prAction`, `itemAction`) and the sentence of a pull request |
| `claude.js` | the buttons that open a Claude session, and the call that opens it |
| `reader.js` | the dialog that reads a file of the vault, and the links that open it |
| `views/parts.js` | pieces the PBI and pull request pages share: the panel of a file, a comment thread, the way back |
| `views/notifications.js` | the live updates: the connection to the server, the bell and its panel, the banner |
| `views/today.js`, `daily.js`, `questions.js`, `search.js`, `pr.js` | one view each: what it draws and what its own controls do |
| `views/pbi.js` | the page of a PBI, whose Questions tab comes from `questions.js` |
| `main.js` | the start: loading and refreshing the data, the address (`route`), the order in which the views are drawn, the clicks |

A view never imports `main.js`. When it needs the page to do something (load the data again, draw everything, draw
the PBI page), it calls `hooks.load()`, `hooks.render()` or `hooks.renderPbi()`, which `main.js` fills in when it
starts. A variable several modules set is a field of `shared`; one a single module sets is exported by that module
and read by the others.

## Versions

The version is `<Version>` in `dashboard.csproj`, the only place it is written. The page shows it at its foot
(`MySprintDashboard v1.0.0`), the server prints it at start and `GET /api/version` returns it. It is 1.0.0 since
2026-12-01. `CHANGELOG.md` says what each version holds.

A change that reaches `main` and that someone using the dashboard can see or must act on bumps the version, in the
same commit as the change:

| Bump | When | Example |
| :--- | :--- | :------ |
| patch (1.0.1) | a fix, no new behavior | the notification dot that did not show |
| minor (1.1.0) | a new feature, nothing to change on the user's side | the Cards view |
| major (2.0.0) | something the user must change: the settings file, the vault's file formats, a removed feature | a new required setting |

Documentation, tests and screenshots alone do not bump. To release: change `<Version>`, move the `[Unreleased]` notes
of `CHANGELOG.md` under the new version with its date, commit, merge to `main`, then tag the merge `v1.1.0` and push
the tag. Run `publish.ps1` to get the version in the executable.

## Tests

```powershell
dotnet test tests
```

The tests cover `VaultQuestions.cs`, the only code that changes files of the vault, and the file the reader may
open (`VaultFile`, nothing outside the vault), and `Search.cs` for the vault part of the search (files found, order,
passages): what is read from a question
file (frontmatter, sections, answers), which files count as questions, and what the forms write (a new question
with its number and its lines in the indexes, a change of state, an answer placed before the notes), plus the
paths and texts it refuses. Each test works in an empty vault under the temporary folder, never in the real one.
`Live.cs` is tested for what it notifies between two readings and for the notifications it keeps and removes. The
rest of the server (Azure DevOps, the daily, the sessions) has no test.

```powershell
node --test tests/js/
```

The page's script has tests for the functions that hold rules and need no page: what a pull request and a PBI ask
of me (`prAction`, `itemAction`) and the reading of a file's frontmatter. They run with Node alone, no dependency;
`package.json` is only there so that Node reads `wwwroot/js` as modules. The views themselves have no test.

## Screenshots

The images of `docs\` are taken from fictional data, never from a real project:

```powershell
.\docs\demo\make-screenshots.ps1                 # all of them
.\docs\demo\make-screenshots.ps1 -Only today,pbi # some
```

The script copies `wwwroot` to a temporary folder, puts `docs\demo\demo-data.js` before the page's own script (it
answers the page's `fetch` calls and its `EventSource` with made-up JSON, with times relative to now), serves the
copy on localhost with `docs\demo\serve.mjs` and takes each view with Chrome headless, in English and with the
light theme (the dark rules are removed from the copy). It needs Chrome and Node. A change of what a screen shows
may need a change of the fictional data: it follows the shapes described in "How it works".

## How it works

`GET /api/today` builds one JSON document on each refresh:

1. `_apis/connectionData` gives my user id (cached for the server's lifetime).
2. A WIQL query lists my open PBIs and bugs; `_apis/wit/workitems?$expand=relations` reads them, and the
   `vstfs:///Git/PullRequestId/...` links give their pull requests.
3. `_apis/git/pullrequests?searchCriteria.reviewerId=<me>&searchCriteria.status=active` lists the pull requests to
   review, and `.../pullRequests/<id>/workitems` their work items.
4. For each pull request: its details, its comment threads (system threads are skipped), its policy evaluations
   (`_apis/policy/evaluations`) for the CI, and the review file from `<vault>/Reviews`.

The page renders the cards. Review notes go through [marked](https://marked.js.org/) and
[DOMPurify](https://github.com/cure53/DOMPurify); without the CDN they are shown as plain text.

## Troubleshooting

| Symptom | Cause |
| :------ | :---- |
| `AZURE_DEVOPS_PAT is not set.` (or the variable of the settings) at start | The variable is missing in this shell. Open a new terminal after setting it. |
| Red banner `(HTML page: PAT rejected or expired?)` | Azure DevOps answered with its sign-in page: the token expired or lacks a scope. |
| Red banner with `400` and `-preview` | An endpoint needs a preview `api-version`; pass it in the path, `WithVersion` keeps it. |
| Port 5099 already in use | Another instance is running. Stop it, or run a second one on another port (below). |
| Build error `MSB3027` (file locked by `dashboard`) | A running instance locks the build output. Stop it first, or build elsewhere (below). |

To try a change while the usual instance keeps running, give the second one its own port and build folder:

```powershell
dotnet run --artifacts-path $env:TEMP\dashboard-test -- --port 5100
```
