# Changelog

Versions follow [Semantic Versioning](https://semver.org); how to bump one is in "Versions" of the README. Newest first.

## [Unreleased]

## [2.1.0] - 2026-12-03

- A pull request has an **In plain words** tab (`Reviews/pr-<pr>/explainer.md`, with its French copy), first of its
  tabs: what the PR must do, how it does it, its dependencies on other teams and systems and where it stands, as
  cards with the Mermaid diagram drawn. **Explain with Claude** writes it, with resume and French-copy buttons like
  the review. The page opens on it when it exists and the PR has no review and no open thread.

## [2.0.0] - 2026-12-03

- **The vault's `Reviews` folder changes format** (major, as the rules of "Versions" say for a vault file format): one
  folder per pull request, `Reviews/pr-<pr>/`, with a hub note `pr-<pr>.md` and the files `review.md`, `threads.md`,
  `threads-<name>.md` and, new, `explainer.md` (each with its `.fr.md`), instead of the flat `<pr>-review.md` and
  `<pr>-threads.md`. The page, the daily tab, the translate buttons and the prompts of the Claude sessions use the
  new paths; the old ones are no longer read. The 38 pull requests of the vault were moved and their links rewritten
  (backup of the vault before the move in `C:\dev\TraceOne\_backups`). `Reviews/sessions.jsonl` stays where it is.

## [1.4.0] - 2026-12-03

- A PBI has an **In plain words** tab (`08-explainer.md`, with its French copy), right after the overview: the PBI
  explained for a reader who does not code, as cards (five lines, before / after, the diagram of the main path, the
  pitfalls, the decisions taken). The Mermaid diagrams of the note are drawn on the page. Claude can write or rewrite
  it from the tab, like any other step.

## [1.3.0] - 2026-12-03

- The page of a PBI opens on an **Overview** tab: the progress of its steps, its active pull requests (shown as a
  stack, with the pull request it waits for, when one is opened on top of another), the key points and what is left
  to do. These two lists are written by Claude in the frontmatter of `00-status.md` (`highlights`, `left`); **Rewrite
  with Claude** brings them up to date.
- The step tabs no longer carry a "current step" tag: the overview shows the current step.

## [1.2.0] - 2026-12-01

- The page of a followed PBI is its own: tabs for the summary, the context, the documents, my comments, the impact for
  our team, the PBIs it is linked to in Azure DevOps, its questions and its history, each written in a file of its
  folder in the vault (`context.md`, `comments.md`, `impact.md`, `documents/`).
- Documents: an e-mail saved as .eml is read (subject, sender, date, text) and its attachments are extracted next to
  its note, with a Markdown copy of the text ones so that the search finds them; PDF and other files are stored as they
  are. Files that run when opened are not saved.
- The impact for our team (none, to watch, to adapt) shows as a pill on the cards of followed PBIs.

## [1.1.0] - 2026-12-01

- Followed PBIs: a section under My PBIs for PBIs that are not assigned to me, kept in the vault file
  `PBIs/Followed.md` (one line per PBI, my note after the link, written in Obsidian). Follow from a box or from a
  search result, unfollow without touching the PBI's folder. Not part of what is to do; notifications when they change.

## [1.0.0] - 2026-12-01

The dashboard as it stands when versions start.

- Today tab: a "To do now" strip that counts and filters, the pull requests to review and my PBIs as cards or rows
  (List | Cards switch), foldable sections, who an item waits for, a dot for unread updates.
- Live updates: the server reads Azure DevOps and the vault every 5 minutes and pushes the changes (server-sent
  events); notifications kept 7 days next to the application, read one by one or all at once; a banner and a bell.
- Questions: one vault file per question, written by the forms of the page.
- Search in Azure DevOps and in the vault; reader of the vault's Markdown files.
- Daily tab with its AI summary, PBI and pull request pages, Claude sessions (reviews, steps, status).
- Ages in minutes, hours or days, with the date and time on hover.
- The server is its own project (`dashboard.csproj`, tests in `tests/`), the page is split in native ES modules, and
  `publish.ps1` publishes into `publish\`.
