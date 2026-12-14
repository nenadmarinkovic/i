import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cleanUrl, flattenBookmarks } from "@/lib/bookmark-parse";

const tree = [
  {
    title: "",
    children: [
      {
        title: "Bookmarks bar",
        children: [
          { title: "GitHub", url: "https://github.com/" },
          {
            title: "Work",
            children: [
              { title: "Ops", url: "https://ops.example.com" },
              {
                title: "Deep",
                children: [
                  { title: "", url: "https://www.deep.example.com/a" },
                ],
              },
            ],
          },
          { title: "Script", url: "javascript:alert(1)" },
        ],
      },
      {
        title: "Other bookmarks",
        children: [{ title: "Again", url: "https://github.com/" }],
      },
    ],
  },
];

describe("flattenBookmarks", () => {
  it("uses folder paths as categories and the root name for loose bookmarks", () => {
    assert.deepEqual(flattenBookmarks(tree), [
      {
        title: "GitHub",
        url: "https://github.com/",
        category: "Bookmarks bar",
      },
      { title: "Ops", url: "https://ops.example.com/", category: "Work" },
      {
        title: "deep.example.com",
        url: "https://www.deep.example.com/a",
        category: "Work / Deep",
      },
    ]);
  });

  it("ignores junk input", () => {
    assert.deepEqual(flattenBookmarks(null), []);
    assert.deepEqual(flattenBookmarks([{ title: 3, children: "x" }]), []);
  });
});

describe("cleanUrl", () => {
  it("adds https and rejects other schemes", () => {
    assert.equal(cleanUrl("example.com"), "https://example.com/");
    assert.equal(cleanUrl("http://a.b/c"), "http://a.b/c");
    assert.equal(cleanUrl("javascript:alert(1)"), null);
    assert.equal(cleanUrl("  "), null);
  });
});
