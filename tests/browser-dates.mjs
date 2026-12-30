// Real-browser check of the Jalali date fields. Not part of CI (needs Chromium).
// Run: node tests/browser-dates.mjs   (needs the `playwright` package with Chromium)
// The API is mocked; the test asserts what the page would send, so ISO stays the wire format.
import {createServer} from "node:http";
import {readFileSync, existsSync} from "node:fs";
import {extname, join, dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
const {chromium} = createRequire(import.meta.url)("playwright");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const types = {".html": "text/html; charset=utf-8", ".js": "text/javascript"};
const server = createServer((req, res) => {
  const path = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!existsSync(path) || !path.startsWith(root)) { res.writeHead(404).end(); return; }
  res.writeHead(200, {"content-type": types[extname(path)] || "text/plain"}).end(readFileSync(path));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;

let failures = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : "  " + detail)); if (!ok) failures++; };

const SHOP = {id: "w1", name: "Test", username: "t", city: "X", phone: "", plan: "pro", trial_expires_at: null};
const INVOICE = {id: "i1", invoice_no: "INV-1", customer_id: null, status: "issued", invoice_date: "2026-12-18", total_toman: 1000, paid_toman: 0, customer_name: null};
async function mockApi(page, sent) {
  await page.route("**/fonts.*/**", r => r.abort());
  await page.route("https://nova-platform-api.arash-tavakoli-arta-ba3.workers.dev/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname, method = req.method();
    const json = (data, status = 200) => route.fulfill({status, contentType: "application/json", headers: {"access-control-allow-origin": "*"}, body: JSON.stringify(data)});
    if (method === "OPTIONS") return route.fulfill({status: 204, headers: {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}});
    if (method === "POST") sent.push({path, body: JSON.parse(req.postData() || "{}")});
    const table = {
      "/api/workshop/me": {ok: true, workshop: SHOP}, "/api/workshop/dashboard": {summary: {service_records: 0, customers: 0, inventory_items: 0, low_stock: 0}},
      "/api/workshop/service-records": {records: [{id: "r1", customer_id: null, customer_name: "c", vehicle_make: "M", vehicle_model: "X", service_date: "2026-12-18"}]},
      "/api/workshop/customers": {customers: []}, "/api/workshop/inventory": {items: []}, "/api/workshop/suppliers": {suppliers: []},
      "/api/workshop/expenses": {expenses: [{id: "e1", title: "rent", amount_toman: 5, expense_date: "2026-03-21", category: "other"}]},
      "/api/workshop/invoices": {invoices: [INVOICE]},
      "/api/workshop/finance": {finance: {sales_toman: 0, received_toman: 0, receivables_toman: 0, expenses_toman: 0, inventory_purchases_toman: 0, gross_profit_toman: 0, net_profit_toman: 0}},
      "/api/workshop/inventory/purchases": {purchases: [{id: "p1", supplier_id: null, supplier_name_snapshot: "s", document_no: "", purchase_date: "2025-03-20", total_toman: 10, paid_toman: 0, payment_method: "cash", movement_id: null}]},
      "/api/workshop/inventory/movements": {movements: [{id: "m1", item_id: "a", item_name: "oil", movement_type: "purchase", quantity: 1, unit_cost_toman: 1, movement_date: "2024-03-20"}]}
    };
    if (method === "POST") return json({ok: true, invoice: {invoice_no: "INV-2", receivable_toman: 0}, remaining_toman: 0, record_id: "r2"}, 201);
    return json(table[path] ?? {ok: true});
  });
}

const browser = await chromium.launch();
const context = await browser.newContext({locale: "fa-IR", timezoneId: "Asia/Tehran"});
await context.addInitScript(() => localStorage.setItem("nova_workshop_session", "x".repeat(40)));
const page = await context.newPage();
const errors = []; page.on("pageerror", e => errors.push(e.message));
const sent = [];
await mockApi(page, sent);
await page.goto(base + "/workshop.html");
await page.waitForSelector("#profileCard:not(.hidden)", {timeout: 8000});
// Show every panel view at once: this test is about date handling, not navigation.
await page.addStyleTag({content: "#deskMain>[data-view]{display:block!important}"});

