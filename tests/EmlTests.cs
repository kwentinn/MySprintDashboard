using System.Text;
using Xunit;

// The reader of an e-mail saved as .eml: who, when, the text, the attachments.
public sealed class EmlTests
{
    static byte[] Bytes(params string[] lines) => Encoding.Latin1.GetBytes(string.Join("\r\n", lines));

    static readonly string Pdf = Convert.ToBase64String(Encoding.ASCII.GetBytes("%PDF-1.4 fake"));

    [Fact]
    public void A_mail_with_text_html_an_attachment_and_a_logo_gives_its_text_and_the_attachment_only()
    {
        var message = Eml.Parse(Bytes(
            "From: =?UTF-8?B?TWFyYyBMw6lvbg==?= <marc@example.com>",
            "To: Quentin <q@example.com>, Eve <eve@example.com>",
            "Subject: =?utf-8?Q?New_shape_of_the_certificate_command_=E2=80=93_v2?=",
            "Date: Fri, 27 Nov 2026 10:15:00 +0100 (CET)",
            "MIME-Version: 1.0",
            "Content-Type: multipart/mixed; boundary=\"outer\"",
            "",
            "--outer",
            "Content-Type: multipart/alternative; boundary=\"inner\"",
            "",
            "--inner",
            "Content-Type: text/plain; charset=\"utf-8\"",
            "Content-Transfer-Encoding: quoted-printable",
            "",
            "Hello Quentin,=0D=0A=0D=0AThe command takes a list now (caf=C3=A9 =3D good).",
            "--inner",
            "Content-Type: text/html; charset=\"utf-8\"",
            "",
            "<p>Hello <b>Quentin</b></p>",
            "--inner--",
            "--outer",
            "Content-Type: image/png; name=\"logo.png\"",
            "Content-ID: <logo@x>",
            "Content-Disposition: inline; filename=\"logo.png\"",
            "Content-Transfer-Encoding: base64",
            "",
            "iVBORw0KGgo=",
            "--outer",
            "Content-Type: application/pdf; name=\"spec.pdf\"",
            "Content-Disposition: attachment; filename=\"spec v2.pdf\"",
            "Content-Transfer-Encoding: base64",
            "",
            Pdf,
            "--outer--",
            ""));

        Assert.Equal("Marc Léon <marc@example.com>", message.From);
        Assert.Equal("Quentin <q@example.com>, Eve <eve@example.com>", message.To);
        Assert.Equal("New shape of the certificate command – v2", message.Subject);
        Assert.Equal(new DateTimeOffset(2026, 11, 27, 10, 15, 0, TimeSpan.FromHours(1)), message.Date);
        Assert.Equal("Hello Quentin,\r\n\r\nThe command takes a list now (café = good).", message.Text.Replace("\n", "\r\n").Replace("\r\r", "\r"));
        var attachment = Assert.Single(message.Attachments);
        Assert.Equal("spec v2.pdf", attachment.Name);
        Assert.Equal("%PDF-1.4 fake", Encoding.ASCII.GetString(attachment.Data));
    }

    [Fact]
    public void A_mail_with_html_only_gives_the_text_of_its_blocks()
    {
        var message = Eml.Parse(Bytes(
            "From: a@example.com", "Subject: Plain", "Content-Type: text/html; charset=iso-8859-1", "Content-Transfer-Encoding: 8bit", "",
            "<html><style>p { color: red }</style><body><p>First&nbsp;line &amp; more</p><ul><li>one</li><li>café</li></ul><script>x()</script></body></html>"));

        Assert.Equal("First line & more\n\n- one\n- café", message.Text.Replace(" ", " ").Replace("\r", ""));
        Assert.Empty(message.Attachments);
    }

    [Fact]
    public void A_file_name_in_rfc_2231_form_reads()
    {
        var message = Eml.Parse(Bytes(
            "Subject: Names", "Content-Type: multipart/mixed; boundary=b", "", "--b", "Content-Type: text/plain", "", "Text", "--b",
            "Content-Type: text/csv", "Content-Disposition: attachment; filename*=utf-8''caf%C3%A9%20list.csv", "", "a,b", "--b--"));

        Assert.Equal("café list.csv", Assert.Single(message.Attachments).Name);
    }

    [Fact]
    public void A_message_nested_too_deep_is_left_out_instead_of_overflowing_the_stack()
    {
        var lines = new List<string> { "Subject: Deep", "Content-Type: multipart/mixed; boundary=b0", "" };
        for (var level = 0; level < 200; level++)
            lines.AddRange(["--b" + level, $"Content-Type: multipart/mixed; boundary=b{level + 1}", ""]);
        lines.AddRange(["--b200", "Content-Type: text/plain", "", "Too deep to be read", "--b200--"]);

        var message = Eml.Parse(Bytes([.. lines]));

        Assert.Equal("Deep", message.Subject);
        Assert.Equal("", message.Text);
    }

    [Fact]
    public void A_message_without_a_boundary_or_a_header_does_not_throw()
    {
        var message = Eml.Parse(Bytes("just some text"));
        Assert.Equal("", message.Subject);
        Assert.Equal("", message.Text);
        Assert.Empty(Eml.Parse([]).Attachments);
    }
}
