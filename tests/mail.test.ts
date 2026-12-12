import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { decodeWords, fetchedMessages, internalDate, quote, readLines, searchIds, sender } from "@/lib/mail-parse";

describe("mail", () => {
  it("reads lines with literals and keeps partial input", () => {
    const header = "From: Anna <anna@example.com>\r\nSubject: Hi\r\n\r\n";
    const size = Buffer.byteLength(header);
    const raw = Buffer.from(
      `* 2 FETCH (UID 7 INTERNALDATE "12-Dec-2026 14:03:22 +0100" BODY[HEADER.FIELDS (FROM SUBJECT)] {${size}}\r\n${header})\r\na4 OK done\r\n* 3 FE`,
    );
    const { lines, rest } = readLines(raw);
    assert.equal(lines.length, 2);
    assert.equal(lines[0].literals[0].toString(), header);
    assert.equal(lines[1].text, "a4 OK done");
    assert.equal(raw.subarray(rest).toString(), "* 3 FE");

    assert.deepEqual(fetchedMessages(lines), [
      { uid: 7, from: "Anna", subject: "Hi", received: "2026-12-12T13:03:22.000Z" },
    ]);
  });

  it("waits for a literal that has not fully arrived", () => {
    const { lines, rest } = readLines(Buffer.from("* 1 FETCH (UID 1 BODY[] {20}\r\nshort"));
    assert.equal(lines.length, 0);
    assert.equal(rest, 0);
  });

  it("parses search results", () => {
    assert.deepEqual(searchIds([{ text: "* SEARCH 3 10 4", literals: [] }]), [3, 10, 4]);
    assert.deepEqual(searchIds([{ text: "* SEARCH", literals: [] }]), []);
  });

  it("decodes encoded headers and senders", () => {
    assert.equal(decodeWords("=?UTF-8?B?w5xiZXI=?= =?UTF-8?Q?_uns?="), "Über uns");
    assert.equal(decodeWords("=?iso-8859-1?Q?Gr=FC=DFe?="), "Grüße");
    assert.equal(sender('"Marinković, Nenad" <n@example.com>'), "Marinković, Nenad");
    assert.equal(sender("<n@example.com>"), "n@example.com");
    assert.equal(sender("n@example.com"), "n@example.com");
  });

  it("quotes and reads dates", () => {
    assert.equal(quote('a"b\\c'), '"a\\"b\\\\c"');
    assert.equal(internalDate(" 1-Jan-2027 00:00:00 -0500"), "2027-01-01T05:00:00.000Z");
    assert.equal(internalDate("nope"), null);
  });
});
