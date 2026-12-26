// Browser regression checks for data loss in the workshop forms. The API is mocked, all data is synthetic.
// Run: node tests/form-safety.browser.mjs   (needs the "playwright" package and Chromium)
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = new URL("..", import.meta.url);
const UI = "https://nova.test/"; // secure origin, as in production

const browser = await chromium.launch();
const failures = [];

async function open({ file = "workshop.html" } = {}) {
  // narrow viewport: every section is on one page, with or without the desktop menu
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const state = { customers: [{ id: "c1", name: "Old Shop Customer", phone: "" }], posts: [], gates: {}, expired: false, errors: [] };
  page.on("pageerror", (e) => state.errors.push(e.message));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "nova.test") {
      const name = url.pathname.slice(1);
      return route.fulfill({ body: readFileSync(new URL(name, root)), contentType: name.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" });
    }
    if (!url.pathname.startsWith("/api/")) return route.abort();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    const reply = (body, status = 200) => route.fulfill({ status, headers, contentType: "application/json", body: JSON.stringify(body) });
    if (route.request().method() === "OPTIONS") return reply({});
    const mode = url.searchParams.get("mode");
    const key = mode || url.pathname.replace("/api/workshop/", "") + ":" + route.request().method();
    if (state.gates[key]) await state.gates[key];
    if (state.expired && url.pathname !== "/api/workshop/login") return reply({ error: "expired" }, 401);
    if (mode === "makes") return reply({ items: [{ make: "Test Maker" }] });
    if (mode === "models") return reply({ items: [{ make: "Test Maker", model: "M1" }] });
    if (mode === "specs") return reply({ items: [{ id: "s1", engine_oil_viscosity: "5W-30", transmission: "Manual" }] });
    if (route.request().method() === "POST") state.posts.push({ path: url.pathname, body: route.request().postDataJSON() });
    if (url.pathname.endsWith("/login")) return reply({ token: "t" });
    if (url.pathname.endsWith("/me")) return reply({ workshop: { name: "Shop" } });
    if (url.pathname.endsWith("/dashboard")) return reply({ summary: { service_records: 0, customers: 1, inventory_items: 0, low_stock: 0 } });
    if (url.pathname.endsWith("/customers")) return reply({ customers: state.customers });
    if (url.pathname.endsWith("/finance")) return reply({ finance: {} });
    return reply({ records: [], items: [], expenses: [], invoices: [], suppliers: [], purchases: [], movements: [] });
  });
  await page.goto(UI + file);
  await page.fill("#username", "u");
  await page.fill("#password", "password-123");
  await page.click("#loginBtn");
  await page.waitForSelector("#loginCard", { state: "hidden" });
  if (file === "workshop.html") await page.waitForSelector('#invoiceCustomer option[value="c1"]', { state: "attached" });
  const hold = (key) => {
    let release;
    state.gates[key] = new Promise((r) => { release = r; });
    return () => { delete state.gates[key]; release(); };
  };
  return { page, state, hold, context };
}

const pickModel = async (page) => {
  await page.fill("#vehicleMake", "Test Maker");
  await page.press("#vehicleMake", "Tab");
  await page.waitForSelector('#vehicleModel option[value="M1"]', { state: "attached" });
};
const settle = (page) => page.waitForTimeout(500);

async function check(name, run, options) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  const env = await open(options);
  try {
    await run(env);
    assert.deepEqual(env.state.errors, []);
    console.log("PASS", name);
  } catch (error) {
    failures.push(name);
    console.log("FAIL", name, "-", error.message.replace(/\s+/g, " ").slice(0, 300));
  } finally {
    await env.context.close();
  }
}

await check("a late catalog answer keeps what the technician typed", async ({ page, hold }) => {
  await pickModel(page);
  const release = hold("specs");
  await page.selectOption("#vehicleModel", "M1");
  await page.fill("#oilViscosity", "20W-50");
  await page.selectOption("#vehicleTransmission", "CVT");
  release();
  await settle(page);
  assert.equal(await page.inputValue("#oilViscosity"), "20W-50");
  assert.equal(await page.inputValue("#vehicleTransmission"), "CVT");
});

await check("choosing the transmission keeps hand-typed gearbox values", async ({ page }) => {
  await page.fill("#gearViscosity", "75W-90");
  await page.fill("#gearProduct", "ATF");
  await page.selectOption("#vehicleTransmission", "CVT");
  assert.equal(await page.inputValue("#gearViscosity"), "75W-90");
  assert.equal(await page.inputValue("#gearProduct"), "ATF");
});

await check("an untouched form still receives the verified spec", async ({ page }) => {
  await pickModel(page);
  await page.selectOption("#vehicleModel", "M1");
  await settle(page);
  assert.equal(await page.inputValue("#oilViscosity"), "5W-30");
});

await check("the service form is locked while its save is in flight", async ({ page, hold, state }) => {
  await page.fill("#vehicleMake", "First");
  await page.check("#vehicleModelIsManual");
  await page.fill("#vehicleModelManual", "Model");
  const release = hold("service-records:POST");
  await page.click("#serviceSaveBtn");
  assert.equal(await page.$eval("#serviceForm", (f) => f.inert), true);
  await page.focus("#vehiclePlate").catch(() => {});
  await page.keyboard.type("99");
  assert.equal(await page.inputValue("#vehiclePlate"), "");
  release();
  await settle(page);
  assert.equal(await page.$eval("#serviceForm", (f) => f.inert), false);
  assert.equal(state.posts.find((p) => p.path.endsWith("/service-records")).body.vehicle_make, "First");
});

