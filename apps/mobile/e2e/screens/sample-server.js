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

test("serve sample data", async () => {
  const h = await H.createHarness();
  const WebAuth = require("../../lib/webAuth");
  WebAuth.consumeLoginCode = async (_pool, broker) => broker || null; // any code signs in, sample data only
  await h.seedBroker("owner");
  const units = [
    { title: "شقة 150م في هايد بارك", price_value: 8500000, area_value: 150, bedrooms: 3 },
    { title: "Villa 320m Hyde Park", property_type: "villa", price_value: 27000000, area_value: 320, bedrooms: 5 },
    { title: "ستوديو 55م مفروش للإيجار", property_type: "studio", listing_type: "rent", price_value: 18000, area_value: 55, bedrooms: 1 },
    { title: "دوبلكس 240م بحديقة خاصة وتشطيب كامل وإطلالة على اللاند سكيب", property_type: "duplex", price_value: 14750000, area_value: 240, bedrooms: 4 }
  ];
  for (const [i, u] of units.entries()) await h.insertListing({ code: `HP${101 + i}`, ...u });
  const names = ["أحمد سمير", "Mona Adel", "محمد عبد الرحمن السيد إبراهيم", "Sara K."];
  const stages = ["new", "contacted", "viewing", "negotiation"];
  for (let i = 0; i < names.length; i++) {
    const phone = `+20109876120${i}`;
    await h.pool.query(
      `INSERT INTO leads (agency_id, ref, name, phone_e164, phones, lawful_basis, stage, source, assigned_broker_id)
       VALUES ($1, $2, $3, $4, ARRAY[$4], 'client_request', $5, 'facebook', $6)`,
      [H.AGENCY_A, i + 1, names[i], phone, stages[i], H.BROKERS.broker.id]
    );
  }
  await new Promise((resolve) => require("../../server").createApp({ pool: h.pool }).app.listen(3999, "0.0.0.0", () => { fs.writeFileSync("/tmp/serve.ready", "1"); resolve(); }));
  await new Promise((r) => setTimeout(r, 40 * 60 * 1000)); // the job stops this process when the screenshots are done
}, 45 * 60 * 1000);
