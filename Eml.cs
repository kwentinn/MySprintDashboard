// A small reader of an e-mail saved as .eml (RFC 5322 with MIME): who wrote it, when, the subject, the text and the
// attachments. It reads what Outlook and the web mailers write; a part it does not understand is left out, never
// guessed. No third-party library, so that it works in the native (AOT) build.
public static class Eml
{
    public sealed record Attachment(string Name, string Type, byte[] Data);

    public sealed record Message(string Subject, string From, string To, string Cc, DateTimeOffset? Date, string Text, List<Attachment> Attachments);

    public static Message Parse(byte[] bytes)
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        var texts = new List<string>();
        var htmls = new List<string>();
        var attachments = new List<Attachment>();
        // The structure is read on the bytes seen one by one (Latin-1), so that no byte is lost before its own charset applies.
        var (headers, body) = Split(Encoding.Latin1.GetString(bytes));
        Walk(headers, body, texts, htmls, attachments, 0);

        var text = texts.Count > 0 ? string.Join("\n\n", texts) : string.Join("\n\n", htmls.Select(HtmlToText));
        var date = Header(headers, "date") is { Length: > 0 } raw && DateTimeOffset.TryParse(Regex.Replace(Regex.Replace(raw, @"\s*\([^)]*\)\s*$", ""), @"^[A-Za-z]{3},\s*", ""), System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var parsed) ? parsed : (DateTimeOffset?)null;
        return new Message(Header(headers, "subject"), Header(headers, "from"), Header(headers, "to"), Header(headers, "cc"), date, Regex.Replace(text.Trim(), @"(\r?\n){3,}", "\n\n"), attachments);
    }

    // ------------------------------------------------------------ the parts

    static void Walk(Dictionary<string, string> headers, string body, List<string> texts, List<string> htmls, List<Attachment> attachments, int depth)
    {
        // A message nested deeper than any real one is left out, not followed down to a stack overflow.
        if (depth > 12) return;
        var type = (Value(headers.GetValueOrDefault("content-type")) is { Length: > 0 } declared ? declared : "text/plain").ToLowerInvariant();
        if (type.StartsWith("multipart/") && Param(headers.GetValueOrDefault("content-type"), "boundary") is { Length: > 0 } boundary)
        {
            foreach (var part in Parts(body, boundary))
            {
                var (partHeaders, partBody) = Split(part);
                Walk(partHeaders, partBody, texts, htmls, attachments, depth + 1);
            }
            return;
        }

        var data = Decode(body, headers.GetValueOrDefault("content-transfer-encoding"));
        var disposition = headers.GetValueOrDefault("content-disposition");
        var name = FileName(disposition) ?? FileName(headers.GetValueOrDefault("content-type"), "name");
        var attached = name is not null || Value(disposition).Equals("attachment", StringComparison.OrdinalIgnoreCase) || type == "message/rfc822";
        if (!attached && (type == "text/plain" || type == "text/html"))
        {
            var text = Charset(Param(headers.GetValueOrDefault("content-type"), "charset")).GetString(data);
            (type == "text/html" ? htmls : texts).Add(text);
            return;
        }
        // An image that sits in the body (a logo in a signature) is not an attachment.
        if (headers.ContainsKey("content-id") && type.StartsWith("image/") && !Value(disposition).Equals("attachment", StringComparison.OrdinalIgnoreCase)) return;
        if (type.StartsWith("multipart/")) return;
        name ??= type == "message/rfc822" ? "message.eml" : $"attachment{Extension(type)}";
        attachments.Add(new Attachment(name, type, data));
    }

    // The parts between the boundary lines, without the lines before the first and after the last.
    static IEnumerable<string> Parts(string body, string boundary)
    {
        var marker = "--" + boundary;
        var current = new List<string>();
        var inside = false;
        foreach (var line in body.Split('\n'))
        {
            var clean = line.TrimEnd('\r');
            if (clean == marker || clean == marker + "--")
            {
                if (inside) yield return string.Join("\n", current).TrimEnd('\r');
                current.Clear();
                inside = clean == marker;
                if (!inside) yield break;
            }
            else if (inside) current.Add(line);
        }
        if (inside && current.Count > 0) yield return string.Join("\n", current);
    }

    // The headers (unfolded, names in lower case, the first one of a name wins) and the body of a message or a part.
    static (Dictionary<string, string> Headers, string Body) Split(string raw)
    {
        var separator = Regex.Match(raw, @"\r?\n\r?\n");
        var head = separator.Success ? raw[..separator.Index] : raw;
        var body = separator.Success ? raw[(separator.Index + separator.Length)..] : "";
        var headers = new Dictionary<string, string>();
        foreach (var line in Regex.Replace(head.TrimStart('\r', '\n'), @"\r?\n[ \t]+", " ").Split('\n'))
            if (line.IndexOf(':') is var colon and > 0 && !headers.ContainsKey(line[..colon].Trim().ToLowerInvariant()))
                headers[line[..colon].Trim().ToLowerInvariant()] = line[(colon + 1)..].Trim('\r', ' ');
        return (headers, body);
    }

    static string Header(Dictionary<string, string> headers, string name) => headers.TryGetValue(name, out var value) ? DecodeWords(value) : "";

    // ------------------------------------------------------------ the values

    // "multipart/mixed; boundary=x" -> "multipart/mixed"
    static string Value(string? header) => (header ?? "").Split(';')[0].Trim();

    // A parameter of a header: charset="utf-8" or boundary=x (quotes taken off).
    static string? Param(string? header, string name)
    {
        var match = Regex.Match(header ?? "", $@";\s*{name}\s*=\s*(?:""([^""]*)""|([^;\s]+))", RegexOptions.IgnoreCase);
        return match.Success ? (match.Groups[1].Success ? match.Groups[1].Value : match.Groups[2].Value) : null;
    }

    // The file name of a part: filename*=utf-8''caf%C3%A9.pdf (RFC 2231), filename="=?utf-8?Q?...?=" or a plain one.
    static string? FileName(string? header, string parameter = "filename")
    {
        if (header is null) return null;
        var extended = Regex.Match(header, $@";\s*{parameter}\*\s*=\s*([^']*)'[^']*'([^;]+)", RegexOptions.IgnoreCase);
        if (extended.Success)
        {
            try { return Charset(extended.Groups[1].Value).GetString(Percent(extended.Groups[2].Value.Trim('"'))); } catch { }
        }
        return Param(header, parameter) is { Length: > 0 } plain ? DecodeWords(plain) : null;
    }

    static byte[] Percent(string text)
    {
        var bytes = new List<byte>();
        for (var index = 0; index < text.Length; index++)
            if (text[index] == '%' && index + 2 < text.Length && byte.TryParse(text.AsSpan(index + 1, 2), System.Globalization.NumberStyles.HexNumber, null, out var value)) { bytes.Add(value); index += 2; }
            else bytes.AddRange(System.Text.Encoding.UTF8.GetBytes(text[index].ToString()));
        return [.. bytes];
    }

    static Encoding Charset(string? charset)
    {
        try { return charset is { Length: > 0 } ? System.Text.Encoding.GetEncoding(charset) : System.Text.Encoding.UTF8; }
        catch (ArgumentException) { return System.Text.Encoding.UTF8; }
    }

    // =?utf-8?B?...?= and =?iso-8859-1?Q?...?= in a header; a header written in raw UTF-8 reads as such.
    static string DecodeWords(string value)
    {
        // Bytes above 127 written as they are (no encoded word): most mailers write UTF-8.
        if (value.Any(c => c > 127) && value.All(c => c < 256))
            try { value = new UTF8Encoding(false, true).GetString(Encoding.Latin1.GetBytes(value)); } catch (ArgumentException) { }
        value = Regex.Replace(value, @"(\?=)\s+(=\?)", "$1$2");
        value = Regex.Replace(value, @"=\?([^?]+)\?([BbQq])\?([^?]*)\?=", match =>
        {
            try
            {
                var data = match.Groups[2].Value.ToUpperInvariant() == "B" ? Convert.FromBase64String(match.Groups[3].Value)
                    : QuotedPrintable(match.Groups[3].Value.Replace('_', ' '));
                return Charset(match.Groups[1].Value).GetString(data);
            }
            catch (FormatException) { return match.Value; }
        });
        return value;
    }

    static byte[] Decode(string body, string? transfer)
    {
        switch ((transfer ?? "").Trim().ToLowerInvariant())
        {
            case "base64":
                try { return Convert.FromBase64String(Regex.Replace(body, @"[^A-Za-z0-9+/=]", "")); }
                catch (FormatException) { return []; }
            case "quoted-printable": return QuotedPrintable(body);
            default: return System.Text.Encoding.Latin1.GetBytes(body);
        }
    }

    static byte[] QuotedPrintable(string text)
    {
        text = Regex.Replace(text, @"=\r?\n", "");
        var bytes = new List<byte>(text.Length);
        for (var index = 0; index < text.Length; index++)
            if (text[index] == '=' && index + 2 < text.Length && byte.TryParse(text.AsSpan(index + 1, 2), System.Globalization.NumberStyles.HexNumber, null, out var value)) { bytes.Add(value); index += 2; }
            else bytes.Add((byte)text[index]);
        return [.. bytes];
    }

    static string Extension(string type) => type switch
    {
        "application/pdf" => ".pdf", "text/plain" => ".txt", "text/csv" => ".csv", "application/json" => ".json", "image/png" => ".png",
        "image/jpeg" => ".jpg", "application/zip" => ".zip", _ => ".bin",
    };

    // The text of an HTML body: blocks become lines, tags and scripts go, entities read.
    static string HtmlToText(string html)
    {
        html = Regex.Replace(html, @"<(script|style)\b[^>]*>[\s\S]*?</\1>|<!--[\s\S]*?-->", "", RegexOptions.IgnoreCase);
        html = Regex.Replace(html, @"<br\s*/?>|</(p|div|tr|h[1-6]|table|ul|ol)>", "\n", RegexOptions.IgnoreCase);
        html = Regex.Replace(html, @"<li\b[^>]*>", "\n- ", RegexOptions.IgnoreCase);
        html = Regex.Replace(html, @"<[^>]+>", "");
        return Regex.Replace(System.Net.WebUtility.HtmlDecode(html), @"[ \t]+\n|\n[ \t]+", "\n");
    }
}
