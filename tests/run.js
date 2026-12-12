// اختبارات الموقع: بتشغّل نسخة تجريبية (من غير Firebase) وتجرب القرعة بكل أوضاعها.
// التشغيل: node tests/run.js   (محتاج Playwright و Chromium)
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os");

const src = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const demo = src.replace(/window\.SS_CONFIG\s*=\s*\{[\s\S]*?\n\};/, "window.SS_CONFIG = { firebase: null };");
if (demo === src) throw new Error("config block not found");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-test-"));
const file = path.join(dir, "index.html");
fs.writeFileSync(file, demo);
const U = "file://" + file;

let fails = 0;
const ok = (cond, label) => { console.log((cond ? "  ✓ " : "  ✗ ") + label); if (!cond) fails++; };
const NAMES = ["ماما", "بابا", "كيرلس", "مينا", "مريم", "جورج", "ساندرا", "أبانوب", "مارينا", "بيتر"];

async function create(p, draft) {
  await p.goto(U); await p.waitForTimeout(250);
  await p.evaluate(d => { localStorage.clear(); localStorage.setItem("ss-draft2", JSON.stringify(d)); }, draft);
  await p.reload(); await p.waitForTimeout(350);
  await p.click("#go"); await p.waitForTimeout(500);
}
async function drawAs(p, url, name, pin) {
  await p.goto(url); await p.waitForTimeout(500);
  await p.locator(".it", { hasText: name }).first().click();
  if (pin) await p.fill("#pin", pin);
  await p.click("#yes"); await p.waitForTimeout(350);
  const got = await p.$$eval(".tagc strong", els => els.map(e => e.textContent));
  const shot = !!(await p.$(".tagc .shot"));
  await p.click("#ok"); await p.waitForTimeout(150);
  return { got, shot };
}
const base = { title: "اختبار", names: NAMES, theme: "pine", budget: "٥٠٠", date: "", mode: "once", music: false, multi: false, solo: false, pairs: [], fixed: [] };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  p.on("pageerror", e => errs.push(e.message));
  p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });

  console.log("1) لينك واحد + حد يسحب لأكتر من شخص");
  await create(p, { ...base, multi: true, pairs: [["ماما", "بابا"]], fixed: [["مينا", "مريم"]] });
  const link = await p.inputValue("#lnk");
  const res = {};
  for (const n of NAMES) res[n] = (await drawAs(p, link, n)).got[0];
  ok(NAMES.every(n => res[n] && res[n] !== n), "محدش طلع لنفسه");
  ok(new Set(Object.values(res)).size === NAMES.length, "كل واحد طلع لشخص مختلف");
  ok(res["ماما"] !== "بابا" && res["بابا"] !== "ماما", "ماما وبابا ميطلعوش لبعض");
  ok(res["مينا"] === "مريم", "مينا طلعله مريم (محدد مسبقاً)");
  const exp = await p.evaluate(() => JSON.parse(localStorage.getItem("ss-games"))[0].exp);
  ok(exp && Math.abs(exp - (Date.now() + 90 * 864e5)) < 2 * 864e5, "تاريخ المسح بعد ٣ شهور");

  console.log("2) رسالة التأكيد وتنبيه السكرين شوت");
  await create(p, { ...base });
  const link2 = await p.inputValue("#lnk");
  await p.goto(link2); await p.waitForTimeout(500);
  await p.locator(".it").first().click();
  ok(!!(await p.$(".sheet .warnS")), "رسالة \"لو مش انت\" ظاهرة");
  await p.click("#no");
  const r2 = await drawAs(p, link2, "جورج");
  ok(r2.shot, "تنبيه السكرين شوت ظاهر في وضع مرة واحدة");
  ok((await p.locator(".it:not(:disabled)").count()) === 0, "بعد السحب الموبايل اتقفل");
  await p.goto(U); await p.waitForTimeout(300);
  ok(/تتمسح/.test(await p.textContent("#games")), "تاريخ المسح ظاهر في قرعاتك");

  console.log("3) أكتر من مرة بالكود");
  await create(p, { ...base, mode: "again", date: "2026-12-25" });
  const link3 = await p.inputValue("#lnk");
  const a = await drawAs(p, link3, "ساندرا", "1234");
  ok(!a.shot, "مفيش تنبيه سكرين شوت في وضع أكتر من مرة");
  await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("ss-res2-") || k.startsWith("ss-mine-")).forEach(k => localStorage.removeItem(k)));
  await p.goto(link3); await p.waitForTimeout(400);
  await p.locator(".it", { hasText: "ساندرا" }).click(); await p.fill("#pin", "9999"); await p.click("#yes"); await p.waitForTimeout(250);
  ok(/غلط/.test(await p.textContent("#serr")), "الكود الغلط اترفض");
  await p.fill("#pin", "1234"); await p.click("#yes"); await p.waitForTimeout(300);
  ok((await p.textContent(".tagc strong")) === a.got[0], "الكود الصح فتح نفس النتيجة");
  const exp3 = await p.evaluate(() => JSON.parse(localStorage.getItem("ss-games"))[0].exp);
  ok(new Date(exp3).toISOString().slice(0, 10) === "2027-01-24", "تاريخ المسح بعد الحفلة بشهر");

  console.log("4) لينك لكل شخص");
  await create(p, { ...base, solo: true, names: NAMES.slice(0, 5) });
  ok((await p.locator(".snd li").count()) === 5, "صفحة الإرسال فيها ٥ أسامي");
  await p.fill('.snd li[data-i="0"] input', "01012345678");
  ok((await p.getAttribute('.snd li[data-i="0"] a', "href")).startsWith("https://wa.me/201012345678?text="), "رقم مصري اتحول لرقم واتساب دولي");
  await p.fill('.snd li[data-i="1"] input', "x@example.com");
  ok((await p.getAttribute('.snd li[data-i="1"] a', "href")).startsWith("mailto:"), "الإيميل بيفتح تطبيق الإيميل");
  const rec = await p.evaluate(() => JSON.parse(localStorage.getItem("ss-games"))[0]);
  const base0 = U + "#";
  const soloUrl = i => base0 + rec.gid + "." + rec.links[i] + "." + i;
  await p.goto(soloUrl(2)); await p.waitForTimeout(500);
  ok((await p.locator(".it").count()) === 1, "اللينك الخاص بيظهر اسم واحد بس");
  ok((await p.textContent(".it .lb")) === rec.names[2], "والاسم ده صاحب اللينك");
  await p.locator(".it").click(); await p.click("#yes"); await p.waitForTimeout(350);
  const g2 = await p.textContent(".tagc strong");
  ok(g2 && g2 !== rec.names[2] && rec.names.includes(g2), "النتيجة اسم تاني من المشاركين");
  await p.click("#ok");
  // حد غيّر الرقم في آخر لينكه علشان يوصل لاسم حد تاني
  await p.goto(base0 + rec.gid + "." + rec.links[2] + ".3"); await p.waitForTimeout(500);
  await p.locator(".it").click(); await p.click("#yes"); await p.waitForTimeout(350);
  ok(!(await p.$(".tagc strong")), "تغيير الرقم في اللينك مابيفتحش اسم حد تاني");
  await p.goto(U + "#" + rec.gid + "." + rec.links[0]); await p.waitForTimeout(500);
  ok(/مش مظبوط/.test(await p.textContent("#app")), "لينك الجروب مايشتغلش مع قرعة لينك لكل شخص");
  await p.goto(U); await p.waitForTimeout(300);
  await p.click("#games [data-sp]"); await p.waitForTimeout(400);
  ok(/سحب ✓/.test(await p.textContent('.snd li[data-i="2"]')), "المنظم شايف إن الشخص سحب");

  const real = errs.filter(e => !/denied/.test(e));
  ok(real.length === 0, "مفيش أخطاء في الصفحة" + (real.length ? ": " + real.join(" | ") : ""));
  await b.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(fails ? `\n${fails} اختبار فشل` : "\nكل الاختبارات نجحت");
  process.exit(fails ? 1 : 0);
})();
