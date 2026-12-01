import assert from "node:assert/strict";
import { test } from "node:test";
import {
  renderShowcaseMarkdown,
  showcaseExcerpt,
} from "../lib/showcase-markdown.ts";

test("renders a project introduction with subordinate headings and safe links", () => {
  const input = [
    "# Window Seat",
    "",
    "- A **train journey** at sunset",
    "- [Play the project](https://scratch.mit.edu/projects/1/)",
    "- [Untrusted URL](javascript:alert(1))",
    "- ![Remote cover](https://example.org/cover.png)",
    "- <iframe src='https://example.org/'>",
  ].join("\n");
  const output = renderShowcaseMarkdown(input);
  assert.match(output, /<h2>Window Seat<\/h2>/);
  assert.match(output, /<strong>train journey<\/strong>/);
  assert.match(output, /href="https:\/\/scratch\.mit\.edu\/projects\/1\/"/);
  assert.doesNotMatch(output, /<img\b|<iframe\b|href="javascript:/);
  assert.doesNotMatch(output, /https:\/\/example\.org\/cover\.png/);
  assert.match(output, />Remote cover</);
  assert.equal(
    showcaseExcerpt(
      "Welcome to **Window Seat**.\n\n[Play](https://example.org/)",
    ),
    "Welcome to Window Seat. Play",
  );
});