const today = await page.evaluate(() => NovaDate.todayJalali());
for (const id of ["invoiceDate", "paymentDate", "expenseDate", "serviceDate"]) {
  const v = await page.inputValue("#" + id);
  check(`${id} defaults to today in Jalali`, v === today, `${v} vs ${today}`);
  check(`${id} is a text input, not a Gregorian picker`, await page.getAttribute("#" + id, "type") === "text");
}
const body = await page.textContent("body");
check("expense list shows Jalali", body.includes("۱۴۰۵/۰۱/۰۱"), "expected ۱۴۰۵/۰۱/۰۱ for 2026-03-21");
check("no raw ISO date left in the lists", !/2026-03-21|2026-12-18/.test(await page.evaluate(() => document.querySelector("#expenseList").innerText + document.querySelector("#serviceHistory").innerText)));

// expense: Jalali (Persian digits) in, ISO out
await page.fill("#expenseTitle", "rent"); await page.fill("#expenseAmount", "1000"); await page.fill("#expenseDate", "۱۴۰۳/۱۲/۳۰");
await page.click("#expenseSaveBtn"); await page.waitForTimeout(400);
const expense = sent.find(x => x.path === "/api/workshop/expenses");
check("expense sends ISO", expense?.body.expense_date === "2025-03-20", JSON.stringify(expense?.body));

// invalid input is refused before any request
const before = sent.length;
await page.fill("#expenseTitle", "x"); await page.fill("#expenseAmount", "5"); await page.fill("#expenseDate", "1404/12/30");
await page.click("#expenseSaveBtn"); await page.waitForTimeout(300);
check("invalid Jalali date (1404 has no 30 Esfand) sends nothing", sent.length === before);
check("an error message is shown", /معتبر/.test(await page.textContent("#expenseMessage")), await page.textContent("#expenseMessage"));

// payment
await page.selectOption("#paymentInvoice", {index: 1}).catch(() => {});
await page.fill("#paymentAmount", "1"); await page.fill("#paymentDate", "1405/09/27");
await page.click("#paymentSaveBtn"); await page.waitForTimeout(400);
const payment = sent.find(x => x.path === "/api/workshop/payments");
check("payment sends ISO", payment?.body.payment_date === "2026-12-18", JSON.stringify(payment?.body));

// invoice
await page.fill("#invoiceDate", "1405-1-1");
await page.fill("#invoiceNote", "n");
await page.locator(".invoice-line .lineTitle").first().fill("work");
await page.locator(".invoice-line .linePrice").first().fill("1000");
await page.click("#invoiceSaveBtn"); await page.waitForTimeout(400);
const invoice = sent.find(x => x.path === "/api/workshop/invoices");
check("invoice sends ISO", invoice?.body.invoice_date === "2026-03-21", JSON.stringify(invoice?.body));
check("no page errors on workshop.html", errors.length === 0, errors.join("|"));

// inventory page
const inv = await context.newPage(); const invSent = []; const invErrors = [];
inv.on("pageerror", e => invErrors.push(e.message)); await mockApi(inv, invSent);
await inv.goto(base + "/inventory.html"); await inv.waitForTimeout(1200);
const invBody = await inv.textContent("body");
check("purchase date shown in Jalali", invBody.includes("۱۴۰۳/۱۲/۳۰"));
check("movement date shown in Jalali", invBody.includes("۱۴۰۳/۰۱/۰۱"));
check("purchase date defaults to Jalali today", await inv.inputValue("#purchaseDate") === today);
check("no page errors on inventory.html", invErrors.length === 0, invErrors.join("|"));

await browser.close(); server.close();
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
