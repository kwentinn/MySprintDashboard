// What I keep about a PBI I follow, in its folder of the vault (PBIs\pbi-<id>\): context.md, comments.md, impact.md
// (level, my PBIs, the text) and documents\ (one folder per document: its note, the original file, the attachments of an
// e-mail). The page writes them with its forms; they can also be edited by hand in Obsidian.
public static class FollowedNotes
{
    const long MaxFile = 25L * 1024 * 1024;
    public static readonly string[] Levels = ["none", "watch", "adapt"];

    // What is never written to the vault from an e-mail: a file that runs when opened.
    static readonly HashSet<string> Blocked = new(StringComparer.OrdinalIgnoreCase)
        { ".exe", ".bat", ".cmd", ".com", ".msi", ".scr", ".ps1", ".vbs", ".vbe", ".js", ".jse", ".wsf", ".lnk", ".jar", ".dll", ".reg", ".hta", ".cpl" };
    // Attachments that are text get a Markdown copy next to them, so that the search of the vault finds their content.
    static readonly HashSet<string> TextTypes = new(StringComparer.OrdinalIgnoreCase)
        { ".txt", ".csv", ".tsv", ".json", ".yaml", ".yml", ".xml", ".sql", ".log", ".ini", ".toml" };

    static string Stamp(DateTimeOffset now) => now.ToString("yyyy-MM-ddTHH:mm:sszzz");
    static string Dir(int id) => PbiDirectory(id);

    // The frontmatter every file starts with (workspace CLAUDE.md), then `more` fields, one "key: value" per line.
    static string Front(DateTimeOffset now, params string[] more) =>
        $"---\nupdated: {Stamp(now)}\nsession: dashboard\nsessions: [dashboard]\n{string.Concat(more.Select(line => line + "\n"))}---\n";

    // A value on one line, quoted: the page reads quoted and plain values alike.
    static string Quoted(string? value) => "\"" + Regex.Replace(value ?? "", @"\s+", " ").Trim().Replace('"', '\'') + "\"";

