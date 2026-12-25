/* eslint-env node, jest */
// CI only: runs the real server on sample data (fake Telegram/WhatsApp/AI/storage, in-memory DB) for the screenshot job.
// Copied into the server checkout as tests/screens/serve.test.js. Nothing here touches the live system.
"use strict";
jest.mock("../../lib/whatsapp", () => require("../harness/fake-whatsapp"));
jest.mock("../../lib/ai", () => require("../harness/fake-ai"));
// The sample office's pictures are the site's own files, so their real address works here too.
jest.mock("../../lib/supabase", () => {
  const fake = require("../harness/fake-supabase");
  return { ...fake, photoUrl: (v) => (String(v).startsWith("sample/") ? jest.requireActual("../../lib/supabase").photoUrl(v) : fake.photoUrl(v)) };
});
jest.mock("../../lib/telegram", () => require("../harness/fake-telegram"));

process.env.TELEGRAM_BOT_USERNAME = "sample_bot"; // sign-in codes go to Telegram; without a bot the app offers no way in
process.env.PUBLIC_BASE_URL = `http://${process.env.PHOTO_HOST || "10.0.2.2"}:3999`;
const fs = require("fs");
const H = require("../harness/app");

const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const REVIEW = ["شقة للبيع في هايد بارك 150 متر 3 غرف السعر 8 مليون", "عميل عايز شقة في التجمع لحد 7 مليون\nأحمد 01012345679", "صور من امبارح"];

