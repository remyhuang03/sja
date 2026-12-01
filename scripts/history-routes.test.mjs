import assert from "node:assert/strict";
import test from "node:test";
import {
  accountReturnPath,
  historyPath,
  reportPath,
  signInPath,
} from "../lib/history-routes.ts";

test("sign-in returns to the requested local or account report", () => {
  const id = "4113963a-7c44-467d-86b8-e880344121c9";
  for (const source of ["local", "cloud"]) {
    const detail = reportPath(source, id);
    const link = new URL(signInPath(detail), "https://sja.example");
    assert.equal(accountReturnPath(link.searchParams.get("returnTo")), detail);
    assert.equal(accountReturnPath(historyPath(source)), historyPath(source));
  }
});

test("sign-in keeps valid Showcase edit and report selections", () => {
  const id = "4113963a-7c44-467d-86b8-e880344121c9";
  const paths = [
    "/showcase",
    `/showcase?report=${id}`,
    `/showcase/edit/${id}?report=${id}#versions`,
  ];
  for (const path of paths) assert.equal(accountReturnPath(path), path);
});

test("sign-in return targets stay on a history page", () => {
  for (const invalid of [
    ["/history", "//example.net"],
    "https://example.net/",
    "//example.net/",
    "/history/../account",
    "/history/cloud/%2f%2fexample.net",
    "/history/cloud/id?next=https://example.net/",
    "/showcase?report=//example.net",
    "/showcase/edit/..%2f..%2fexample.net",
  ]) {
    assert.equal(accountReturnPath(invalid), historyPath("cloud"));
  }
});
