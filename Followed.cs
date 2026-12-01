// The PBIs I follow without being assigned to them (another team's PBI, for instance): the list is the vault file
// PBIs\Followed.md, one line per PBI, which I also edit by hand in Obsidian to write my note after the link. The page
// shows them in their own section, outside what is to do. Following a PBI adds its line and gives it a folder with a
// hub note, like any PBI of the vault; unfollowing removes the line and leaves the folder (and my notes) alone.
public static class Followed
{
    public static string ListFile => Path.Combine(Vault, "PBIs", "Followed.md");

    // - [[PBIs/pbi-244441/pbi-244441|#244441]] - my note   (also read: "- #244441 - my note", "- 244441")
    static readonly Regex Line = new(@"^\s*[-*]\s+(?:\[\[[^\]]*?pbi-(?<link>\d+)[^\]]*\]\]|#?(?<plain>\d{4,9}))(?!\d)\s*(?:[-:]\s*)?(?<note>.*?)\s*$");

    // The PBIs followed, in the order of the file, each with the note written after its link.
    public static List<(int Id, string Note)> Read()
    {
        var list = new List<(int, string)>();
        if (!File.Exists(ListFile)) return list;
        foreach (var line in File.ReadAllLines(ListFile))
            if (Line.Match(line) is { Success: true } match && int.TryParse(match.Groups["link"].Success ? match.Groups["link"].Value : match.Groups["plain"].Value, out var id)
                && list.All(entry => entry.Item1 != id))
                list.Add((id, match.Groups["note"].Value));
        return list;
    }

    // Adds the PBI: its line in Followed.md, its folder with a hub note and its line in PBIs.md, each only when missing.
    // Returns false when it was already followed.
    public static bool Follow(int id, string title, DateTimeOffset now)
    {
        if (Read().Any(entry => entry.Id == id)) return false;
        var stamp = now.ToString("yyyy-MM-ddTHH:mm:sszzz");
        var link = $"[[PBIs/pbi-{id}/pbi-{id}|#{id}]]";

        if (!File.Exists(ListFile))
        {
            Directory.CreateDirectory(Path.GetDirectoryName(ListFile)!);
            File.WriteAllText(ListFile, $"""
                ---
                updated: {stamp}
                session: dashboard
                sessions: [dashboard]
                ---

                # Followed PBIs

                PBIs that are not assigned to me but that I follow. The dashboard shows them in its "Followed PBIs" section,
                outside what is to do, and tells when they change. One line per PBI: its link, then my note after a dash
                (write it here, in Obsidian). The dashboard adds a line when I follow a PBI and removes only that line when I
                stop; the PBI's folder stays. Part of [[PBIs/PBIs|PBIs]].

                ## PBIs

                """);
        }
        Edit(ListFile, text => text.TrimEnd('\r', '\n') + $"\n- {link}\n", stamp);

        var hub = Path.Combine(PbiDirectory(id), $"pbi-{id}.md");
        if (!File.Exists(hub))
        {
            Directory.CreateDirectory(PbiDirectory(id));
            File.WriteAllText(hub, $"""
                ---
                updated: {stamp}
                session: dashboard
                sessions: [dashboard]
                ---

                # PBI {id} - {Regex.Replace(title, @"\s+", " ")}

                A PBI I follow; no working files. Listed in [[PBIs/Followed|Followed PBIs]], with my note. Part of [[PBIs/PBIs|PBIs]].
                """);
        }

        var index = Path.Combine(Vault, "PBIs", "PBIs.md");
        if (File.Exists(index) && !File.ReadAllText(index).Contains($"pbi-{id}/pbi-{id}"))
            Edit(index, text =>
            {
                var entry = $"- [[PBIs/pbi-{id}/pbi-{id}|{id}]] - followed, not mine";
                var heading = Regex.Match(text, @"^## Followed[ \t]*\r?$", RegexOptions.Multiline);
                if (!heading.Success) return text.TrimEnd('\r', '\n') + $"\n\n## Followed\n\n{entry}\n";
                // At the end of the section: before the next heading, or the end of the file.
                var next = Regex.Match(text[(heading.Index + heading.Length)..], @"^#{1,6} ", RegexOptions.Multiline);
                var at = next.Success ? heading.Index + heading.Length + next.Index : text.Length;
                return text[..at].TrimEnd('\r', '\n') + $"\n{entry}\n" + (next.Success ? "\n" + text[at..] : "");
            }, stamp);
        return true;
    }

    // Removes the line of the PBI from Followed.md, and only that: the folder stays. False when it was not listed.
    public static bool Unfollow(int id, DateTimeOffset now)
    {
        if (!Read().Any(entry => entry.Id == id) || !File.Exists(ListFile)) return false;
        Edit(ListFile, text => string.Join('\n', text.Split('\n').Where(line => !(Line.Match(line) is { Success: true } match
            && (match.Groups["link"].Success ? match.Groups["link"].Value : match.Groups["plain"].Value) == $"{id}"))), now.ToString("yyyy-MM-ddTHH:mm:sszzz"));
        return true;
    }

