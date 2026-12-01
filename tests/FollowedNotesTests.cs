using System.Text;
using System.Text.Json.Nodes;
using Xunit;

// What is kept about a followed PBI in its folder: comments, context, impact and the documents with their attachments.
[Collection("vault")]
public sealed class FollowedNotesTests : IDisposable
{
    static readonly DateTimeOffset At = new(2026, 12, 1, 9, 30, 0, TimeSpan.FromHours(1));
    readonly string root = Path.Combine(Path.GetTempPath(), "dashboard-tests-" + Guid.NewGuid().ToString("N"));
    string Folder => Path.Combine(root, "vault", "PBIs", "pbi-244441");

    public FollowedNotesTests()
    {
        var settings = Path.Combine(root, "settings.json");
        Directory.CreateDirectory(root);
        File.WriteAllText(settings, new JsonObject
        {
            ["organization"] = "https://dev.azure.com/acme", ["project"] = "Shop", ["team"] = "Shop Team", ["vault"] = Path.Combine(root, "vault"),
        }.ToJsonString());
        Assert.Null(Settings.Load(settings));
    }

    public void Dispose() => Directory.Delete(root, recursive: true);

    string Read(params string[] path) => File.ReadAllText(Path.Combine([Folder, .. path]));

    static byte[] Eml(params string[] lines) => Encoding.Latin1.GetBytes(string.Join("\r\n", lines));

    FollowedNotes.Document Document(string title = "", string text = "", string link = "", string? fileName = null, byte[]? file = null, string source = "teams") =>
        new(title, source, "", "", link, text, fileName, file);

    [Fact]
    public void Comments_go_on_top_newest_first_and_the_file_is_created_once()
    {
        FollowedNotes.AddComment(244441, "First thought", At);
        FollowedNotes.AddComment(244441, "# A heading\nSecond thought", At.AddHours(2));

        var text = Read("comments.md");
        Assert.StartsWith("---\nupdated: 2026-12-01T11:30:00+01:00\nsession: dashboard", text);
        Assert.True(text.IndexOf("Second thought") < text.IndexOf("First thought"));
        Assert.Contains("### 2026-12-01T11:30:00+01:00", text);
        Assert.Contains("#### A heading", text);
        Assert.Equal(1, text.Split("# Comments").Length - 1);
        Assert.Throws<ArgumentException>(() => FollowedNotes.AddComment(244441, "  ", At));
    }

    [Fact]
    public void Impact_keeps_the_fields_a_hand_edit_added_and_refuses_an_unknown_level()
    {
        FollowedNotes.SaveImpact(244441, "watch", "The command takes a list.", [1187, 1187, 0, 1219], At);
        File.WriteAllText(Path.Combine(Folder, "impact.md"), Read("impact.md").Replace("session: dashboard", "session: dashboard\nreviewer: Eve"));

        FollowedNotes.SaveImpact(244441, "adapt", "# Impact for us\n\nWe must change the call.", [1187], At.AddDays(1));

        var text = Read("impact.md");
        Assert.Contains("level: adapt", text);
        Assert.Contains("ours: [1187]", text);
        Assert.Contains("reviewer: Eve", text);
        Assert.Contains("updated: 2026-12-02T09:30:00+01:00", text);
        Assert.Equal(1, text.Split("# Impact for us").Length - 1);
        Assert.Throws<ArgumentException>(() => FollowedNotes.SaveImpact(244441, "huge", "", [], At));
        FollowedNotes.SaveImpact(244441, "", "", [], At);
        Assert.Contains("level: \n", Read("impact.md") + "\n");
    }

