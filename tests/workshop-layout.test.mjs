import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html = readFileSync(new URL("../workshop.html", import.meta.url), "utf8");
const css = [...html.matchAll(/<style[^>]*>([\\s\\S]*?)<\\/style>/gi)].map(x => x[1]).join("\\n");

test("workshop panel uses the available desktop browser width", () => {
  const wrapper = css.match(/\\.wrap\\s*\\{([^}]+)\\}/)?.[1];
  assert.ok(wrapper, "workshop wrapper CSS exists");
  assert.match(wrapper, /(?:^|;)\\s*width\\s*:\\s*100%\\s*(?:;|$)/);
  assert.match(wrapper, /(?:^|;)\\s*max-width\\s*:\\s*none\\s*(?:;|$)/);
  assert.match(wrapper, /(?:^|;)\\s*min-height\\s*:\\s*100vh\\s*(?:;|$)/);
});

test("desktop layout keeps viewport metadata and mobile spacing", () => {
  assert.match(html, /<meta[^>]+name=["']viewport["'][^>]+width=device-width/i);
  assert.match(css, /@media\\s*\\(max-width\\s*:\\s*520px\\)[\\s\\S]*?\\.wrap\\s*\\{[^}]*padding-top\\s*:\\s*14px/);
  assert.match(css, /padding\\s*:\\s*22px\\s+clamp\\(15px,3vw,48px\\)\\s+70px/);
});