// Drawn rooms, not real photos: enough to see the gallery, the zoom and the small pictures.
async function drawPhotos(h) {
  const sharp = require("sharp");
  const looks = [["#dfe9e6", "#8fb3a8", "#c9a36a"], ["#efe6da", "#b98f63", "#5f7f8c"], ["#e3e7ef", "#7f8fb0", "#d0a99a"], ["#eceadf", "#9aa37a", "#7a5c46"]];
  const pictures = await Promise.all(looks.map(([wall, sofa, floor], i) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="${wall}"/><rect y="620" width="1200" height="280" fill="${floor}"/><rect x="${120 + i * 40}" y="130" width="330" height="300" fill="#fff"/><rect x="${140 + i * 40}" y="150" width="290" height="260" fill="#a9d3ea"/><rect x="520" y="470" width="520" height="190" rx="36" fill="${sofa}"/><rect x="490" y="560" width="580" height="130" rx="30" fill="${sofa}"/><circle cx="960" cy="230" r="70" fill="#f6d98a"/></svg>`)).jpeg().toBuffer()));
  require("http").createServer((req, res) => { res.setHeader("Content-Type", "image/jpeg"); res.end(pictures[Number(/(\d)\.jpg/.exec(req.url)?.[1]) || 0]); }).listen(3998, "0.0.0.0");
  for (const l of await h.query("SELECT id, agency_id, code FROM listings WHERE code LIKE 'NC-%' AND code <> 'NC-104'")) {
    for (let i = 0; i < 4; i += 1) await h.query("INSERT INTO listing_images (listing_id, agency_id, position, url) VALUES ($1, $2, $3, $4)", [l.id, l.agency_id, i, `http://${process.env.PHOTO_HOST || "10.0.2.2"}:3998/${(i + Number(l.code.slice(-1))) % 4}.jpg`]);
  }
}

// Only for the payment screens: a developer's project with approved plans and rules, a priced unit in it, a resale unit with
// its own numbers, and on each broker's first client two ready offers (one sent) and one waiting for the manager.
async function seedPayment(h) {
  const [Catalogue, PlanRules, Source, PaymentOffers] = ["catalogue", "planRules", "paymentOffersSource", "paymentOffers"].map((f) => require(`../../services/${f}`));
  const ok = (r) => { if (r.error) throw new Error(`payment sample: ${r.error} ${r.field || ""}`); return r; };
  const actor = async (who) => (await h.query("SELECT * FROM brokers WHERE id = $1", [H.BROKERS[who].id]))[0];
  const manager = await actor("manager");
  const year = new Date().getFullYear() + 3;
  const { project } = ok(await Catalogue.saveProject(h.pool, manager, { name: "النيل ريزيدنس", name_en: "Nile Residence", developer_name: "المعمار للتطوير", district: "التجمع الخامس", city: "القاهرة الجديدة", delivery_year: year, delivery_quarter: 2, maintenance_pct: 8 }));
  ok(await PlanRules.saveRules(h.pool, manager, project.id, { min_down_payment_pct: 10, max_years: 8, max_discount_pct: 5, maintenance_pct: 8, maintenance_due: "delivery", frequencies: ["monthly", "quarterly"], fee_label: ["جراج", "وديعة عداد"], fee_amount: [250000, 40000], fee_due: ["contract", "delivery"] }));
  for (const [name, down_payment_pct, years, frequency, discount_pct] of [["10/8", 10, 8, "quarterly", 0], ["20/6", 20, 6, "quarterly", 0], ["30/4", 30, 4, "monthly", 5]]) {
    ok(await Catalogue.savePlan(h.pool, manager, project.id, { name, down_payment_pct, years, frequency, discount_pct, maintenance_pct: 8, maintenance_due: "delivery" }));
  }
  const developerUnit = { property_type: "apartment", listing_type: "sale", bedrooms: 3, compound: "Nile Residence", market: "primary", inventory_type: "primary_unit", feature_keys: ["parking"], payment_frequency: "quarterly" };
  await h.insertListing({ ...developerUnit, code: "PV-201", price_value: 7400000, area_value: 165, down_payment_value: 740000, installment_value: 208125 });
  await h.insertListing({ ...developerUnit, code: "PV-202", price_value: 9200000, area_value: 210, down_payment_value: 920000, installment_value: 258750 });
  ok(await Catalogue.linkUnits(h.pool, manager, project.id, { codes: ["PV-201", "PV-202"] }));
  await h.insertListing({ code: "RS-301", property_type: "apartment", listing_type: "sale", price_value: 5200000, area_value: 140, bedrooms: 3, market: "resale", inventory_type: "resale_unit", down_payment_value: 1600000, remaining_amount: 3600000, installment_value: 225000, payment_frequency: "quarterly", installments_end: day(4 * 365), details: { transfer_fee: 100000, club_fee: 50000 } });

  for (const who of ["broker", "colleague"]) {
    const b = await actor(who);
    const [first] = await h.query("SELECT ref FROM leads WHERE assigned_broker_id = $1 ORDER BY ref LIMIT 1", [b.id]);
    const base = { lead: `L-${String(first.ref).padStart(4, "0")}`, lang: b.preferred_lang, valid_days: 14 };
    const [approved] = ok(await Source.source(h.pool, b, { unit: "PV-201" })).plans;
    const { resale } = ok(await Source.source(h.pool, b, { unit: "RS-301" })).unit;
    const byPlan = { unit: "PV-201", options: [{ key: approved.key, title: approved.name, plan: approved.plan }] };
    const sent = ok(await PaymentOffers.create(h.pool, b, { ...base, ...byPlan })).offer;
    ok(await PaymentOffers.send(h.pool, b, sent.id));
    ok(await PaymentOffers.create(h.pool, b, { ...base, unit: "RS-301", options: [{ resale }] }));
    ok(await PaymentOffers.create(h.pool, b, { ...base, ...byPlan, price: 7000000 })); // below the listed price: waits for approval
  }
}

test("serve sample data", async () => {
  const h = await H.createHarness();
  const [Leads, Requests, Offers, ReviewList] = ["leads", "leadRequests", "leadOffers", "reviewList"].map((f) => require(`../../services/${f}`));
  const WebAuth = require("../../lib/webAuth");
  WebAuth.consumeLoginCode = async (_pool, broker) => broker || null; // any code signs in, sample data only
  // Every role in the same agency; "colleague" is the English broker, "rival" (another agency) has nothing yet.
  for (const [role, n] of [["team_lead", 21], ["data_entry", 22]]) {
    H.BROKERS[role] = { ...H.BROKERS.broker, id: `10000000-0000-0000-0000-0000000000${n}`, phone: `2010000000${n}`, role, name: role === "team_lead" ? "هالة فؤاد" : "ندى سامي" };
    await h.seedBroker(role);
  }
  for (const who of ["owner", "manager"]) await h.seedBroker(who);
  const names = { broker: "كريم عادل", colleague: "Karim Adel", owner: "حسام منير", manager: "ليلى شريف", rival: "Youssef Nabil" };
  for (const [who, name] of Object.entries(names)) await h.query("UPDATE brokers SET name = $2, preferred_lang = $3 WHERE id = $1", [H.BROKERS[who].id, name, ["colleague", "rival"].includes(who) ? "en" : "ar"]);
  // The other agency is a new solo account with nothing in it yet.
  await h.query("UPDATE brokers SET role = 'owner' WHERE id = $1", [H.BROKERS.rival.id]);
  await h.query("UPDATE agencies SET name = 'Youssef Nabil', pilot = false, plan = 'solo', paid_until = now() + interval '90 days' WHERE id = $1", [H.AGENCY_B]);
  await h.query("UPDATE agencies SET name = 'شركة النخبة' WHERE id = $1", [H.AGENCY_A]);
  await h.query("UPDATE brokers SET team_lead_id = $1 WHERE id = ANY($2)", [H.BROKERS.team_lead.id, [H.BROKERS.broker.id, H.BROKERS.colleague.id]]);

  const units = [["NC-101", "apartment", "sale", 6500000, 145, 3], ["NC-102", "apartment", "sale", 7200000, 160, 3], ["NC-103", "duplex", "sale", 14750000, 240, 4], ["NC-104", "studio", "rent", 18000, 55, 1]];
  for (const [code, property_type, listing_type, price_value, area_value, bedrooms] of units) await h.insertListing({ code, property_type, listing_type, price_value, area_value, bedrooms, market: "resale" });
  await drawPhotos(h);

  // The same four clients for the Arabic and the English broker: a late call (with a request and offers), a late showing, a new one, one who came back to an offer.
  const clients = { broker: ["سارة محمود", "محمد عبد الرحمن السيد إبراهيم", "منى حسن", "أحمد سمير"], colleague: ["Sara Mahmoud", "Mohamed Abdelrahman Elsayed", "Mona Hassan", "Ahmed Samir"] };
  const late = (kind, n) => `stage = 'viewing', follow_up_kind = '${kind}', follow_up_status = 'open', next_follow_up_at = now() - interval '${n} days', last_contact_at = now() - interval '${n + 2} days'`;
  const states = [late("call", 2), late("viewing", 1), null, "stage = 'interested', hot_at = now(), last_contact_at = now() - interval '5 days'"];
  for (const [w, who] of Object.keys(clients).entries()) {
    const [broker] = await h.query("SELECT * FROM brokers WHERE id = $1", [H.BROKERS[who].id]);
    for (const [i, name] of clients[who].entries()) {
      const { lead } = await Leads.captureLead(h.pool, broker, { name, phones: `010123456${w}${i}`, kind: "buyer", source: "Facebook", lawfulBasis: "consent" });
      if (states[i]) await h.query(`UPDATE leads SET ${states[i]} WHERE id = $1`, [lead.id]);
      // A showing soon, for the live info outside the app (Dynamic Island, Android countdown).
      if (i === 2) await h.query("INSERT INTO viewings (agency_id, lead_id, broker_id, listing_id, starts_at, place, token_hash, status) SELECT $1, $2, $3, l.id, now() + interval '110 minutes', $4, $5, 'confirmed' FROM listings l WHERE l.code = 'NC-103' AND l.agency_id = $1", [H.AGENCY_A, lead.id, H.BROKERS[who].id, w ? "Hyde Park, gate 2" : "هايد بارك، بوابة 2", `sample-showing-${w}`]);
      if (i) continue;
      await Requests.saveRequest(h.pool, broker, lead.id, { listing_type: "sale", property_types: ["apartment"], property_type: "apartment", compound: "Hyde Park", price_max: 7000000, bedrooms: 3 });
      await Offers.add(h.pool, broker, lead.id, { amount: "6 مليون", unit: "NC-101", deposit: "200000" });
      await Offers.add(h.pool, broker, lead.id, { amount: "6.3 مليون", unit: "NC-101", by: "owner", validUntil: day(2) });
    }
  }
  for (const who of ["broker", "colleague", "data_entry"]) {
    const [b] = await h.query("SELECT * FROM brokers WHERE id = $1", [H.BROKERS[who].id]);
    for (const [i, text] of REVIEW.entries()) await ReviewList.add(h.pool, b, { key: `sample-${who}-${i}`, text, photos: [], join: false });
  }
  if (process.env.ONLY === "payment") await seedPayment(h);
  await require("../../services/sampleOffice").prepare(h.pool); // the office people look around in
  await new Promise((resolve) => require("../../server").createApp({ pool: h.pool }).app.listen(3999, "0.0.0.0", () => { fs.writeFileSync("/tmp/serve.ready", "1"); resolve(); }));
  await new Promise((r) => setTimeout(r, 40 * 60 * 1000)); // the job stops this process when the screenshots are done
}, 45 * 60 * 1000);