await check("saving an expense keeps the customer chosen in other forms", async ({ page }) => {
  await page.selectOption("#invoiceCustomer", "c1");
  await page.selectOption("#serviceCustomerSelect", "c1");
  await page.fill("#expenseTitle", "Rent");
  await page.fill("#expenseAmount", "5000");
  await page.click("#expenseSaveBtn");
  await settle(page);
  assert.equal(await page.inputValue("#invoiceCustomer"), "c1");
  assert.equal(await page.inputValue("#serviceCustomerSelect"), "c1");
});

await check("changing the maker in manual mode drops the old model list", async ({ page }) => {
  await pickModel(page);
  await page.check("#vehicleModelIsManual");
  await page.fill("#vehicleMake", "");
  await page.uncheck("#vehicleModelIsManual");
  assert.equal(await page.locator('#vehicleModel option[value="M1"]').count(), 0);
});

await check("choosing a model keeps values typed before it", async ({ page }) => {
  await page.fill("#oilViscosity", "20W-50");
  await pickModel(page);
  await page.selectOption("#vehicleModel", "M1");
  await settle(page);
  assert.equal(await page.inputValue("#oilViscosity"), "20W-50");
  assert.equal(await page.inputValue("#vehicleTransmission"), "Manual");
  assert.equal(await page.inputValue("#vehicleCatalogId"), "");
});

await check("a variant picked by hand replaces typed values", async ({ page }) => {
  await page.fill("#oilViscosity", "20W-50");
  await pickModel(page);
  await page.selectOption("#vehicleModel", "M1");
  await settle(page);
  await page.selectOption("#vehicleSpecVariant", "0");
  assert.equal(await page.inputValue("#oilViscosity"), "5W-30");
  assert.equal(await page.inputValue("#vehicleCatalogId"), "s1");
});

await check("typed values do not carry over to the next car", async ({ page }) => {
  await page.fill("#vehicleMake", "First");
  await page.check("#vehicleModelIsManual");
  await page.fill("#vehicleModelManual", "Model");
  await page.fill("#oilViscosity", "20W-50");
  await page.click("#serviceSaveBtn");
  await settle(page);
  assert.equal(await page.inputValue("#oilViscosity"), "");
  await pickModel(page);
  await page.selectOption("#vehicleModel", "M1");
  await settle(page);
  assert.equal(await page.inputValue("#oilViscosity"), "5W-30");
});

await check("an inventory form is locked while its save is in flight", async ({ page, hold, state }) => {
  await page.fill('#supplierForm input[required]', "First Supplier");
  const release = hold("suppliers:POST");
  await page.click("#supplierSaveBtn");
  assert.equal(await page.$eval("#supplierForm", (f) => f.inert), true);
  release();
  await settle(page);
  assert.equal(await page.$eval("#supplierForm", (f) => f.inert), false);
  assert.ok(state.posts.some((p) => p.path.endsWith("/suppliers")));
}, { file: "inventory.html" });

for (const file of ["workshop.html", "inventory.html"]) {
  await check(`logout leaves nothing of the old account on ${file}`, async ({ page }) => {
    await page.$$eval("input[type=text], input:not([type])", (els) => { for (const el of els) el.value = "old-account-text"; });
    await Promise.all([page.waitForEvent("load"), page.click("#logoutBtn")]);
    await page.waitForSelector("#loginCard", { state: "visible" });
    assert.match(await page.textContent("#loginMessage"), /خارج شدی/);
    const left = await page.evaluate(() => [...document.querySelectorAll("input, article")].filter((el) => /old-account-text|Old Shop Customer/.test(el.value || el.textContent)).length);
    assert.equal(left, 0);
  }, { file });
}

await check("changing the password signs the workshop out", async ({ page, state }) => {
  await page.click("details.profile-edit summary");
  await page.fill("#currentPassword", "password-123");
  await page.fill("#newPassword", "another-password-1");
  await page.fill("#repeatPassword", "another-password-2");
  await page.click("#passwordBtn");
  assert.equal(state.posts.filter((p) => p.path.endsWith("/password")).length, 0);
  await page.fill("#repeatPassword", "another-password-1");
  await Promise.all([page.waitForEvent("load"), page.click("#passwordBtn")]);
  await page.waitForSelector("#loginCard", { state: "visible" });
  assert.match(await page.textContent("#loginMessage"), /رمز تغییر کرد/);
  assert.equal(await page.evaluate(() => localStorage.getItem("nova_workshop_session")), null);
});

await check("an expired session returns to a clean login page", async ({ page, state }) => {
  state.expired = true;
  await page.fill("#expenseTitle", "Rent");
  await page.fill("#expenseAmount", "5000");
  await Promise.all([page.waitForEvent("load"), page.click("#expenseSaveBtn")]);
  await page.waitForSelector("#loginCard", { state: "visible" });
  assert.match(await page.textContent("#loginMessage"), /منقضی/);
  assert.equal(await page.evaluate(() => localStorage.getItem("nova_workshop_session")), null);
});

await browser.close();
if (failures.length) process.exit(1);
