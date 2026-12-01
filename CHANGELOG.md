# Changelog

Versions follow [Semantic Versioning](https://semver.org); how to bump one is in "Versions" of the README. Newest first.

## [Unreleased]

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
