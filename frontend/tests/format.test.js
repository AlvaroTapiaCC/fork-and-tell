import assert from "node:assert/strict";
import { test } from "vitest";

import { flagEmoji, formatCount } from "../src/utils/format.js";

test("formatCount agrees the noun with the count", () => {
  assert.equal(formatCount(0, "seguidor", "seguidores"), "0 seguidores");
  assert.equal(formatCount(1, "seguidor", "seguidores"), "1 seguidor");
  assert.equal(formatCount(3, "respuesta", "respuestas"), "3 respuestas");
});

test("flagEmoji maps a country code to its regional indicators", () => {
  assert.equal(flagEmoji("CL"), "\u{1F1E8}\u{1F1F1}");
  assert.equal(flagEmoji("pe"), "\u{1F1F5}\u{1F1EA}");
});

test("flagEmoji returns nothing for an invalid code", () => {
  assert.equal(flagEmoji(undefined), "");
  assert.equal(flagEmoji("CHL"), "");
  assert.equal(flagEmoji("C1"), "");
});
