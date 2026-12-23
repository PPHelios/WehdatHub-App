/* eslint-env node, jest */
// CI only: runs the real server on sample data (fake Telegram/WhatsApp/AI/storage, in-memory DB) for the screenshot job.
// Copied into the server checkout as tests/screens/serve.test.js. Nothing here touches the live system.
"use strict";
jest.mock("../../lib/whatsapp", () => require("../harness/fake-whatsapp"));
jest.mock("../../lib/ai", () => require("../harness/fake-ai"));
jest.mock("../../lib/supabase", () => require("../harness/fake-supabase"));
jest.mock("../../lib/telegram", () => require("../harness/fake-telegram"));

const fs = require("fs");
const H = require("../harness/app");

const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const REVIEW = ["شقة للبيع في هايد بارك 150 متر 3 غرف السعر 8 مليون", "عميل عايز شقة في التجمع لحد 7 مليون\nأحمد 01012345679", "صور من امبارح"];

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
  const names = { broker: "كريم عادل", colleague: "Karim Adel", owner: "حسام منير", manager: "ليلى شريف", rival: "يوسف نبيل" };
  for (const [who, name] of Object.entries(names)) await h.query("UPDATE brokers SET name = $2, preferred_lang = $3 WHERE id = $1", [H.BROKERS[who].id, name, who === "colleague" ? "en" : "ar"]);
  await h.query("UPDATE agencies SET name = 'شركة النخبة' WHERE id = $1", [H.AGENCY_A]);
  await h.query("UPDATE brokers SET team_lead_id = $1 WHERE id = ANY($2)", [H.BROKERS.team_lead.id, [H.BROKERS.broker.id, H.BROKERS.colleague.id]]);

  const units = [["NC-101", "apartment", "sale", 6500000, 145, 3], ["NC-102", "apartment", "sale", 7200000, 160, 3], ["NC-103", "duplex", "sale", 14750000, 240, 4], ["NC-104", "studio", "rent", 18000, 55, 1]];
  for (const [code, property_type, listing_type, price_value, area_value, bedrooms] of units) await h.insertListing({ code, property_type, listing_type, price_value, area_value, bedrooms, market: "resale" });

  // The same four clients for the Arabic and the English broker: a late call (with a request and offers), a late showing, a new one, one who came back to an offer.
  const clients = { broker: ["سارة محمود", "محمد عبد الرحمن السيد إبراهيم", "منى حسن", "أحمد سمير"], colleague: ["Sara Mahmoud", "Mohamed Abdelrahman Elsayed", "Mona Hassan", "Ahmed Samir"] };
  const late = (kind, n) => `stage = 'viewing', follow_up_kind = '${kind}', follow_up_status = 'open', next_follow_up_at = now() - interval '${n} days', last_contact_at = now() - interval '${n + 2} days'`;
  const states = [late("call", 2), late("viewing", 1), null, "stage = 'interested', hot_at = now(), last_contact_at = now() - interval '5 days'"];
  for (const [w, who] of Object.keys(clients).entries()) {
    const [broker] = await h.query("SELECT * FROM brokers WHERE id = $1", [H.BROKERS[who].id]);
    for (const [i, name] of clients[who].entries()) {
      const { lead } = await Leads.captureLead(h.pool, broker, { name, phones: `010123456${w}${i}`, kind: "buyer", source: "Facebook", lawfulBasis: "consent" });
      if (states[i]) await h.query(`UPDATE leads SET ${states[i]} WHERE id = $1`, [lead.id]);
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
  await new Promise((resolve) => require("../../server").createApp({ pool: h.pool }).app.listen(3999, "0.0.0.0", () => { fs.writeFileSync("/tmp/serve.ready", "1"); resolve(); }));
  await new Promise((r) => setTimeout(r, 40 * 60 * 1000)); // the job stops this process when the screenshots are done
}, 45 * 60 * 1000);