    [Fact]
    public void An_email_becomes_a_folder_with_its_note_the_original_and_its_attachments()
    {
        var eml = Eml(
            "From: Marc <marc@example.com>", "To: Quentin <q@example.com>", "Subject: New shape: certificate command", "Date: Fri, 27 Nov 2026 10:15:00 +0100",
            "Content-Type: multipart/mixed; boundary=b", "", "--b", "Content-Type: text/plain; charset=utf-8", "", "The command takes a list.", "--b",
            "Content-Type: text/csv", "Content-Disposition: attachment; filename=\"fields.csv\"", "", "name,type", "--b",
            "Content-Type: application/pdf", "Content-Disposition: attachment; filename=\"../../spec.pdf\"", "Content-Transfer-Encoding: base64", "", Convert.ToBase64String("%PDF"u8.ToArray()), "--b",
            "Content-Type: application/octet-stream", "Content-Disposition: attachment; filename=\"setup.exe\"", "Content-Transfer-Encoding: base64", "", Convert.ToBase64String([1, 2, 3]), "--b--", "");

        var folder = FollowedNotes.AddDocument(244441, Document(fileName: "mail.eml", file: eml, source: "other"), At);

        Assert.Equal("2026-11-27-new-shape-certificate-command", folder);
        var directory = Path.Combine(Folder, "documents", folder);
        Assert.Equal([folder + ".md", "fields.csv", "fields.csv.md", "mail.eml", "spec.pdf"], Directory.GetFiles(directory).Select(Path.GetFileName).Order(StringComparer.Ordinal));
        var note = File.ReadAllText(Path.Combine(directory, folder + ".md"));
        Assert.Contains("title: \"New shape: certificate command\"", note);
        Assert.Contains("source: email", note);
        Assert.Contains("date: 2026-11-27", note);
        Assert.Contains("from: \"Marc <marc@example.com>\"", note);
        Assert.Contains("summary: \"The command takes a list.\"", note);
        Assert.Contains("From: Marc <marc@example.com>", note);
        Assert.Contains($"[[PBIs/pbi-244441/documents/{folder}/spec.pdf|spec.pdf]]", note);
        Assert.Contains("Not saved: setup.exe (a file that runs when opened).", note);
        Assert.Contains("```csv\nname,type\n```", File.ReadAllText(Path.Combine(directory, "fields.csv.md")));

        var document = Assert.Single(FollowedNotes.Read(244441)["documents"]!.AsArray())!;
        Assert.Equal(folder, (string?)document["folder"]);
        // The list holds the frontmatter of the note, not its text: the text opens in the reader.
        var markdown = (string)document["note"]!["markdown"]!;
        Assert.Contains("title: \"New shape: certificate command\"", markdown);
        Assert.DoesNotContain("# New shape", markdown);
        Assert.EndsWith("---\n", markdown.Replace("\r\n", "\n"));
        Assert.Equal(["fields.csv", "mail.eml", "spec.pdf"], document["files"]!.AsArray().Select(file => (string?)file!["name"]));
    }

    [Fact]
    public void A_document_needs_a_title_or_a_file_and_something_to_keep_and_two_with_the_same_name_do_not_collide()
    {
        Assert.Throws<ArgumentException>(() => FollowedNotes.AddDocument(244441, Document(title: "No content"), At));
        Assert.Throws<ArgumentException>(() => FollowedNotes.AddDocument(244441, Document(text: "No title"), At));

        var first = FollowedNotes.AddDocument(244441, Document("Sync meeting", "Agreed: they publish the OpenAPI first.", source: "meeting"), At);
        var second = FollowedNotes.AddDocument(244441, Document("Sync meeting", link: "https://teams.example.com/x", source: "meeting"), At);
        var third = FollowedNotes.AddDocument(244441, Document(fileName: "minutes.pdf", file: "%PDF"u8.ToArray(), source: "file"), At);

        Assert.Equal(["2026-12-01-sync-meeting", "2026-12-01-sync-meeting-2", "2026-12-01-minutes"], new[] { first, second, third });
        Assert.Contains("source: meeting", Read("documents", first, first + ".md"));
        Assert.Contains("Original: [[PBIs/pbi-244441/documents/2026-12-01-minutes/minutes.pdf|minutes.pdf]]", Read("documents", third, third + ".md"));
        Assert.Equal(["2026-12-01-sync-meeting-2", "2026-12-01-sync-meeting", "2026-12-01-minutes"], FollowedNotes.Read(244441)["documents"]!.AsArray().Select(document => (string?)document!["folder"]));
    }

    [Theory]
    [InlineData("../../evil.exe", "evil.exe")]
    [InlineData("C:\\Users\\me\\report.pdf", "report.pdf")]
    [InlineData("CON.txt", "_CON.txt")]
    [InlineData(".hidden", "hidden")]
    [InlineData("a:b?c*.txt", "a_b_c_.txt")]
    [InlineData("", "fallback")]
    public void A_file_name_is_safe_on_disk(string name, string expected) => Assert.Equal(expected, FollowedNotes.FileName(name, "fallback"));

    [Fact]
    public void Only_a_file_of_a_document_folder_can_be_asked_for()
    {
        var folder = FollowedNotes.AddDocument(244441, Document(fileName: "minutes.pdf", file: "%PDF"u8.ToArray(), source: "file"), At);
        File.WriteAllText(Path.Combine(Folder, "comments.md"), "secret");

        Assert.NotNull(FollowedNotes.DocumentFile(244441, folder, "minutes.pdf"));
        Assert.Null(FollowedNotes.DocumentFile(244441, "..", "comments.md"));
        Assert.Null(FollowedNotes.DocumentFile(244441, folder, "..\\..\\comments.md"));
        Assert.Null(FollowedNotes.DocumentFile(244441, folder, ".hidden"));
        Assert.Null(FollowedNotes.DocumentFile(244441, folder, "missing.pdf"));
    }
}