    // Rewrites a file through `change`, keeping its line endings, and sets `updated` in its frontmatter.
    internal static void Edit(string path, Func<string, string> change, string stamp)
    {
        var raw = File.ReadAllText(path);
        var crlf = raw.Contains("\r\n");
        var text = change(raw.Replace("\r\n", "\n"));
        text = Regex.Replace(text, @"\A(---\n(?:.*\n)*?)updated:[^\n]*", $"$1updated: {stamp}");
        File.WriteAllText(path, crlf ? text.Replace("\n", "\r\n") : text);
    }

    // The PBIs followed as cards of the page: what Azure DevOps says of each (a work item that cannot be read still
    // shows, with `missing`), its working files, its history, and my note. They carry no pull request and no status.
    public static async Task<JsonObject[]> CardsAsync()
    {
        var followed = Read();
        if (followed.Count == 0) return [];
        var items = (await WorkItemsAsync(followed.Select(entry => entry.Id).ToList())).ToDictionary(item => (int)item["id"]!);
        var cards = await Task.WhenAll(followed.Select(async entry =>
        {
            JsonObject card;
            if (items.TryGetValue(entry.Id, out var item))
            {
                card = WorkItemCard(item);
                card["area"] = ((string?)item["fields"]?["System.AreaPath"])?.Split('\\').Last();
                // The history is a bonus: a failure to read it leaves it empty, not the whole section.
                try { card["history"] = await HistoryAsync(entry.Id); }
                catch (Exception exception)
                {
                    Console.Error.WriteLine($"History of #{entry.Id}: {exception.Message}");
                    card["history"] = new JsonArray();
                }
            }
            else
                card = new JsonObject { ["id"] = entry.Id, ["title"] = $"PBI {entry.Id}", ["missing"] = true, ["url"] = $"{Organization}/{Project}/_workitems/edit/{entry.Id}", ["files"] = PbiFiles(entry.Id), ["history"] = new JsonArray() };
            card["pullRequests"] = new JsonArray();
            card["sessions"] = new JsonArray();
            card["followed"] = true;
            card["myNote"] = entry.Note;
            // What I keep in the PBI's folder: context, comments, impact, documents.
            card["notes"] = FollowedNotes.Read(entry.Id);
            return card;
        }));
        await AddLinkedAsync(cards, items);
        return cards;
    }

    static readonly Dictionary<string, string> LinkNames = new()
    {
        ["System.LinkTypes.Related"] = "Related", ["System.LinkTypes.Hierarchy-Forward"] = "Child", ["System.LinkTypes.Hierarchy-Reverse"] = "Parent",
        ["System.LinkTypes.Dependency-Forward"] = "Successor", ["System.LinkTypes.Dependency-Reverse"] = "Predecessor",
    };

    // The work items each PBI is linked to in Azure DevOps (related, parent, child, predecessor, successor), as
    // `linked`: one more reading for all of them. A failure leaves the lists empty.
    static async Task AddLinkedAsync(JsonObject[] cards, Dictionary<int, JsonNode> items)
    {
        var links = cards.ToDictionary(card => (int)card["id"]!, card => items.TryGetValue((int)card["id"]!, out var item)
            ? (item["relations"]?.AsArray() ?? []).Select(relation => (Kind: LinkNames.GetValueOrDefault((string?)relation!["rel"] ?? ""),
                Match: Regex.Match(Uri.UnescapeDataString((string?)relation["url"] ?? ""), @"/workItems/(\d+)$", RegexOptions.IgnoreCase)))
                .Where(link => link.Kind is not null && link.Match.Success).Select(link => (Id: int.Parse(link.Match.Groups[1].Value), Kind: link.Kind!)).ToList()
            : []);
        foreach (var card in cards) card["linked"] = new JsonArray();
        var ids = links.Values.SelectMany(list => list.Select(link => link.Id)).Distinct().Take(190).ToList();
        if (ids.Count == 0) return;
        try
        {
            var found = (await WorkItemsAsync(ids)).ToDictionary(item => (int)item["id"]!);
            foreach (var card in cards)
                foreach (var (id, kind) in links[(int)card["id"]!])
                    if (found.TryGetValue(id, out var linked))
                    {
                        var fields = linked["fields"]!;
                        ((JsonArray)card["linked"]!).Add((JsonNode)new JsonObject
                        {
                            ["id"] = id, ["kind"] = kind, ["title"] = (string?)fields["System.Title"], ["type"] = (string?)fields["System.WorkItemType"],
                            ["state"] = (string?)fields["System.State"], ["iteration"] = ((string?)fields["System.IterationPath"])?.Split('\\').Last(),
                            ["assignedTo"] = FirstName((string?)fields["System.AssignedTo"]?["displayName"]), ["url"] = $"{Organization}/{Project}/_workitems/edit/{id}",
                        });
                    }
        }
        catch (Exception exception)
        {
            Console.Error.WriteLine($"Linked work items: {exception.Message}");
        }
    }
}
