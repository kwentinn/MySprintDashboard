using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Xunit;

// The PBIs I follow: the vault file PBIs\Followed.md, read and written by the page, and the PBI's folder.
[Collection("vault")]
public sealed class FollowedTests : IDisposable
{
    static readonly DateTimeOffset At = new(2026, 12, 1, 9, 30, 0, TimeSpan.FromHours(1));
    readonly string root = Path.Combine(Path.GetTempPath(), "dashboard-tests-" + Guid.NewGuid().ToString("N"));
    string Vault => Path.Combine(root, "vault");
    string ListFile => Path.Combine(Vault, "PBIs", "Followed.md");

    public FollowedTests()
    {
        Directory.CreateDirectory(Path.Combine(Vault, "PBIs"));
        var settings = Path.Combine(root, "settings.json");
        File.WriteAllText(settings, new JsonObject
        {
            ["organization"] = "https://dev.azure.com/acme", ["project"] = "Shop", ["team"] = "Shop Team", ["vault"] = Vault,
        }.ToJsonString());
        Assert.Null(Settings.Load(settings));
    }

    public void Dispose() => Directory.Delete(root, recursive: true);

    [Fact]
    public void A_line_is_read_whether_it_is_a_link_a_number_with_a_hash_or_a_bare_number()
    {
        File.WriteAllText(ListFile, """
            ---
            updated: 2026-11-30
            ---

            # Followed PBIs

            Some text with a number 123456 that is not a line.

            ## PBIs

            - [[PBIs/pbi-244441/pbi-244441|#244441]] - needed before 1187 ships
            - #244902: waits for the gateway team
            * 243870
            - [[PBIs/pbi-244441/pbi-244441|#244441]] - the same one again
            - no number here
            """);

        Assert.Equal([(244441, "needed before 1187 ships"), (244902, "waits for the gateway team"), (243870, "")], Followed.Read());
    }

    [Fact]
    public void No_file_means_no_followed_PBI()
    {
        Assert.Empty(Followed.Read());
    }

    [Fact]
    public void Following_creates_the_list_the_folder_with_its_hub_note_and_a_line_in_the_index_once()
    {
        File.WriteAllText(Path.Combine(Vault, "PBIs", "PBIs.md"), "---\nupdated: 2026-11-25\n---\n\n# PBIs\n\n## Worked on\n\n- [[PBIs/pbi-1201/pbi-1201|1201]] - mine\n");

        Assert.True(Followed.Follow(244441, "Supplier portal:   bulk upload", At));
        Assert.False(Followed.Follow(244441, "Supplier portal", At));

        Assert.Equal([(244441, "")], Followed.Read());
        var list = File.ReadAllText(ListFile);
        Assert.Contains("updated: 2026-12-01T09:30:00+01:00", list);
        Assert.Contains("- [[PBIs/pbi-244441/pbi-244441|#244441]]", list);
        var hub = File.ReadAllText(Path.Combine(Vault, "PBIs", "pbi-244441", "pbi-244441.md"));
        Assert.Contains("# PBI 244441 - Supplier portal: bulk upload", hub);
        Assert.Contains("[[PBIs/Followed|Followed PBIs]]", hub);
        var index = File.ReadAllText(Path.Combine(Vault, "PBIs", "PBIs.md"));
        Assert.Single(Regex.Matches(index, "pbi-244441/pbi-244441"));
        Assert.Contains("## Followed\n\n- [[PBIs/pbi-244441/pbi-244441|244441]]", index);
        Assert.Contains("updated: 2026-12-01", index);
    }

    [Fact]
    public void The_index_line_goes_at_the_end_of_an_existing_followed_section()
    {
        File.WriteAllText(Path.Combine(Vault, "PBIs", "PBIs.md"), "# PBIs\n\n## Followed\n\n- [[PBIs/pbi-1/pbi-1|1]] - older\n\n## Reviewed\n\n- [[PBIs/pbi-2/pbi-2|2]]\n");

        Followed.Follow(244441, "Title", At);

        Assert.Equal("# PBIs\n\n## Followed\n\n- [[PBIs/pbi-1/pbi-1|1]] - older\n- [[PBIs/pbi-244441/pbi-244441|244441]] - followed, not mine\n\n## Reviewed\n\n- [[PBIs/pbi-2/pbi-2|2]]\n",
            File.ReadAllText(Path.Combine(Vault, "PBIs", "PBIs.md")));
    }

    [Fact]
    public void A_folder_that_exists_is_left_as_it_is()
    {
        var folder = Path.Combine(Vault, "PBIs", "pbi-244441");
        Directory.CreateDirectory(folder);
        File.WriteAllText(Path.Combine(folder, "pbi-244441.md"), "my own hub note");

        Followed.Follow(244441, "Title", At);

        Assert.Equal("my own hub note", File.ReadAllText(Path.Combine(folder, "pbi-244441.md")));
    }

    [Fact]
    public void Unfollowing_removes_the_line_and_only_the_line_the_folder_and_the_other_notes_stay()
    {
        Followed.Follow(244441, "First", At);
        Followed.Follow(244902, "Second", At);
        // A note written by hand after the first link, in Obsidian.
        File.WriteAllText(ListFile, File.ReadAllText(ListFile).Replace("|#244441]]", "|#244441]] - ask Marc about the API"));
        Assert.Equal([(244441, "ask Marc about the API"), (244902, "")], Followed.Read());

        Assert.True(Followed.Unfollow(244441, At.AddHours(1)));
        Assert.False(Followed.Unfollow(244441, At.AddHours(1)));

        Assert.Equal([(244902, "")], Followed.Read());
        Assert.True(File.Exists(Path.Combine(Vault, "PBIs", "pbi-244441", "pbi-244441.md")));
        var list = File.ReadAllText(ListFile);
        Assert.DoesNotContain("Marc", list);
        Assert.Contains("updated: 2026-12-01T10:30:00+01:00", list);
        Assert.Contains("# Followed PBIs", list);
    }

    [Fact]
    public void The_line_endings_of_the_file_are_kept()
    {
        Followed.Follow(244441, "First", At);
        File.WriteAllText(ListFile, File.ReadAllText(ListFile).Replace("\n", "\r\n"));

        Followed.Follow(244902, "Second", At);

        var list = File.ReadAllText(ListFile);
        Assert.DoesNotMatch(@"[^\r]\n", list);
        Assert.Equal([(244441, ""), (244902, "")], Followed.Read());
    }
}