    static void Write(string path, string text)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, text);
    }

    // ------------------------------------------------------------ comments, context, impact

    // A dated entry at the top of comments.md (the newest first): "### <date>", then the text.
    public static void AddComment(int id, string text, DateTimeOffset now)
    {
        text = text.Trim();
        if (text.Length == 0) throw new ArgumentException("text is missing.");
        var path = Path.Combine(Dir(id), "comments.md");
        if (!File.Exists(path)) Write(path, Front(now) + "\n# Comments\n\nMy notes on this PBI, newest first.\n");
        var entry = $"### {Stamp(now)}\n\n{Regex.Replace(text, @"^#{1,3} ", "#### ", RegexOptions.Multiline)}\n";
        Followed.Edit(path, content =>
        {
            var first = Regex.Match(content, @"^### ", RegexOptions.Multiline);
            return first.Success ? content[..first.Index] + entry + "\n" + content[first.Index..] : content.TrimEnd('\n') + "\n\n" + entry;
        }, Stamp(now));
    }

    // context.md: why this PBI exists and what it touches, in my words.
    public static void SaveContext(int id, string text, DateTimeOffset now) => SaveBody(Path.Combine(Dir(id), "context.md"), "# Context", text, now, []);

    // impact.md: what it means for our team. The level and the numbers of my PBIs are in its frontmatter.
    public static void SaveImpact(int id, string level, string text, IEnumerable<int> ours, DateTimeOffset now)
    {
        if (level != "" && !Levels.Contains(level)) throw new ArgumentException("level is not valid.");
        SaveBody(Path.Combine(Dir(id), "impact.md"), "# Impact for us", text, now,
            new() { ["level"] = level, ["ours"] = $"[{string.Join(", ", ours.Distinct().Where(number => number > 0))}]" });
    }

    // Writes the body of a file and some fields of its frontmatter, keeping the other fields it may have.
    static void SaveBody(string path, string heading, string text, DateTimeOffset now, Dictionary<string, string> fields)
    {
        var existing = File.Exists(path) ? File.ReadAllText(path).Replace("\r\n", "\n") : "";
        var front = Regex.Match(existing, @"\A---\n([\s\S]*?)\n---\n");
        var lines = front.Success ? front.Groups[1].Value.Split('\n').ToList() : ["session: dashboard", "sessions: [dashboard]"];
        lines.RemoveAll(line => Regex.IsMatch(line, @"^(updated|" + string.Join("|", fields.Keys.DefaultIfEmpty("none")) + "):"));
        lines.Insert(0, $"updated: {Stamp(now)}");
        lines.AddRange(fields.Select(field => $"{field.Key}: {field.Value}"));
        var body = text.Trim();
        // The file keeps its heading, written once.
        if (!Regex.IsMatch(body, @"\A# ")) body = $"{heading}\n\n{body}";
        Write(path, $"---\n{string.Join("\n", lines)}\n---\n\n{body}\n");
    }

    // ------------------------------------------------------------ documents

    public sealed record Document(string Title, string Source, string Date, string From, string Link, string Text, string? FileName, byte[]? File);

    // The sources a document can have.
    public static readonly string[] Sources = ["email", "teams", "meeting", "file", "other"];

    // Saves a document: a folder documents\<date>-<title>\ with its note, the original file and, for an e-mail, its
    // attachments (those that are text with a Markdown copy). Returns the name of the folder.
    public static string AddDocument(int id, Document input, DateTimeOffset now)
    {
        var source = Sources.Contains(input.Source) ? input.Source : "other";
        var (title, from, to, text, date) = (input.Title.Trim(), input.From.Trim(), "", input.Text.Trim(), ParseDate(input.Date) ?? now);
        var attachments = new List<Eml.Attachment>();
        var isEml = input.File is not null && Path.GetExtension(input.FileName ?? "").Equals(".eml", StringComparison.OrdinalIgnoreCase);
        if (input.File is { } file)
        {
            if (file.Length > 2 * MaxFile) throw new ArgumentException("the file is over 50 MB.");
            if (isEml)
            {
                var message = Eml.Parse(file);
                source = "email";
                title = title.Length > 0 ? title : message.Subject;
                from = from.Length > 0 ? from : message.From;
                (to, text, date) = (message.To, text.Length > 0 ? text : message.Text, message.Date ?? date);
                attachments = message.Attachments;
            }
        }
        if (title.Length == 0) title = Path.GetFileNameWithoutExtension(input.FileName ?? "") is { Length: > 0 } stem ? stem : "";
        if (title.Length == 0) throw new ArgumentException("title is missing.");
        if (input.File is null && text.Length == 0 && input.Link.Trim().Length == 0) throw new ArgumentException("give a file, a text or a link.");

        var folder = UniqueFolder(id, $"{date:yyyy-MM-dd}-{Slug(title)}");
        var directory = Path.Combine(Dir(id), "documents", folder);
        Directory.CreateDirectory(directory);
        string Link(string name) => $"[[PBIs/pbi-{id}/documents/{folder}/{name}|{name}]]";

        var lines = new List<string>();
        var original = input.File is not null ? FileName(input.FileName, $"original{Path.GetExtension(input.FileName ?? "")}") : null;
        if (original is not null) File.WriteAllBytes(Path.Combine(directory, original), input.File!);
        if (original is not null) lines.Add($"Original: {Link(original)}");

        var written = new List<string>();
        var skipped = new List<string>();
        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { folder + ".md" };
        if (original is not null) used.Add(original);
        foreach (var attachment in attachments)
        {
            var extension = Path.GetExtension(attachment.Name);
            if (Blocked.Contains(extension)) { skipped.Add($"{attachment.Name} (a file that runs when opened)"); continue; }
            if (attachment.Data.Length > MaxFile) { skipped.Add($"{attachment.Name} (over 25 MB)"); continue; }
            var name = Unique(used, FileName(attachment.Name, "attachment"));
            File.WriteAllBytes(Path.Combine(directory, name), attachment.Data);
            written.Add($"- {Link(name)} ({Size(attachment.Data.Length)})");
            if (TextTypes.Contains(extension) && attachment.Data.Length <= 200 * 1024)
                File.WriteAllText(Path.Combine(directory, Unique(used, name + ".md")), TextCopy(folder, id, name, extension, Encoding.UTF8.GetString(attachment.Data)));
        }
        if (written.Count > 0) lines.Add("\n## Attachments\n\n" + string.Join("\n", written));
        if (skipped.Count > 0) lines.Add("\nNot saved: " + string.Join(", ", skipped) + ".");

        var summary = Regex.Replace(text, @"\s+", " ").Trim();
        if (summary.Length > 220) summary = summary[..220].TrimEnd() + "...";
        var head = isEml ? $"From: {from}\nTo: {to}\nDate: {date:yyyy-MM-dd HH:mm}\n\n---\n\n" : "";
        var note = Front(now, $"title: {Quoted(title)}", $"source: {source}", $"date: {date:yyyy-MM-dd}", $"from: {Quoted(from)}", $"link: {Quoted(input.Link)}", $"summary: {Quoted(summary)}")
            + $"\n# {Regex.Replace(title, @"\s+", " ")}\n\nDocument of [[PBIs/pbi-{id}/pbi-{id}|PBI {id}]].\n\n{head}{text}\n\n{string.Join("\n", lines)}\n";
        Write(Path.Combine(directory, folder + ".md"), note);
        return folder;
    }

    static string TextCopy(string folder, int id, string name, string extension, string content)
    {
        var fence = new string('`', Math.Max(3, Regex.Matches(content, "`+").Select(match => match.Length).DefaultIfEmpty(0).Max() + 1));
        return $"# {name}\n\nAttachment of [[PBIs/pbi-{id}/documents/{folder}/{folder}|the document]], as text.\n\n{fence}{extension.TrimStart('.')}\n{content.TrimEnd()}\n{fence}\n";
    }

    static string UniqueFolder(int id, string wanted)
    {
        var root = Path.Combine(Dir(id), "documents");
        var folder = wanted;
        for (var number = 2; Directory.Exists(Path.Combine(root, folder)); number++) folder = $"{wanted}-{number}";
        return folder;
    }

    static string Unique(HashSet<string> used, string name)
    {
        var (stem, extension, candidate) = (Path.GetFileNameWithoutExtension(name), Path.GetExtension(name), name);
        for (var number = 2; !used.Add(candidate); number++) candidate = $"{stem}-{number}{extension}";
        return candidate;
    }

    static DateTimeOffset? ParseDate(string? text) =>
        DateTimeOffset.TryParse(text, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AssumeLocal, out var date) ? date : null;

    static string Size(long bytes) => bytes < 1024 ? $"{bytes} B" : bytes < 1024 * 1024 ? $"{bytes / 1024} KB" : $"{bytes / 1024 / 1024.0:0.#} MB";

    // A file name that is safe on disk and in a link: no folder, no odd character, not a reserved Windows name, not hidden.
    public static string FileName(string? name, string fallback)
    {
        var last = (name ?? "").Replace('\\', '/');
        var clean = Regex.Replace(last[(last.LastIndexOf('/') + 1)..], @"[^\p{L}\p{N}._ -]", "_").Trim(' ', '.', '_');
        if (clean.Length > 90) clean = clean[..80] + Path.GetExtension(clean);
        if (clean.Length == 0 || Regex.IsMatch(Path.GetFileNameWithoutExtension(clean), @"^(con|prn|aux|nul|com\d|lpt\d)$", RegexOptions.IgnoreCase)) clean = "_" + clean;
        return clean == "_" ? fallback : clean;
    }

    // "Teams: certificate command, naming" -> "teams-certificate-command-naming"
    public static string Slug(string text)
    {
        var normalized = text.Normalize(NormalizationForm.FormD);
        var plain = new string(normalized.Where(c => System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.NonSpacingMark).ToArray());
        var slug = Regex.Replace(plain.ToLowerInvariant(), @"[^a-z0-9]+", "-").Trim('-');
        return slug.Length == 0 ? "document" : slug.Length > 50 ? slug[..50].TrimEnd('-') : slug;
    }

    // ------------------------------------------------------------ reading

    // What the page shows of a PBI's folder: the three files as reports (raw Markdown, read by the page) and the
    // documents, newest first, each with its note and its files.
    public static JsonObject Read(int id)
    {
        var notes = new JsonObject();
        foreach (var name in new[] { "context", "comments", "impact" })
            if (Report(Path.Combine(Dir(id), name)) is { } report) notes[name] = report;
        var documents = new JsonArray();
        var root = Path.Combine(Dir(id), "documents");
        if (Directory.Exists(root))
            foreach (var directory in Directory.GetDirectories(root).OrderByDescending(path => Path.GetFileName(path), StringComparer.Ordinal))
            {
                var folder = Path.GetFileName(directory);
                var note = MarkdownFile(Path.Combine(directory, folder + ".md")) ?? Directory.GetFiles(directory, "*.md").OrderBy(path => path).Select(MarkdownFile).FirstOrDefault();
                if (note is null) continue;
                var noteName = Path.GetFileName((string)note["file"]!);
                // The list only needs the frontmatter (title, source, date, summary): the text opens in the reader. A long
                // e-mail would otherwise travel with every reading.
                note["markdown"] = Regex.Match((string)note["markdown"]!, @"\A---\r?\n(?:.*\r?\n)*?---\r?\n?").Value;
                var files = Directory.GetFiles(directory).Select(path => new FileInfo(path))
                    // The note, and the Markdown copy of an attachment (it stands for that attachment).
                    .Where(file => file.Name != noteName && !(file.Name.EndsWith(".md", StringComparison.OrdinalIgnoreCase) && File.Exists(file.FullName[..^3])))
                    .OrderBy(file => file.Name).Select(file => (JsonNode)new JsonObject { ["name"] = file.Name, ["size"] = file.Length }).ToArray();
                documents.Add((JsonNode)new JsonObject { ["folder"] = folder, ["note"] = note, ["files"] = new JsonArray(files) });
            }
        notes["documents"] = documents;
        return notes;
    }

    // The path of a file of a document, or null when it is not one: the PBI folder's documents\<folder>\<name> only.
    public static string? DocumentFile(int id, string folder, string name)
    {
        if (folder != Path.GetFileName(folder) || name != Path.GetFileName(name) || folder.StartsWith('.') || name.StartsWith('.')) return null;
        var path = Path.Combine(Dir(id), "documents", folder, name);
        return File.Exists(path) ? path : null;
    }
}
