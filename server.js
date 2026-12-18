"use strict";
/* Vreise.ru — сервер: сайт, заказы, CRM, рассылка. Только русский язык. */
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const openDb = require("./db.js"), makeEngine = require("./engine.js"), Mail = require("./mails.js"), M = require("./mailer.js"), C = require("./catalog.js"), P = require("./pages.js"), CRM = require("./crmpage.js"), Mask = require("./mask.js"), Resume = require("./resume.js"), Online = require("./online.js"), Receipt = require("./receipt.js"), makeDayCap = require("./daycap.js");
const {env} = M;

const PUB = path.join(__dirname, "public");
const MIME = {".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".pdf": "application/pdf"};
const uuid = () => crypto.randomUUID(), now = () => new Date().toISOString();
const MAX_FILE = 5 * 1024 * 1024;

/* ---------- мелочи ---------- */
const RU = require("./ru.js"), SECM = require("./security.js"), ipOf = SECM.ipOf;
const hits = new Map();
function limited(key, max, ms){
    const t = Date.now(), a = (hits.get(key) || []).filter(x => t - x < ms);
    if(a.length >= max){ hits.set(key, a); return true; }
    a.push(t); hits.set(key, a); return false;
}
setInterval(() => { const t = Date.now(); for(const [k, a] of hits) if(!a.some(x => t - x < 3600e3)) hits.delete(k); }, 600e3).unref();

const send = (res, code, body, type = "text/html; charset=utf-8", extra = {}) => {
    res.writeHead(code, {"Content-Type": type, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", ...(String(type).startsWith("text/html") ? {"Cache-Control": "no-cache"} : {}), ...extra});
    res.end(body);
};
const json = (res, code, obj) => send(res, code, JSON.stringify(obj), "application/json; charset=utf-8", {"Cache-Control": "no-store"});
const redirect = (res, to, code = 302) => { res.writeHead(code, {Location: to}); res.end(); };
function body(req, limit = 9 * 1024 * 1024){
    return new Promise((ok, no) => {
        let n = 0; const ch = [];
        req.on("data", d => { n += d.length; if(n > limit){ no(Object.assign(new Error("слишком большой запрос"), {status: 413})); req.destroy(); } else ch.push(d); });
        req.on("end", () => { try { ok(ch.length ? JSON.parse(Buffer.concat(ch).toString("utf8")) : {}); } catch(e){ no(Object.assign(new Error("неверный формат запроса"), {status: 400})); } });
        req.on("error", no);
    });
}
function rawBody(req, limit){
    return new Promise((ok, no) => {
        let n = 0; const ch = [];
        req.on("data", d => { n += d.length; if(n > limit){ no(Object.assign(new Error("файл слишком большой"), {status: 413})); req.destroy(); } else ch.push(d); });
        req.on("end", () => ok(Buffer.concat(ch)));
        req.on("error", no);
    });
}
const clean = (s, n = 300) => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, n);
const LATIN = /^[A-Za-z][A-Za-z' .-]*$/, PHONE_OK = v => /^\+\d{9,15}$/.test(String(v).replace(/[\s()-]/g, ""));
const ENG = ["Elementary", "Pre-Intermediate", "Intermediate", "Upper-Intermediate", "Advanced"];
const DOC_EXT = /\.(pdf|docx?|rtf|odt|xlsx?|ods|txt|jpe?g|png|webp)$/i, DOC_MAX = 15 * 1024 * 1024, MSG_FILE_MAX = 10 * 1024 * 1024, DOC_TOTAL = 100 * 1024 * 1024, DOC_COUNT = 25;
/* анкета для резюме: проверка и очистка */
function cvDetails(b, first, last){
    const d = b.details && typeof b.details === "object" ? b.details : {}, c = (k, n = 200) => clean(d[k], n);
    if(!LATIN.test(first) || !LATIN.test(last)) return {error: "Имя и фамилию укажите на английском (латиницей), как в паспорте моряка"};
    const o = {linkedin: c("linkedin"), messengers: (Array.isArray(d.messengers) ? d.messengers : []).filter(x => ["WhatsApp", "Telegram", "Viber"].includes(x)),
        location: c("location"), dob: c("dob", 10), english: c("english", 30), minSalary: c("minSalary", 12), school: c("school"), vesselExp: c("vesselExp"), engines: c("engines"),
        eyes: c("eyes", 40), height: c("height", 6), weight: c("weight", 6), overall: c("overall", 12), shoe: c("shoe", 6), nokName: c("nokName", 80), nokRel: c("nokRel", 60), nokPhone: c("nokPhone", 30)};
    const need = {location: "местонахождение", dob: "дату рождения", english: "уровень английского", school: "учебное заведение", vesselExp: "суда, на которых есть опыт", eyes: "цвет глаз", height: "рост",
        weight: "вес", overall: "размер робы", shoe: "размер обуви", nokName: "ближайшего родственника", nokRel: "кем приходится родственник", nokPhone: "телефон родственника"};
    for(const k in need) if(!o[k]) return {error: "Заполните: " + need[k]};
    if(!o.messengers.length) return {error: "Отметьте мессенджеры на номере"};
    if(!ENG.includes(o.english)) return {error: "Выберите уровень английского"};
    const age = (Date.now() - Date.parse(o.dob)) / 31557600e3; if(!(age >= 16 && age <= 80)) return {error: "Проверьте дату рождения"};
    if(!PHONE_OK(b.phone)) return {error: "Телефон укажите с кодом страны, например +7 900 000 00 00"};
    if(!PHONE_OK(o.nokPhone)) return {error: "Телефон родственника укажите с кодом страны"};
    return {d: o};
}

/* полное уведомление владельцу о новом заказе (письмо на OWNER_EMAIL + копия в админ-бот) */

/* письмо владельцу о заявке / об оплате — как на CV-Sender: таблицы «Заказ», «Персональные данные», «Профессиональные», «Детали отправки», «Оплата» */
function ownerOrderHtml(o, head, payRows){
    const J = (s, def) => { try { return JSON.parse(s || "null") || def; } catch(e){ return def; } };
    const sch = J(o.schedule, []), e = Mail.esc;
    const fdt = s => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(String(s)); return m ? `${m[3]}.${m[2]} ${m[4]}` : String(s); };
    const tbl = rows => `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 6px">${rows.filter(r => r && r[1] !== undefined && r[1] !== "").map(r => `<tr><td style="background:#eef3f4;color:#5b727a;padding:10px 12px;width:38%;border-bottom:2px solid #fff;font-size:14px" valign="top">${e(r[0])}</td><td style="background:#f6f9fa;padding:10px 12px;border-bottom:2px solid #fff;font-size:14px" valign="top">${r[2] ? r[1] : e(r[1])}</td></tr>`).join("")}</table>`;
    const h = t => `<h3 style="margin:22px 0 8px;font-size:17px;color:#0A3340">${e(t)}</h3>`;
    const cnt = C.estCount(o), L = o.base && ENGINE ? ENGINE.letterFor(o) : null;
    let H = `<h2 style="margin:0 0 4px;font-size:22px;color:#0A3340">${e(head)}</h2>`;
    H += h("Заказ") + tbl([["Услуга", o.title], ["Номер заказа", "№" + o.num], ["Сумма", Mail.rub(o.price)], ["Дата заказа", (o.created_at ? new Date(o.created_at).toLocaleString("ru-RU", {timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"}) + " (МСК)" : "")]]);
    H += h("Персональные данные") + tbl([["Имя", o.first_name], ["Фамилия", o.last_name], ["Email", `<a href="mailto:${e(o.email)}" style="color:#1a6fd1">${e(o.email)}</a>`, 1], ["Телефон", o.phone]]);
    H += h("Профессиональные данные") + tbl([["Должность", o.position], ["Предпочитаемый вид судов", o.vessel]]);
    if(o.base){
        H += h("Детали отправки") + tbl([["Базы", [C.baseName(o.base), o.extra_base ? C.baseName(o.extra_base) : ""].filter(Boolean).join(" + ") + (cnt ? ` — ${String(cnt).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} адресов` : "")],
            ...sch.map((x, i) => ["Дата отправки " + (i + 1), fdt(x) + " (МСК)"]), ["Тема письма", L.subject], ["Исключить компании", (o.exclude || "").replace(/\s*\n+\s*/g, ", ")]]);
        H += h(Number(o.cover) ? "Письмо: персональное (заказано — пишем в CRM)" : o.letter ? "Письмо клиента" : "Шаблон письма для рассылки (клиент не указал своё — стандартное)")
            + (Number(o.cover) ? "" : `<div style="background:#f6f9fa;border:1px solid #e3ebee;border-radius:10px;padding:14px;white-space:pre-wrap;font-size:14px;line-height:1.5">${e(L.text)}</div>`);
    }
    if(o.cv_name) H += h(o.kind === "cv" ? "Старое резюме" : "Резюме") + `<p style="margin:0;font-size:14px">📎 ${e(o.cv_name)} (${Math.max(1, Math.round((o.cv_b64 || "").length * 0.75 / 1024))} КБ) — скачать в CRM</p>`;
    else if(o.kind === "mailing") H += h("Резюме") + `<p style="margin:0;font-size:14px;color:#a35b00">Резюме не приложено</p>`;
    H += h("Оплата") + tbl(payRows);
    H += `<p style="margin:22px 0 6px"><a href="${e(Mail.siteUrl())}/crm" style="background:#F2B705;color:#1b1500;text-decoration:none;font-weight:bold;padding:13px 24px;border-radius:999px;display:inline-block">Открыть CRM</a></p>
<p style="margin:14px 0 0;font-size:13px;color:#5b727a">«Ответить» на это письмо — ответ уйдёт моряку на <a href="mailto:${e(o.email)}" style="color:#1a6fd1">${e(o.email)}</a>.</p>`;
    return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#eef3f4;font-family:Arial,Helvetica,sans-serif;color:#10262c"><table width="100%" cellpadding="0" cellspacing="0" style="padding:18px 10px"><tr><td align="center"><table width="620" cellpadding="0" cellspacing="0" style="max-width:620px;width:100%;background:#fff;border-radius:14px"><tr><td style="padding:24px 26px">${H}</td></tr></table></td></tr></table></body></html>`;
}
const payBanks = () => [["PAY_BANK", "PAY_CARD"], ["PAY_BANK_2", "PAY_CARD_2"]].map(([b, c], i) => ({name: env(b) || ("Карта " + (i + 1)), has: !!env(c)})).filter(x => x.has);
function ownerOrderText(o){
    const J = (s, def) => { try { return JSON.parse(s || "null") || def; } catch(e){ return def; } };
    const d = J(o.details, {}), sch = J(o.schedule, []), digits = String(o.phone || "").replace(/\D/g, "");
    const fdt = s => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(String(s)); return m ? `${m[3]}.${m[2]}.${m[1]} ${m[4]}` : String(s); };
    const L = [`🆕 Новый заказ №${o.num} · ${Mail.rub(o.price)}`, o.title, "",
        `👤 ${[o.first_name, o.last_name].filter(Boolean).join(" ")}`];
    if(o.position) L.push(`⚓ Должность: ${o.position}`);
    if(o.vessel) L.push(`🚢 Суда: ${o.vessel}`);
    L.push(`📧 ${o.email}`);
    if(o.phone) L.push(`📞 ${o.phone}`);
    if(digits.length >= 9) L.push(`💬 WhatsApp: https://wa.me/${digits}`, `✈️ Telegram: https://t.me/+${digits}`);
    if(o.base){
        const b1 = {name: C.baseName(o.base)}, b2 = o.extra_base ? {name: C.baseName(o.extra_base)} : null;
        L.push("", `📮 Рассылка: ${C.TIMES[Number(o.times) - 1] || o.times} · база «${b1 ? b1.name : o.base}»${b2 ? ` + «${b2.name}»` : ""}`);
        if(sch.length) L.push(`📅 Старт (МСК): ${sch.map(fdt).join("; ")}`);
        L.push(Number(o.cover) ? "💌 Письмо: персональное (заказано, пишем в CRM)" : o.letter ? "💌 Письмо: своё, текст ниже" : "💌 Письмо: стандартное");
        if(o.exclude) L.push(`🚫 Исключить компании: ${o.exclude.replace(/\s*\n+\s*/g, ", ")}`);
    }
    if(o.cv_name) L.push(`📎 ${o.kind === "cv" ? "Старое резюме" : "Резюме"}: ${o.cv_name} (${Math.max(1, Math.round((o.cv_b64 || "").length * 0.75 / 1024))} КБ)`);
    else if(o.kind === "mailing") L.push("📎 Резюме не приложено");
    if(o.kind === "cv"){
        L.push("", "📝 Анкета для резюме:");
        const rows = [["Местонахождение", d.location], ["Дата рождения", d.dob], ["Английский", d.english], ["Желаемая зарплата", d.minSalary], ["Учебное заведение", d.school], ["Опыт на судах", d.vesselExp],
            ["Двигатели", d.engines], ["LinkedIn", d.linkedin], ["Мессенджеры на номере", (d.messengers || []).join(", ")],
            ["Глаза / рост / вес", [d.eyes, d.height && d.height + " см", d.weight && d.weight + " кг"].filter(Boolean).join(" / ")], ["Роба / обувь", [d.overall, d.shoe].filter(Boolean).join(" / ")],
            ["Родственник", [d.nokName, d.nokRel, d.nokPhone].filter(Boolean).join(", ")]];
        for(const [k, v] of rows) if(v) L.push(`• ${k}: ${v}`);
        if(o.comment) L.push("", "💬 О себе и опыте:", o.comment);
    }
    if(o.letter) L.push("", "✉️ Текст письма клиента:", o.letter);
    L.push("", `💳 Оплата: картой в рублях${o.pay_bank ? " — " + o.pay_bank : " — банк (" + payBanks().map(x => x.name).join(" / ") + ") клиент выберет на странице оплаты, при «Я оплатил(а)» пришлём"}`, `🔗 CRM: ${Mail.siteUrl()}/crm`);
    return L.join("\n");
}

/* ---------- CRM: вход по паролю, cookie с подписью ---------- */
const secret = () => env("CRM_SECRET") || env("CRM_PASSWORD") + "|vreise";
const dlSig = id => crypto.createHmac("sha256", secret()).update("dl:" + id).digest("hex").slice(0, 32);
const sign = v => crypto.createHmac("sha256", secret()).update(v).digest("hex");
const cookieOf = req => Object.fromEntries(String(req.headers.cookie || "").split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf("="); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))]; }));
function crmAuthed(req){
    if(!env("CRM_PASSWORD")) return false;
    const [exp, sig] = String(cookieOf(req).vr_crm || "").split(".");
    if(!exp || !sig || Number(exp) < Date.now()) return false;
    const a = Buffer.from(sig), b = Buffer.from(sign(exp));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const passOk = p => { const a = crypto.createHash("sha256").update(String(p)).digest(), b = crypto.createHash("sha256").update(env("CRM_PASSWORD")).digest(); return crypto.timingSafeEqual(a, b); };

/* ---------- CSV базы ---------- */
function csvLine(line, d = ","){
    const out = []; let cur = "", q = false;
    for(let i = 0; i < line.length; i++){
        const ch = line[i];
        if(q){ if(ch === '"'){ if(line[i + 1] === '"'){ cur += '"'; i++; } else q = false; } else cur += ch; }
        else if(ch === '"') q = true; else if(ch === d){ out.push(cur); cur = ""; } else cur += ch;
    }
    out.push(cur); return out.map(x => x.trim());
}
const EMAIL = /^[^\s@,;<>"']+@[^\s@,;<>"']+\.[a-z]{2,}$/i;
function parseBase(text, defaultBase){
    const lines = String(text || "").replace(/^﻿/, "").split(/\r?\n/).filter(l => l.trim());
    if(!lines.length) return [];
    let cols = null, start = 0;
    const l0 = lines[0], d = l0.includes(",") ? "," : l0.includes("\t") ? "\t" : /@[^;]*;/.test(l0) || /^[^@]*;[^@]*$/.test(l0) ? ";" : ",";
    const first = csvLine(l0, d).map(x => x.toLowerCase());
    if(first.includes("email") || first.includes("e-mail")){ cols = first.map(x => x === "e-mail" ? "email" : x); start = 1; }
    const out = [];
    for(const l of lines.slice(start)){
        const f = csvLine(l, d);
        let r;
        if(cols){ r = {}; cols.forEach((c, i) => r[c] = f[i] || ""); }
        else r = {email: f[0], company: f[1] || ""};
        const email = String(r.email || "").trim().toLowerCase(); if(!EMAIL.test(email)) continue;
        const bases = [...new Set(String(r.bases || "").split(/[;,\s]+/).filter(Boolean).concat(defaultBase ? [defaultBase] : []))];
        if(RU.isRu(email, r.country, r.phone || r.tel || r.телефон) && !bases.includes("rossiya")) bases.push("rossiya");   // российские компании (.ru/.su/.рф, страна, телефон +7/8) — всегда и в базу «Россия»
        if(!bases.length) continue;
        out.push({email, company: clean(r.company, 120), country: clean(r.country, 60), fleets: clean(r.fleets, 120), bases: bases.join(";")});
    }
    return out;
}

/* ---------- запуск ---------- */
let ENGINE = null;      // движок доступен и функциям вне основного замыкания (ownerOrderHtml)
(async () => {
    const db = await openDb(), engine = ENGINE = makeEngine(db), q = (s, p) => db.query(s, p), one = (s, p) => db.one(s, p);
    const DAYCAP = makeDayCap({q, env});
    Mail.setLog({
        async add({to, title, btn, url}){
            if(String(url || "").includes("demo-token")) return null;                       // тестовые письма из CRM не пишем
            const m = /\/o\/([A-Za-z0-9_-]{10,80})/.exec(url || ""), ord = m ? await one(`SELECT id, num FROM orders WHERE token = $1`, [m[1]]) : null, id = uuid();
            await q(`INSERT INTO client_mails(id, order_id, num, email, subject, btn, url, sent_at, status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'sent')`, [id, ord ? ord.id : null, ord ? ord.num : null, String(to).toLowerCase(), String(title).slice(0, 300), btn || "", url || "", now()]);
            return id;
        },
        async fail(id, err){ await q(`UPDATE client_mails SET status = 'fail', error = $1 WHERE id = $2`, [String(err || "").slice(0, 300), id]); }
    });
    let counts = null, countsAt = 0;
    const askAssistant = require("./assistant.js")({json, body, limited, ipOf, getCounts: () => getCounts()});
    /* Лимит приёма: не больше ORDERS_PER_DAY (по умолчанию 10) новых заказов в сутки по Москве; отменённые не считаются */
    const ordersLimit = () => { const n = Number(env("ORDERS_PER_DAY")); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };   // 05.12: по умолчанию без лимита заказов в сутки — ограничена только дата старта рассылки (daycap.js)
    const ordersToday = async () => { const msk = 3 * 3600e3, d = new Date(Date.now() + msk), start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - msk).toISOString(); return Number((await one(`SELECT COUNT(*) AS n FROM orders WHERE created_at >= $1 AND status <> 'cancelled'`, [start])).n); };
    const ordersClosed = async () => ordersLimit() > 0 && (await ordersToday().catch(() => 0)) >= ordersLimit();
    const CLOSED_MSG = () => `Мы принимаем не больше ${ordersLimit()} заказов в день, чтобы выполнять каждый внимательно. Приём откроется завтра в 00:00 по Москве.`;
    const getCounts = async () => { if(!counts || Date.now() - countsAt > 300e3){ counts = await engine.baseCounts(); countsAt = Date.now(); } return counts; };
    const SEC = SECM.create({one, q, now, Mail, env, siteUrl: Mail.siteUrl});
    await SEC.rotate().catch(e => console.error("🔐 CRM-ключ:", e.message)); setInterval(() => SEC.rotate().catch(() => {}), 3600e3).unref();
    const byToken = async t => { const o = await one(`SELECT * FROM orders WHERE token = $1`, [clean(t, 80)]); if(!o) SEC.badToken((SEC.als.getStore() || {}).ip); return o; };
    const ORDER_LIST = `id, num, email_ok, start_ok, token, kind, slug, title, base, times, price, status, first_name, last_name, email, phone, position, vessel, created_at, claimed_at, paid_at, done_at, cv_name, res_name, cover, hold`;

    /* ---------- сайт ---------- */
    async function site(req, res, u){
        const p = u.pathname.replace(/\/+$/, "") || "/";
        if(p === "/health") return send(res, 200, "ok", "text/plain");
        let tm = p.match(/^\/t\/o\/([\w-]{20,60})\.gif$/);            // пиксель открытия письма
        if(tm){
            if(!limited("topen:" + ipOf(req), 300, 60e3)) await q(`UPDATE client_mails SET opens = opens + 1, opened_at = COALESCE(opened_at, $1) WHERE id = $2`, [now(), tm[1]]).catch(() => {});
            return send(res, 200, Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64"), "image/gif", {"Cache-Control": "no-store, max-age=0"});
        }
        tm = p.match(/^\/t\/c\/([\w-]{20,60})$/);                         // нажатие кнопки в письме: пишем и ведём на сохранённый адрес
        if(tm){
            const r = await one(`SELECT url FROM client_mails WHERE id = $1`, [tm[1]]).catch(() => null);
            if(r && !limited("tclick:" + ipOf(req), 300, 60e3)) await q(`UPDATE client_mails SET clicks = clicks + 1, clicked_at = COALESCE(clicked_at, $1) WHERE id = $2`, [now(), tm[1]]).catch(() => {});
            return redirect(res, r && r.url && r.url.startsWith(Mail.siteUrl()) ? r.url : Mail.siteUrl() + "/");
        }
        /* файл, присланный клиентом из кабинета: подписанная ссылка для владельца (Telegram/почта), подпись — HMAC от id */
        {
            const dm = p.match(/^\/dl\/([\w-]{10,60})$/);
            if(req.method === "GET" && dm){
                const sig = String(u.searchParams.get("s") || ""), ok = sig.length === 32 && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(dlSig(dm[1])));
                const d = ok ? await one(`SELECT name, b64 FROM order_docs WHERE id = $1`, [dm[1]]) : null;
                if(!d) return json(res, 404, {error: "not found"});
                return send(res, 200, Buffer.from(d.b64, "base64"), M.mimeOf(d.name), {"Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(d.name)}`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex"});
            }
        }
        if(p === "/robots.txt") return send(res, 200, `User-agent: *\nAllow: /\nDisallow: /crm\nDisallow: /dl/\nDisallow: /o/\nDisallow: /payment_in_rub\nDisallow: /api/\nDisallow: /t/\nDisallow: /order\nSitemap: ${Mail.siteUrl()}/sitemap.xml\n`, "text/plain; charset=utf-8");
        if(p === "/sitemap.xml"){
            const s = Mail.siteUrl(), B = require("./blog.js"), last = B.SLUGS.map(x => B.A[x].date).sort().pop();
            const rows = [["/", "weekly", "1.0", last], ["/blog", "weekly", "0.8", last], ...B.SLUGS.map(x => ["/blog/" + x, "monthly", "0.7", B.A[x].date]), ["/policy", "yearly", "0.2", ""], ["/offer", "yearly", "0.2", ""]].concat((await approvedReviews(1).catch(() => [])).length ? [["/reviews", "weekly", "0.5", ""]] : []);
            const urls = rows.map(([x, cf, pr, lm]) => `<url><loc>${s}${x === "/" ? "/" : x}</loc>${lm ? `<lastmod>${lm}</lastmod>` : ""}<changefreq>${cf}</changefreq><priority>${pr}</priority></url>`).join("");
            return send(res, 200, `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, "application/xml; charset=utf-8");
        }
        if(p === "/sw.js") return send(res, 200, fs.readFileSync(path.join(PUB, "sw.js")), "text/javascript; charset=utf-8", {"Cache-Control": "no-cache", "Service-Worker-Allowed": "/"});
        if(p === "/favicon.ico") return send(res, 200, fs.readFileSync(path.join(PUB, "favicon.ico")), "image/x-icon", {"Cache-Control": "public, max-age=86400"});
        if(p.startsWith("/static/")){
            const f = path.normalize(path.join(PUB, p.slice(8)));
            if(!f.startsWith(PUB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(res, 404, "not found", "text/plain");
            return send(res, 200, fs.readFileSync(f), MIME[path.extname(f).toLowerCase()] || "application/octet-stream", {"Cache-Control": "public, max-age=86400"});
        }
        if(p === "/") return send(res, 200, P.home(await getCounts().catch(() => null), await approvedReviews(20).catch(() => [])));
        if(p === "/reviews"){
            const tk = String(u.searchParams.get("o") || ""); let ask = null;                   // ссылка из письма «Оставьте отзыв» (?o=<токен заказа>)
            if(/^[A-Za-z0-9_-]{10,80}$/.test(tk)){
                const o = await byToken(tk);
                if(tk === "demo-token-0000000") ask = {token: tk, state: "form"};              // тестовое письмо из CRM: форма видна, отправка — заглушка (order.js)
                else if(o){ const jb = await q(`SELECT sent FROM jobs WHERE order_id = $1`, [o.id]); ask = {token: o.token, state: (await one(`SELECT id FROM reviews WHERE order_id = $1`, [o.id])) ? "done" : reviewAllowed(o, jb) ? "form" : "na"}; }
            }
            return send(res, 200, P.reviewsPage(await approvedReviews(200).catch(() => []), ask), "text/html; charset=utf-8", ask ? {"Cache-Control": "no-store"} : {});
        }
        if(p === "/order") return send(res, 200, P.orderForm(u.searchParams.get("s") || "", await getCounts().catch(() => null), await ordersClosed() ? CLOSED_MSG() : ""));
        if(p === "/policy" || p === "/offer") return send(res, 200, P.legal(p.slice(1)));
        if(p === "/blog") return send(res, 200, P.blogIndex());
        { const bm = p.match(/^\/blog\/([a-z0-9-]{3,80})$/); if(bm){ const pg = P.blogArticle(bm[1]); return pg ? send(res, 200, pg) : send(res, 404, P.notFound()); } }

        let m = p.match(/^\/o\/([A-Za-z0-9_-]{10,80})\/confirm$/);
        if(m){
            const o = await byToken(m[1]); if(!o) return send(res, 404, P.notFound());
            if(!o.email_ok){ await q(`UPDATE orders SET email_ok = $1 WHERE id = $2`, [now(), o.id]); await engine.note(o.id, "E-mail подтверждён клиентом", "Клиент"); }
            return redirect(res, o.status === "new" ? "/payment_in_rub?o=" + o.token : "/o/" + o.token + (o.base ? "#start" : ""));
        }
        /* /payment_in_rub — адрес страницы оплаты (на него настроены цели конверсии): та же личная страница заказа, пока заказ ждёт оплаты; токен — в ?o= */
        if(p === "/payment_in_rub"){
            const tk = String(u.searchParams.get("o") || ""); if(!/^[A-Za-z0-9_-]{10,80}$/.test(tk)) return redirect(res, "/order");
            const o = await byToken(tk); if(!o) return send(res, 404, P.notFound());
            if(o.status !== "new") return redirect(res, "/o/" + o.token);
            return send(res, 200, await cabinetHtml(o, true), "text/html; charset=utf-8", {"Cache-Control": "no-store"});
        }
        m = p.match(/^\/o\/([A-Za-z0-9_-]{10,80})\/receipt$/);              // квитанция об оплате (PDF) — кнопка в кабинете и в письме «Оплата получена»
        if(m){
            const o = m[1] === "demo-token-0000000" ? {num: 9999, title: "Пример услуги", first_name: "Иван", last_name: "Петров", email: "ivan@example.com", price: 1999, status: "paid", paid_at: now(), created_at: now()} : await byToken(m[1]);
            if(!o) return send(res, 404, P.notFound());
            if(!Receipt.canGet(o)) return send(res, 404, P.notFound());
            const buf = await Receipt.pdf(o); if(!buf) return send(res, 503, "Квитанция временно недоступна, попробуйте через минуту", "text/plain; charset=utf-8");
            return send(res, 200, buf, "application/pdf", {"Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent("Квитанция №" + o.num + ".pdf")}`, "Cache-Control": "no-store"});
        }
        m = p.match(/^\/o\/([A-Za-z0-9_-]{10,80})(\/file)?$/);
        if(m){
            const o = await byToken(m[1]); if(!o) return send(res, 404, P.notFound());
            if(m[2]){
                if(!o.res_b64) return send(res, 404, P.notFound());
                return send(res, 200, Buffer.from(o.res_b64, "base64"), M.mimeOf(o.res_name || "cv.pdf"),
                    {"Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(o.res_name || "cv.pdf")}`, "Cache-Control": "no-store"});
            }
            if(o.status === "new") return redirect(res, "/payment_in_rub?o=" + o.token);                // пока не нажато «Я оплатил(а)» — сначала страница оплаты, кабинет откроется после
            return send(res, 200, await cabinetHtml(o), "text/html; charset=utf-8", {"Cache-Control": "no-store"});
        }
        return send(res, 404, P.notFound());
    }

    /* отзывы: показываем только одобренные владельцем */
    const approvedReviews = (lim = 20) => q(`SELECT name, position, stars, text, created_at FROM reviews WHERE status = 'ok' ORDER BY created_at DESC LIMIT $1`, [lim]);
    const refreshReviews = async () => { try { P.setReviews(Number((await one(`SELECT COUNT(*) AS n FROM reviews WHERE status = 'ok'`)).n)); } catch(e){} };
    const reviewAllowed = (o, jobs) => o.status !== "cancelled" && (o.status === "done" || jobs.some(j => Number(j.sent) > 0) || (o.kind === "cv" && !!o.res_name));
    async function cabinetHtml(o, payOnly = false){
        const jobs = await q(`SELECT * FROM jobs WHERE order_id = $1 ORDER BY m`, [o.id]);
        const msgs = await q(`SELECT at, author, text FROM notes WHERE order_id = $1 AND author IN ('Сообщение клиента', 'Ответ менеджера') ORDER BY at`, [o.id]);
        const sent = (jobs.length ? await q(`SELECT qu.company, qu.email, qu.sent_at FROM queue qu JOIN jobs j ON j.id = qu.job_id WHERE j.order_id = $1 AND qu.status = 'sent' ORDER BY qu.sent_at DESC LIMIT 200`, [o.id]) : []).map(r => ({company: Mask.maskCompany(r.company || ""), email: Mask.maskEmail(r.email), sent_at: r.sent_at}));
        const coverWait = !!(o.base && Number(o.cover) && !o.cover_ok), hasDraft = coverWait && !!String(o.draft_letter || "").trim();   // персональное письмо заказано, но клиент его ещё не подтвердил
        const std = o.base ? {cur: engine.letterFor(hasDraft ? {...o, letter: o.draft_letter, subject: o.draft_subject || ""} : o), def: engine.letterFor({...o, letter: "", subject: ""}), coverWait, hasDraft, attName: (o.kind === "cv" ? o.res_name : o.cv_name) ? engine.attachName(o) : ""} : null;
        const replies = o.base ? await q(`SELECT id, from_email, from_name, subject, text, kind, at FROM replies WHERE order_id = $1 AND kind <> 'bounce' ORDER BY at DESC LIMIT 100`, [o.id]) : [];
        if(replies.length){ const fw = new Set((await q(`SELECT reply_id FROM reply_fwd WHERE order_id = $1`, [o.id])).map(x => x.reply_id)); for(const r of replies) r.fwd = fw.has(r.id); }
        const rv = await one(`SELECT status FROM reviews WHERE order_id = $1`, [o.id]);
        return P.orderPage(o, jobs, sent, msgs, std, replies, rv, !rv && reviewAllowed(o, jobs), payOnly);
    }

    /* ---------- публичные API ---------- */
    async function publicApi(req, res, u){
        const p = u.pathname;
        if(req.method === "GET" && p === "/api/days"){ const S = await DAYCAP.summary("").catch(() => ({full: []})); return json(res, 200, {full: S.full}, {"Cache-Control": "no-store"}); }   // дни без свободных мест
        if(req.method === "POST" && p === "/api/assistant") return askAssistant(req, res);
        if(p === "/api/chat"){                                   // живой чат моряка с менеджером (ответ менеджера — из админ-бота или CRM → «Чаты»)
            const ip = ipOf(req), okSid = x => /^[a-z0-9]{10,24}$/.test(String(x || ""));
            if(req.method === "GET"){
                if(limited("chatget:" + ip, 90, 60e3)) return json(res, 429, {error: "Слишком часто"});
                const sid = u.searchParams.get("sid"), after = String(u.searchParams.get("after") || ""); if(!okSid(sid)) return json(res, 200, {msgs: []});
                const rows = await q(`SELECT id, who, text, at FROM chat_msgs WHERE sid = $1 AND at > $2 ORDER BY at LIMIT 100`, [sid, /^\d{4}-/.test(after) ? after : ""]);
                const inf = await one(`SELECT status FROM chat_info WHERE sid = $1`, [sid]);
                return json(res, 200, {msgs: rows, closed: !!inf && inf.status === "closed"});
            }
            if(req.method === "POST"){
                if(limited("chat:" + ip, 25, 600e3) || limited("chatd:" + ip, 200, 864e5)) return json(res, 429, {error: "Слишком много сообщений — подождите немного"});
                const b = await body(req, 4000), sid = String(b.sid || ""), text = clean(b.text, 1000), name = clean(b.name, 80), email = clean(b.email, 120).toLowerCase();
                if(!okSid(sid)) return json(res, 400, {error: "Обновите страницу"}); if(text.length < 1) return json(res, 400, {error: "Напишите сообщение"});
                if(name.length < 2) return json(res, 400, {error: "Укажите ваше имя"}); if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(res, 400, {error: "Укажите e-mail, например name@mail.ru"});
                const inf = await one(`SELECT status FROM chat_info WHERE sid = $1`, [sid]), reopened = !!inf && inf.status === "closed";
                await q(`DELETE FROM chat_info WHERE sid = $1`, [sid]); await q(`INSERT INTO chat_info(sid, name, email, status, upd) VALUES($1, $2, $3, 'open', $4)`, [sid, name, email, now()]);
                const last = await one(`SELECT at FROM chat_msgs WHERE sid = $1 ORDER BY at DESC LIMIT 1`, [sid]), fresh = reopened || !last || Date.now() - Date.parse(last.at) > 30 * 60e3;
                const id = uuid(), at = now(); await q(`INSERT INTO chat_msgs(id, sid, who, text, at) VALUES($1, $2, 'user', $3, $4)`, [id, sid, text, at]);
                await q(`INSERT INTO chat_contacts(email, name, first_at, last_at, chats, msgs, last_sid) VALUES($1, $2, $3, $3, 1, 1, $4) ON CONFLICT(email) DO UPDATE SET name = excluded.name, last_at = excluded.last_at, msgs = chat_contacts.msgs + 1, chats = chat_contacts.chats + $5, last_sid = excluded.last_sid`, [email, name, at, sid, last ? 0 : 1]).catch(e => console.error("chat_contacts:", e.message));
                const note = `${reopened ? "🔄 Чат открыт снова" : "💬 Чат с сайта"} · ${name} (${email}) · #${sid.slice(0, 8)}\n${text}\n\nОтветить или закрыть чат — кнопками в боте или CRM → «Чаты»`;
                Mail.toBot(note, "chat:" + sid).catch(() => {});
                return json(res, 200, {ok: true, id, at});
            }
        }
        const mr = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/review$/);
        if(req.method === "POST" && mr){
            if(limited("rv:" + ipOf(req), 10, 3600e3)) return json(res, 429, {error: "Слишком много попыток, попробуйте позже"});
            const o = await byToken(mr[1]); if(!o) return json(res, 404, {error: "Заказ не найден"});
            const b = await body(req, 5000), stars = Math.round(Number(b.stars)), text = clean(b.text, 1500);
            if(!(stars >= 1 && stars <= 5)) return json(res, 400, {error: "Поставьте оценку от 1 до 5 звёзд"});
            if(text.length < 10) return json(res, 400, {error: "Напишите хотя бы пару предложений"});
            if(await one(`SELECT id FROM reviews WHERE order_id = $1`, [o.id])) return json(res, 400, {error: "Вы уже оставили отзыв по этому заказу"});
            const jobs = await q(`SELECT sent FROM jobs WHERE order_id = $1`, [o.id]);
            if(!reviewAllowed(o, jobs)) return json(res, 400, {error: "Отзыв можно оставить, когда заказ будет выполнен"});
            const name = [o.first_name, o.last_name ? String(o.last_name)[0] + "." : ""].filter(Boolean).join(" "), pos = String(o.position || "").split(",")[0].trim();
            await q(`INSERT INTO reviews(id, order_id, name, position, stars, text, status, created_at) VALUES($1,$2,$3,$4,$5,$6,'new',$7)`, [uuid(), o.id, name, pos, stars, text, now()]);
            await engine.note(o.id, `Клиент оставил отзыв: ${stars}/5`, "Клиент");
            Mail.owner(`⭐ Новый отзыв ${stars}/5 — заказ №${o.num}\n${text.slice(0, 300)}\nОдобрить: CRM → Отзывы`, o.id);
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && p === "/api/ping"){                           // «кто на сайте»: лёгкий пинг со страниц
            const ip = ipOf(req), b = await body(req, 2000), vid = String(b.v || "");
            if(!/^[a-z0-9]{8,32}$/i.test(vid) || limited("ping:" + ip, 120, 60e3) || limited("pingv:" + vid, 8, 60e3) || crmAuthed(req) || /bot|crawl|spider|slurp|headless|preview|monitor/i.test(String(req.headers["user-agent"] || ""))) return json(res, 200, {ok: true});
            let path = String(b.p || "/").split("?")[0].slice(0, 120); if(!/^\/[A-Za-z0-9\/_.-]{0,110}$/.test(path)) path = "/";
            if(/^\/o\//.test(path)) path = "/o/…";
            const slug = clean(b.s, 80), sv = path === "/order" && slug ? C.bySlug(slug) : null;
            const label = path === "/" ? "Главная" : path === "/order" ? "Форма заказа" + (sv ? ": " + sv.title : "") : path === "/payment_in_rub" ? "💳 Страница оплаты" : path === "/o/…" ? "Личный кабинет заказа" : path === "/blog" ? "Блог"
                : /^\/blog\//.test(path) ? "Статья: " + path.slice(6) : path === "/policy" ? "Политика конфиденциальности" : path === "/offer" ? "Оферта" : path;
            const dev = /Mobi|Android|iPhone|iPad/i.test(String(req.headers["user-agent"] || "")) ? "телефон" : "компьютер";
            const v = Online.ping({vid, path, label, hidden: !!b.h, dev, ref: clean(b.r, 60).replace(/[^\w.\-а-яА-Я]/g, "")});
            if(v){
                const tk = String(b.t || ""), sid = String(b.c || "");
                if(/^[A-Za-z0-9_-]{10,80}$/.test(tk) && !(v.who && v.who.order)){ const o = await one(`SELECT num, first_name, last_name FROM orders WHERE token = $1`, [tk]).catch(() => null); if(o) v.who = {...(v.who || {}), order: o.num, name: [o.first_name, o.last_name].filter(Boolean).join(" ")}; }
                if(/^[a-z0-9]{10,24}$/.test(sid) && Date.now() - v.chatAt > 120e3){ v.chatAt = Date.now(); const c = await one(`SELECT name, email FROM chat_info WHERE sid = $1`, [sid]).catch(() => null); if(c && (c.name || c.email)) v.who = {...(v.who || {}), chatName: c.name || "", email: c.email || ""}; }
            }
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && p === "/api/parse-cv"){                       // автозаполнение анкеты резюме по прикреплённому файлу
            const ip = ipOf(req), day = new Date().toISOString().slice(0, 10);
            if(!String(env("ASSISTANT_API_KEY") || "").trim() || env("PARSE_CV") === "0") return json(res, 503, {error: "Автозаполнение сейчас недоступно — заполните анкету вручную"});
            if(limited("parse:" + ip, 4, 3600e3) || limited("parsed:" + ip, 12, 864e5) || limited("parseall:" + day, Number(env("PARSE_DAILY")) || 150, 864e5)) return json(res, 429, {error: "Много попыток. Заполните анкету вручную или попробуйте позже"});
            const name = clean(decodeURIComponent(String(req.headers["x-name"] || "resume")), 120) || "resume";
            if(!/\.(pdf|docx|xlsx|odt|txt|rtf|jpe?g|png|webp)$/i.test(name)) return json(res, 400, {error: "Для автозаполнения подойдёт PDF, Word (.docx), Excel (.xlsx), фото или скан. Старые форматы .doc и .xls приложите как документ и заполните анкету вручную"});
            const buf = await rawBody(req, 5 * 1024 * 1024); if(!buf.length) return json(res, 400, {error: "Пустой файл"});
            let r; try { r = await Resume.parseForm({file: {name, buf}, positions: P.POSITIONS, vessels: P.VESSELS, english: P.ENGLISH}); }
            catch(e){ console.error("Автозаполнение анкеты:", e.message); return json(res, 502, {error: "Не удалось прочитать файл. Заполните анкету вручную"}); }
            const lat = v => { v = clean(v, 60); return LATIN.test(v) ? v : ""; }, dg = (v, n) => clean(v, n).replace(/[^\d]/g, ""), ph = v => { v = clean(v, 30).replace(/[^\d+\s()-]/g, "").trim(); return PHONE_OK(v) ? v : ""; };
            const arr = (a, list, max) => (Array.isArray(a) ? a : []).filter(x => list.includes(x)).slice(0, max);
            const dob = clean(r.date_of_birth, 10), age = (Date.now() - Date.parse(dob)) / 31557600e3, em = clean(r.email, 120).toLowerCase();
            const f = {first: lat(r.first_name), last: lat(r.last_name), email: EMAIL.test(em) ? em : "", phone: ph(r.phone), position: arr(r.positions, P.POSITIONS, 3), vessel: arr(r.vessel_types, P.VESSELS, 5),
                linkedin: /^https?:\/\/(www\.)?linkedin\.com\//i.test(clean(r.linkedin, 200)) ? clean(r.linkedin, 200) : "", messengers: arr(r.messengers, ["WhatsApp", "Telegram", "Viber"], 3), location: clean(r.location, 120),
                dob: /^\d{4}-\d{2}-\d{2}$/.test(dob) && age >= 16 && age <= 80 ? dob : "", english: P.ENGLISH.includes(r.english_level) ? r.english_level : "", minSalary: dg(r.min_salary_usd, 12), school: clean(r.education, 200),
                vesselExp: clean(r.vessel_experience, 200), engines: clean(r.engines, 200), eyes: clean(r.eye_color, 40), height: dg(r.height_cm, 3), weight: dg(r.weight_kg, 3), overall: clean(r.overall_size, 12), shoe: dg(r.shoe_size, 2),
                nokName: clean(r.next_of_kin_name, 80), nokRel: clean(r.next_of_kin_relation, 60), nokPhone: ph(r.next_of_kin_phone)};
            console.log("🧾 автозаполнение анкеты:", Object.values(f).filter(v => Array.isArray(v) ? v.length : v).length, "полей");
            return json(res, 200, {fields: f});
        }
        /* промокод: проверка кода для e-mail из формы (применяется при оформлении заказа в /api/order) */
        const promoCheck = async (codeRaw, emailRaw) => {
            const code = String(codeRaw || "").trim().toUpperCase().replace(/\s+/g, ""), email = String(emailRaw || "").trim().toLowerCase();
            if(!code) return {error: "Введите промокод"};
            if(!EMAIL.test(email)) return {error: "Сначала укажите ваш e-mail — промокод действует только на e-mail, на который он выдан"};
            const r = await one(`SELECT * FROM promo WHERE code = $1`, [code]);
            if(!r || r.email !== email) return {error: "Промокод не подходит для этого e-mail. Укажите тот e-mail, на который пришёл промокод"};
            if(r.used_at) return {error: "Этот промокод уже использован"};
            return {code, pct: Number(r.pct) || 10};
        };
        if(req.method === "POST" && p === "/api/order"){
            const ip = ipOf(req);
            if(limited("order:" + ip, 6, 3600e3)) return json(res, 429, {error: "Слишком много заказов с вашего адреса. Попробуйте позже или напишите нам в чате на сайте."});
            if(await ordersClosed()) return json(res, 409, {error: "На сегодня приём заказов закрыт. " + CLOSED_MSG()});
            const b = await body(req);
            if(b.hp) return json(res, 200, {url: "/"});                           // ловушка для ботов
            const sv = C.bySlug(clean(b.slug, 80)); if(!sv) return json(res, 400, {error: "Выберите услугу"});
            const email = clean(b.email, 120).toLowerCase(), first = clean(b.first, 60), last = clean(b.last, 60);
            if(!first || !last) return json(res, 400, {error: "Укажите имя и фамилию"});
            if(!EMAIL.test(email)) return json(res, 400, {error: "Укажите корректный e-mail"});
            if(!b.agree) return json(res, 400, {error: "Нужно согласие с офертой и политикой конфиденциальности"});
            let cvName = "", cvB64 = "";
            if(b.file && b.file.b64){
                cvName = clean(b.file.name, 120) || "resume.pdf"; cvB64 = String(b.file.b64).replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
                if(!/^[A-Za-z0-9+/=]+$/.test(cvB64) || Buffer.from(cvB64, "base64").length > MAX_FILE) return json(res, 400, {error: "Файл слишком большой (до 5 МБ) или повреждён"});
                if(!/\.(pdf|docx?|xlsx?|jpe?g|png)$/i.test(cvName)) return json(res, 400, {error: "Допустимы файлы PDF, Word, Excel, JPG или PNG"});
            }
            let details = null, price = sv.price, title = sv.title, base = sv.base || null, times = sv.times || 1, extra = null;
            if(sv.kind === "cv"){
                const v = cvDetails(b, first, last); if(v.error) return json(res, 400, {error: v.error});
                if(!clean(b.position, 160) || !clean(b.vessel, 300)) return json(res, 400, {error: "Выберите должность и вид судов"});
                details = JSON.stringify(v.d);
                if(b.addon && b.addon.base){
                    const ms = C.bySlug(`rassylka-${Number(b.addon.times) || 1}-${clean(b.addon.base, 40)}`); if(!ms) return json(res, 400, {error: "Выберите рассылку"});
                    base = ms.base; times = ms.times; price = sv.price + C.addonPrice(ms.price);
                    title = `${sv.title} + рассылка ${C.TIMES[ms.times - 1]} · ${C.baseOf(ms.base).name} (−${C.discPct()}%)`;
                }
            } else if(b.extra){
                const eb = C.baseOf(clean(b.extra, 40)); if(!eb || eb.key === sv.base) return json(res, 400, {error: "Выберите дополнительную базу"});
                extra = eb.key; price = sv.price + C.extraPrice(C.priceOf(eb, sv.times));
                title = `${sv.title} + «${eb.name}» (доп. база −${C.extraDiscPct()}%)`;
            }
            let schedule = null;
            if(base){                                                              // даты и время рассылок (по Москве): сегодня — до 12:00 МСК и старт не позже 15:00, иначе с завтра; старт 06:00–17:59, по возрастанию
                const arr = Array.isArray(b.schedule) ? b.schedule.slice(0, 3) : [];
                if(arr.length !== Number(times)) return json(res, 400, {error: "Выберите дату и время старта для каждой рассылки"});
                const mskNow = new Date(Date.now() + 3 * 3600e3), today = Date.UTC(mskNow.getUTCFullYear(), mskNow.getUTCMonth(), mskNow.getUTCDate());
                let prevDay = null;
                for(const x of arr){
                    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(x));
                    if(!m) return json(res, 400, {error: "Неверная дата рассылки"});
                    const day = Date.UTC(+m[1], +m[2] - 1, +m[3]), hh = +m[4], mm = +m[5];
                    if(new Date(day).getUTCDate() !== +m[3] || hh < 6 || hh > 17 || mm > 59) return json(res, 400, {error: "Время старта — с 06:00 до 18:00 по Москве"});
                    if(day < today) return json(res, 400, {error: "Эта дата уже прошла — выберите другую"});
                    { const we = engine.weekendCheck(String(x)); if(we) return json(res, 400, {error: we}); }      // только будни (пн–пт)
                    if(day === today){ const e = engine.sameDayCheck(String(x)); if(e) return json(res, 409, {error: e}); }   // сегодня — только до 12:00 МСК, старт не позже 15:00
                    if(prevDay !== null && day - prevDay < 2 * 864e5) return json(res, 400, {error: "Между рассылками должен пройти минимум один день: следующую можно выбрать не раньше, чем через день после предыдущей — так вашу рассылку не примут за спам"});
                    if(day - today > 200 * 864e5) return json(res, 400, {error: "Дата рассылки слишком далеко"});
                    prevDay = day;
                }
                { const dp = await DAYCAP.problem(arr); if(dp) return json(res, 409, {error: dp}); }          // общий дневной лимит приёма
                schedule = JSON.stringify(arr);
            }
            const cover = b.cover ? 1 : 0;
            if(cover){ price += C.coverPrice(); title += " + персональное сопроводительное письмо"; }
            let promoCode = null;
            if(clean(b.promo, 40)){                                               // промокод: скидка на всю сумму заказа, только на e-mail, на который выдан; один раз
                const pr = await promoCheck(b.promo, email); if(pr.error) return json(res, 400, {error: pr.error});
                const stamp = now(); await q(`UPDATE promo SET used_at = $1 WHERE code = $2 AND used_at IS NULL`, [stamp, pr.code]);
                if((await one(`SELECT used_at FROM promo WHERE code = $1`, [pr.code])).used_at !== stamp) return json(res, 400, {error: "Этот промокод уже использован"});
                promoCode = pr.code; price = Math.round(price * (100 - pr.pct) / 100); title += ` (промокод −${pr.pct}%)`;
            }
            const id = uuid(), token = crypto.randomBytes(18).toString("base64url");
            let o;
            for(let k = 0; k < 5 && !o; k++){
                const lastN = Number((await one(`SELECT value FROM meta WHERE key = 'last_num'`))?.value) || 0;          // номер последнего выданного заказа: не повторяется, даже если заказ удалили (автоотмена, CRM)
                const num = Math.max(Number((await one(`SELECT COALESCE(MAX(num), 1000) AS n FROM orders`)).n), lastN, 1000) + 1;
                try {
                    await q(`INSERT INTO orders(id, num, token, kind, slug, title, base, times, price, status, first_name, last_name, email, phone, position, vessel, letter, exclude, comment, cv_name, cv_b64, ip, created_at, details, extra_base, cover, schedule)
                        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'new',$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)`,
                        [id, num, token, sv.kind, sv.slug, title, base, times, price, first, last, email, clean(b.phone, 40), clean(b.position, 160), clean(b.vessel, 300),
                         sv.kind === "mailing" ? clean(b.letter, 4000) : "", base ? clean(b.exclude, 1500) : "", sv.kind === "cv" ? clean(b.comment, 6000) : "", cvName, cvB64, ip, now(), details, extra, cover, schedule]);
                    o = await one(`SELECT * FROM orders WHERE id = $1`, [id]);
                    await q(`DELETE FROM meta WHERE key = 'last_num'`).catch(() => {}); await q(`INSERT INTO meta(key, value) VALUES('last_num', $1)`, [String(num)]).catch(() => {});
                } catch(e){ if(!/unique|duplicate/i.test(e.message)) throw e; }
            }
            if(!o){ if(promoCode) await q(`UPDATE promo SET used_at = NULL WHERE code = $1`, [promoCode]).catch(() => {}); return json(res, 500, {error: "Не удалось создать заказ, попробуйте ещё раз"}); }
            if(promoCode){ await q(`UPDATE orders SET promo = $1 WHERE id = $2`, [promoCode, o.id]); await q(`UPDATE promo SET used_order_id = $1 WHERE code = $2`, [o.id, promoCode]); o.promo = promoCode; await engine.note(o.id, `Применён промокод ${promoCode}`, "Клиент").catch(() => {}); }
            Mail.T.confirm(o).catch(() => {});
            Mail.owner(ownerOrderText(o), o.id, true, ownerOrderHtml(o, "🆕 Новая заявка Vreise.ru", [["Способ оплаты", "💳 Картой в рублях"], ["Банк", "выберет клиент на странице оплаты (" + payBanks().map(x => x.name).join(" / ") + ") — при «Я оплатил(а)» пришлём"], ["К оплате", Mail.rub(o.price)], ["Статус", "ожидает оплаты"]]), o.email, `Заявка №${o.num} — ${o.title} — ${[o.first_name, o.last_name].filter(Boolean).join(" ")}`);                 // единственное уведомление, которое идёт и на почту
            ordersToday().then(n => { if(ordersLimit() > 0 && n === ordersLimit()) Mail.toBot(`🚦 Дневной лимит заказов достигнут (${n}). До полуночи по Москве новые заказы не принимаются.`, "limit"); }).catch(() => {});
            return json(res, 200, {url: "/payment_in_rub?o=" + o.token, id: o.id, token: o.token});
        }
        if(req.method === "POST" && p === "/api/promo"){
            if(limited("promo:" + ipOf(req), 20, 3600e3)) return json(res, 429, {error: "Слишком много попыток. Попробуйте позже"});
            const b = await body(req, 2000), r = await promoCheck(b.code, b.email);
            return r.error ? json(res, 400, {error: r.error}) : json(res, 200, {ok: true, pct: r.pct, code: r.code});
        }
        let m = p.match(/^\/api\/order\/([\w-]{10,60})\/doc$/);
        if(req.method === "POST" && m){
            if(limited("doc:" + ipOf(req), 80, 3600e3)) return json(res, 429, {error: "Слишком много файлов, попробуйте позже"});
            const o = await one(`SELECT id, token, kind, status FROM orders WHERE id = $1`, [m[1]]);
            if(!o || o.kind !== "cv" || o.token !== u.searchParams.get("t") || o.status === "cancelled") return json(res, 404, {error: "Заказ не найден"});
            const name = clean(decodeURIComponent(String(req.headers["x-name"] || "document")), 120) || "document";
            if(!DOC_EXT.test(name)) return json(res, 400, {error: "Этот тип файла не принимаем"});
            const st = await one(`SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS s FROM order_docs WHERE order_id = $1`, [o.id]);
            if(Number(st.n) >= DOC_COUNT) return json(res, 400, {error: "Слишком много файлов"});
            const buf = await rawBody(req, DOC_MAX);
            if(!buf.length) return json(res, 400, {error: "Пустой файл"});
            if(Number(st.s) + buf.length > DOC_TOTAL) return json(res, 400, {error: "Превышен общий размер файлов"});
            await q(`INSERT INTO order_docs(id, order_id, name, size, b64, added_at) VALUES($1,$2,$3,$4,$5,$6)`, [uuid(), o.id, name, buf.length, buf.toString("base64"), now()]);
            return json(res, 200, {ok: true});
        }
        m = p.match(/^\/api\/order\/([\w-]{10,60})\/docs-done$/);
        if(req.method === "POST" && m){
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [m[1]]);
            if(!o || o.token !== u.searchParams.get("t") || limited("docsdone:" + o.id, 3, 3600e3)) return json(res, 200, {ok: true});
            const n = Number((await one(`SELECT COUNT(*) AS n FROM order_docs WHERE order_id = $1`, [o.id])).n);
            if(n){ await engine.note(o.id, `Клиент приложил файлов: ${n}`, "Клиент"); Mail.owner(`📎 К заказу №${o.num} приложено файлов: ${n}\n${Mail.siteUrl()}/crm`); }
            return json(res, 200, {ok: true});
        }
        /* заморозка заказа менеджером (30.11): пока она стоит, клиент ничего не меняет в заказе (только пишет менеджеру) */
        if(req.method === "POST" && (m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/(claim|cover-approve|resume-approve|letter|start|resume|job|job-time|exclude|reply-to)$/))){
            const ho = await one(`SELECT hold FROM orders WHERE token = $1`, [clean(m[1], 80)]);
            if(ho && ho.hold) return json(res, 423, {error: "Заказ приостановлен менеджером — изменения недоступны. Напишите менеджеру в чате."});
        }
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/claim$/);
        if(req.method === "POST" && m){
            if(limited("claim:" + ipOf(req), 20, 3600e3)) return json(res, 429, {error: "Слишком много запросов"});
            const o = await byToken(m[1]); if(!o) return json(res, 404, {error: "Заказ не найден"});
            if(o.status !== "new") return json(res, 200, {ok: true});
            const cb = await body(req, 2000).catch(() => ({})), banks = payBanks(), bank = (banks[Number(cb && cb.bank)] || banks[0] || {}).name || "";
            await q(`UPDATE orders SET status = 'claimed', claimed_at = $1, pay_bank = $2 WHERE id = $3 AND status = 'new'`, [now(), bank, o.id]);
            await engine.note(o.id, "Клиент нажал «Я оплатил(а)»" + (bank ? ` — оплата на ${bank}` : ""), "Клиент");
            if(o.email) Mail.T.claimed(o).catch(() => {});
            { const o2 = {...o, pay_bank: bank}; Mail.owner(`💳 Клиент сообщил об оплате${bank ? " — " + bank : ""}\nЗаказ №${o.num} · ${Mail.rub(o.price)}\n${o.first_name || ""} ${o.last_name || ""} · ${o.email}\nПроверьте карту (${bank || "банк не указан"}) и подтвердите в CRM: ${Mail.siteUrl()}/crm`, o.id, true,
                ownerOrderHtml(o2, "💳 Клиент сообщил об оплате", [["Способ оплаты", "💳 Картой в рублях"], ["Банк (куда перевёл)", `<b style="font-size:16px">${Mail.esc(bank || "не указан")}</b>`, 1], ["К оплате", Mail.rub(o.price)], ["Статус", "клиент нажал «Я оплатил(а)» — проверьте поступление"]]), o.email, `Оплата №${o.num} — ${bank || "банк не указан"} — ${Mail.rub(o.price)} — ${[o.first_name, o.last_name].filter(Boolean).join(" ")}`); }
            return json(res, 200, {ok: true, noCv: o.kind === "mailing" && !o.cv_b64});
        }
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/resend$/);
        if(req.method === "POST" && m){
            if(limited("resend:" + m[1], 3, 3600e3)) return json(res, 429, {error: "Письмо уже отправлено несколько раз — проверьте папку «Спам» или напишите менеджеру."});
            const o = await byToken(m[1]); if(!o) return json(res, 404, {error: "Заказ не найден"});
            if(o.email_ok) return json(res, 200, {ok: true});
            Mail.T.confirm(o).catch(() => {}); return json(res, 200, {ok: true});
        }
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/cover-approve$/);
        if(req.method === "POST" && m){
            const o = await byToken(m[1]); if(!o) return json(res, 404, {error: "Заказ не найден"});
            if(limited("capp:" + m[1], 20, 3600e3)) return json(res, 429, {error: "Слишком много попыток, попробуйте позже"});
            if(!Number(o.cover) || !o.base || !String(o.draft_letter || "").trim()) return json(res, 400, {error: "Письмо ещё не готово"});
            if(o.cover_ok) return json(res, 200, {ok: true});
            const b = await body(req, 40000), text = clean(b.text, 4000) || o.draft_letter, subject = clean(b.subject, 200) || o.draft_subject || "";
            if(text.length < 40) return json(res, 400, {error: "Текст письма слишком короткий"});
            await q(`UPDATE orders SET letter = $1, subject = $2, letter_ok = $3, cover_ok = $3, start_ok = COALESCE(start_ok, $3) WHERE id = $4`, [text, subject, now(), o.id]);
            await engine.note(o.id, "Клиент подтвердил персональное письмо" + (text !== o.draft_letter ? " (с правками)" : ""), "Клиент");
            Mail.owner(`✅ Клиент подтвердил персональное письмо — заказ №${o.num}${text !== o.draft_letter ? " (с правками)" : ""}\nРассылка стартует.`, o.id);
            engine.tick().catch(() => {});
            return json(res, 200, {ok: true});
        }
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/resume-approve$/);
        if(req.method === "POST" && m){
            if(limited("rapp:" + m[1], 20, 3600e3)) return json(res, 429, {error: "Слишком много попыток, попробуйте позже"});
            const o = await byToken(m[1]); if(!o) return json(res, 404, {error: "Заказ не найден"});
            if(o.kind !== "cv" || !o.base || !o.res_name || o.status === "cancelled") return json(res, 400, {error: "Резюме ещё не готово"});
            if(o.res_ok) return json(res, 200, {ok: true});
            await q(`UPDATE orders SET res_ok = $1, start_ok = COALESCE(start_ok, $1) WHERE id = $2`, [now(), o.id]);
            await engine.note(o.id, "Клиент проверил и подтвердил готовое резюме" + (o.email_ok ? "" : " (e-mail ещё не подтверждён — рассылка стартует после подтверждения почты)"), "Клиент");
            Mail.owner(`✅ Клиент подтвердил резюме — заказ №${o.num}\n${o.email_ok ? "Рассылка стартует по выбранным датам." : "⚠️ E-mail клиента ещё не подтверждён — рассылка ждёт."}`, o.id);
            engine.tick().catch(() => {});
            return json(res, 200, {ok: true});
        }
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/letter$/);
        if(req.method === "POST" && m){
            if(limited("letter:" + m[1], 30, 3600e3)) return json(res, 429, {error: "Слишком много изменений, попробуйте позже"});
            const o = await byToken(m[1]); if(!o || !o.base) return json(res, 404, {error: "Заказ не найден"});
            if(o.status === "cancelled") return json(res, 400, {error: "Заказ отменён"});
            const b = await body(req, 40000), std = engine.letterFor({...o, letter: "", subject: ""});
            let subject = clean(b.subject, 200).replace(/[\r\n]+/g, " "), text = String(b.text ?? "").replace(/\r/g, "").trim().slice(0, 4000);
            if(b.reset){ subject = ""; text = ""; }
            else { if(text.length < 20) return json(res, 400, {error: "Письмо слишком короткое — напишите хотя бы пару предложений"}); if(!subject) return json(res, 400, {error: "Укажите тему письма"});
                if(text.replace(/\s+/g, " ") === std.text.replace(/\s+/g, " ")) text = ""; if(subject === std.subject) subject = ""; }
            await q(`UPDATE orders SET letter = $1, subject = $2, letter_ok = $3 WHERE id = $4`, [text, subject, now(), o.id]);
            await engine.note(o.id, b.reset ? "Клиент вернул стандартное письмо" : "Клиент изменил тему и текст письма", "Клиент");
            return json(res, 200, {ok: true});
        }
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/start$/);                                  // клиент нажал «Старт рассылки»: после этого рассылка уйдёт в выбранное им время
        if(req.method === "POST" && m){
            if(limited("start:" + m[1], 20, 3600e3)) return json(res, 429, {error: "Слишком много попыток, попробуйте позже"});
            const o = await byToken(m[1]); if(!o || !o.base) return json(res, 404, {error: "Заказ не найден"});
            if(o.status === "cancelled") return json(res, 400, {error: "Заказ отменён"});
            if(!o.email_ok) return json(res, 400, {error: "Сначала подтвердите e-mail — нажмите кнопку в письме, которое мы отправили"});
            if(o.kind === "mailing" && !o.cv_b64) return json(res, 400, {error: "Сначала прикрепите ваше резюме — без файла рассылка не начнётся"});
            if(o.kind === "cv" && !o.res_ok) return json(res, 400, {error: "Сначала проверьте и подтвердите готовое резюме"});
            if(Number(o.cover) && !o.cover_ok) return json(res, 400, {error: "Сначала подтвердите персональное письмо"});
            if(o.start_ok) return json(res, 200, {ok: true});
            await q(`UPDATE orders SET start_ok = $1 WHERE id = $2`, [now(), o.id]);
            await engine.note(o.id, "Клиент нажал «Старт рассылки»", "Клиент");
            Mail.owner(`🚀 Клиент нажал «Старт рассылки» — заказ №${o.num}\nРассылка уйдёт в выбранное им время (будни 06:00–18:00 МСК), если оплата подтверждена.`, o.id);
            engine.tick().catch(() => {});
            return json(res, 200, {ok: true});
        }
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/resume$/);
        if(req.method === "POST" && m){
            if(limited("resume:" + m[1], 10, 3600e3)) return json(res, 429, {error: "Слишком много замен, попробуйте позже"});
            const o = await byToken(m[1]); if(!o || o.kind !== "mailing") return json(res, 404, {error: "Заказ не найден"});
            if(["cancelled"].includes(o.status)) return json(res, 400, {error: "Заказ отменён"});
            const nm = clean(decodeURIComponent(String(req.headers["x-name"] || "cv.pdf")), 120) || "cv.pdf";
            if(!/\.(pdf|docx?|xlsx?)$/i.test(nm)) return json(res, 400, {error: "Нужен файл PDF, Word или Excel"});
            const buf = await rawBody(req, 5 * 1024 * 1024);
            if(!buf.length) return json(res, 400, {error: "Пустой файл"});
            await q(`UPDATE orders SET cv_name = $1, cv_b64 = $2 WHERE id = $3`, [nm, buf.toString("base64"), o.id]);
            await engine.note(o.id, `Клиент заменил резюме: ${nm}`, "Клиент");
            engine.tick().catch(() => {});
            return json(res, 200, {ok: true});
        }
        /* пауза / продолжение рассылки самим клиентом */
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/job$/);
        if(req.method === "POST" && m){
            if(limited("jobctl:" + m[1], 30, 3600e3)) return json(res, 429, {error: "Слишком много нажатий, попробуйте позже"});
            const o = await byToken(m[1]); if(!o || !o.base) return json(res, 404, {error: "Заказ не найден"});
            if(o.status === "cancelled") return json(res, 400, {error: "Заказ отменён"});
            const b = await body(req, 2000), act = String(b.action || "");
            if(!["pause", "resume", "cancel"].includes(act)) return json(res, 400, {error: "Неизвестное действие"});
            const j = await one(`SELECT * FROM jobs WHERE id = $1 AND order_id = $2`, [String(b.id || ""), o.id]);
            if(!j) return json(res, 404, {error: "Рассылка не найдена"});
            if(act === "pause" && !["wait", "run"].includes(j.status)) return json(res, 400, {error: "Эту рассылку нельзя поставить на паузу"});
            if(act === "resume" && (j.status !== "pause" || j.last_error)) return json(res, 400, {error: "Эту рассылку нельзя продолжить самостоятельно — напишите менеджеру"});
            if(act === "cancel" && !["wait", "run", "pause"].includes(j.status)) return json(res, 400, {error: "Эту рассылку уже нельзя отменить"});
            if(act === "cancel"){
                await engine.jobCtl(j, "stop", "Клиент");
                const left = await one(`SELECT COUNT(*) AS n FROM jobs WHERE order_id = $1 AND status IN ('wait','run','pause')`, [o.id]);
                const sentAll = await one(`SELECT COALESCE(SUM(sent), 0) AS n FROM jobs WHERE order_id = $1`, [o.id]);
                if(Number(left.n) === 0 && o.kind === "mailing"){
                    /* решение владельца 30.11: отмена клиентом = статус «Отменён», менять заказ дальше нельзя; если письма уже уходили — done_at ставим, чтобы CRM считал оплату (возврата нет) */
                    if(Number(sentAll.n) === 0) await q(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [o.id]);
                    else await q(`UPDATE orders SET status = 'cancelled', done_at = $1 WHERE id = $2`, [now(), o.id]);
                }
                Mail.owner(`✖ Клиент отменил рассылку №${j.m}\nЗаказ №${o.num} · ${o.first_name || ""} ${o.last_name || ""} · ${o.email}\nУже отправлено писем: ${j.sent}. Вопрос возврата оплаты — на вашей стороне.\n${Mail.siteUrl()}/crm`, o.id);
                return json(res, 200, {ok: true});
            }
            await engine.jobCtl(j, act, "Клиент");
            Mail.owner(`${act === "pause" ? "⏸ Клиент поставил рассылку на паузу" : "▶️ Клиент продолжил рассылку"}\nЗаказ №${o.num} · рассылка №${j.m} · ${o.email}`, o.id);
            return json(res, 200, {ok: true});
        }
        /* смена времени старта ещё не начавшейся рассылки */
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/job-time$/);
        if(req.method === "POST" && m){
            if(limited("jobtime:" + m[1], 20, 3600e3)) return json(res, 429, {error: "Слишком много изменений, попробуйте позже"});
            const o = await byToken(m[1]); if(!o || !o.base) return json(res, 404, {error: "Заказ не найден"});
            if(o.status === "cancelled") return json(res, 400, {error: "Заказ отменён"});
            const b = await body(req, 1000), j = await one(`SELECT * FROM jobs WHERE id = $1 AND order_id = $2`, [String(b.id || ""), o.id]);
            if(!j) return json(res, 404, {error: "Рассылка не найдена"});
            if(j.started_at || !["wait", "pause"].includes(j.status)) return json(res, 400, {error: "Рассылка уже началась — время менять поздно"});
            try { { const dp = await DAYCAP.problem([String(b.at || "")], o.id); if(dp) return json(res, 409, {error: dp}); }
                const at = await engine.setJobTime(o, j, String(b.at || ""), {client: true}); await engine.note(o.id, `Клиент изменил время старта рассылки №${j.m}: ${String(b.at).replace("T", " ")} МСК`, "Клиент"); return json(res, 200, {ok: true, start_at: at}); }
            catch(e){ return json(res, 400, {error: e.message}); }
        }
        /* список «куда не отправлять» */
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/exclude$/);
        if(req.method === "POST" && m){
            if(limited("excl:" + m[1], 30, 3600e3)) return json(res, 429, {error: "Слишком много изменений, попробуйте позже"});
            const o = await byToken(m[1]); if(!o || !o.base) return json(res, 404, {error: "Заказ не найден"});
            if(o.status === "cancelled") return json(res, 400, {error: "Заказ отменён"});
            const text = clean((await body(req, 5000)).text, 1500);
            await q(`UPDATE orders SET exclude = $1 WHERE id = $2`, [text, o.id]);
            const removed = await engine.applyExclude({...o, exclude: text});
            await engine.note(o.id, `Клиент изменил список «куда не отправлять»${removed ? ` (убрано из очереди адресов: ${removed})` : ""}`, "Клиент");
            return json(res, 200, {ok: true, removed});
        }
        /* пуш-уведомления: открытый ключ, подписка устройства клиента, пересылка письма админу */
        if(p === "/api/push/key" && req.method === "GET") return json(res, 200, {key: await engine.push.publicKey()}, {"Cache-Control": "no-store"});
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/push$/);
        if(req.method === "POST" && m){
            if(limited("push:" + m[1], 30, 3600e3)) return json(res, 429, {error: "Слишком много попыток, попробуйте позже"});
            const o = await byToken(m[1]); if(!o) return json(res, 404, {error: "Заказ не найден"});
            const b = await body(req, 8000);
            try {
                if(b.off) await engine.push.unsubscribe(o.email, b.endpoint);
                else { await engine.push.subscribe(o.email, b.sub, req.headers["user-agent"]); if(b.hello) engine.push.notify(o.email, {title: "🔔 Уведомления включены", body: "Сообщим, когда компании ответят на вашу рассылку — в том числе автоответом.", url: Mail.orderLink(o), tag: "hello"}).catch(() => {}); }
            } catch(e){ return json(res, 400, {error: e.message}); }
            return json(res, 200, {ok: true});
        }
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/reply-forward$/);
        if(req.method === "POST" && m){
            if(limited("rfwd:" + m[1], 30, 3600e3)) return json(res, 429, {error: "Слишком часто — попробуйте позже"});
            const o = await byToken(m[1]); if(!o || !o.base) return json(res, 404, {error: "Заказ не найден"});
            const b = await body(req, 5000), r = await one(`SELECT * FROM replies WHERE id = $1 AND order_id = $2 AND kind <> 'bounce'`, [clean(b.id, 80), o.id]);
            if(!r) return json(res, 404, {error: "Письмо не найдено"});
            if(await one(`SELECT reply_id FROM reply_fwd WHERE reply_id = $1`, [r.id])) return json(res, 200, {ok: true, already: true});
            const cm = clean(b.comment, 600), who = r.from_name && String(r.from_name).toLowerCase() !== String(r.from_email).toLowerCase() ? `${r.from_name} <${r.from_email}>` : r.from_email;
            await q(`INSERT INTO reply_fwd(reply_id, order_id, comment, at) VALUES($1,$2,$3,$4)`, [r.id, o.id, cm, now()]);
            const name = [o.first_name, o.last_name].filter(Boolean).join(" ") || o.email;
            await engine.note(o.id, `📤 Клиент переслал письмо администратору${cm ? `\nКомментарий клиента: ${cm}` : ""}\n\nОт: ${who}\nТема: ${r.subject || "(без темы)"}\n\n${String(r.text || "(текст пустой)").slice(0, 3000)}`, "Клиент");
            Mail.owner(`📤 Клиент переслал письмо — заказ №${o.num}, ${name}\nОт: ${who}\nТема: ${String(r.subject || "(без темы)").slice(0, 200)}${r.kind === "auto" ? " (автоответ)" : ""}${cm ? `\nКомментарий: ${cm.slice(0, 300)}` : ""}\n\n${String(r.text || "").slice(0, 1500)}\n\nCRM → заказ №${o.num}`, o.id);
            return json(res, 200, {ok: true});
        }
        /* адрес, куда придут ответы компаний */
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/reply-to$/);
        if(req.method === "POST" && m){
            if(limited("rto:" + m[1], 10, 3600e3)) return json(res, 429, {error: "Слишком много изменений, попробуйте позже"});
            const o = await byToken(m[1]); if(!o || !o.base) return json(res, 404, {error: "Заказ не найден"});
            if(o.status === "cancelled") return json(res, 400, {error: "Заказ отменён"});
            const em = clean((await body(req, 1000)).email, 120).toLowerCase();
            if(em && !EMAIL.test(em)) return json(res, 400, {error: "Укажите корректный e-mail"});
            const val = em && em !== String(o.email).toLowerCase() ? em : null;
            await q(`UPDATE orders SET reply_to = $1 WHERE id = $2`, [val, o.id]);
            await engine.note(o.id, val ? `Клиент указал адрес для ответов компаний: ${val}` : "Клиент вернул адрес для ответов: e-mail заказа", "Клиент");
            return json(res, 200, {ok: true});
        }
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/message$/);
        if(req.method === "POST" && m){
            if(limited("msg:" + m[1], 10, 3600e3)) return json(res, 429, {error: "Слишком много сообщений. Напишите нам в чате на сайте."});
            const o = await byToken(m[1]); if(!o) return json(res, 404, {error: "Заказ не найден"});
            const text = clean((await body(req, 20000)).text, 1500); if(text.length < 2) return json(res, 400, {error: "Напишите сообщение"});
            await engine.note(o.id, text, "Сообщение клиента");
            Mail.owner(`💬 Сообщение от клиента\nЗаказ №${o.num} · ${o.first_name || ""} ${o.last_name || ""} · ${o.email}\n\n${text}\n\nОтветить: ${Mail.siteUrl()}/crm`, o.id);
            return json(res, 200, {ok: true});
        }
        m = p.match(/^\/api\/o\/([A-Za-z0-9_-]{10,80})\/message-file$/);                      // сообщение менеджеру С ФАЙЛОМ: файл — тело запроса, текст — в заголовке x-text
        if(req.method === "POST" && m){
            if(limited("msgf:" + m[1], 10, 3600e3)) return json(res, 429, {error: "Слишком много сообщений. Напишите нам в чате на сайте."});
            const o = await byToken(m[1]); if(!o) return json(res, 404, {error: "Заказ не найден"});
            let name = "file", text = "";
            try { name = clean(decodeURIComponent(String(req.headers["x-name"] || "file")), 120) || "file"; text = clean(decodeURIComponent(String(req.headers["x-text"] || "")), 1500); } catch(e){}
            if(!DOC_EXT.test(name)) return json(res, 400, {error: "Этот тип файла не принимаем (PDF, Word, Excel, TXT, картинки)"});
            const buf = await rawBody(req, MSG_FILE_MAX);
            if(!buf.length) return json(res, 400, {error: "Пустой файл"});
            const st = await one(`SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS s FROM order_docs WHERE order_id = $1`, [o.id]);
            if(Number(st.n) >= 40 || Number(st.s) + buf.length > DOC_TOTAL) return json(res, 400, {error: "Слишком много файлов по заказу — напишите менеджеру в чате"});
            const did = uuid(); await q(`INSERT INTO order_docs(id, order_id, name, size, b64, added_at) VALUES($1,$2,$3,$4,$5,$6)`, [did, o.id, name, buf.length, buf.toString("base64"), now()]);
            await engine.note(o.id, (text ? text + "\n" : "") + `📎 Файл: ${name} (${Math.round(buf.length / 1024)} КБ)`, "Сообщение клиента");
            const link = `${Mail.siteUrl()}/dl/${did}?s=${dlSig(did)}`, who = `${o.first_name || ""} ${o.last_name || ""}`.trim();
            Mail.owner(`💬📎 Сообщение от клиента с файлом\nЗаказ №${o.num} · ${who} · ${o.email}\n\n${text || "(без текста)"}\n\n📎 ${name} (${Math.round(buf.length / 1024)} КБ)\n⬇ Скачать: ${link}\n\nОтветить: ${Mail.siteUrl()}/crm`, o.id);
            if(env("OWNER_EMAIL")) Mail.send(env("OWNER_EMAIL"), `📎 Файл от клиента — заказ №${o.num} · ${who}`, `<p><b>Клиент прислал файл из личного кабинета.</b></p><p>Заказ №${o.num} · ${Mail.esc(who)} · ${Mail.esc(o.email)}</p><p style="white-space:pre-wrap">${Mail.esc(text || "(без текста)")}</p><p>Файл «${Mail.esc(name)}» во вложении. Ссылка: <a href="${link}">${link}</a></p>`, `Клиент прислал файл. Заказ №${o.num}, ${who}, ${o.email}\n\n${text}\n\nФайл: ${name}\n${link}`, {name, mime: M.mimeOf(name), data: buf}, false, o.email).catch(() => {});
            return json(res, 200, {ok: true});
        }
        return json(res, 404, {error: "not found"});
    }

    /* ---------- CRM ---------- */
    async function crmApi(req, res, u){
        const p = u.pathname.replace(/^\/crm\/api/, ""), who = u.viaBot ? "Владелец (бот)" : "Владелец";
        let m;
        if(req.method === "GET" && p === "/orders"){
            const st = clean(u.searchParams.get("status"), 20), s = clean(u.searchParams.get("q"), 80).toLowerCase();
            let rows = await q(`SELECT ${ORDER_LIST}, cover_ok, res_ok, schedule, reply_to, details, comment, CASE WHEN letter IS NOT NULL AND letter <> '' THEN 1 ELSE 0 END AS own_letter FROM orders ORDER BY num DESC LIMIT 500`);
            if(st) rows = rows.filter(r => r.status === st);
            if(s) rows = rows.filter(r => [r.num, r.email, r.first_name, r.last_name, r.phone].join(" ").toLowerCase().includes(s));
            const pr = await q(`SELECT order_id, SUM(sent) AS s, SUM(total) AS t, SUM(failed) AS f FROM jobs GROUP BY order_id`), pm = Object.fromEntries(pr.map(r => [r.order_id, r]));
            const jb = await q(`SELECT order_id, m, status, sent, total, failed, start_at, last_error FROM jobs ORDER BY m`), jm = {};
            for(const j of jb) (jm[j.order_id] = jm[j.order_id] || []).push({m: j.m, status: j.status, sent: Number(j.sent), total: Number(j.total), failed: Number(j.failed), start_at: j.start_at, err: !!j.last_error});
            const rp = await q(`SELECT order_id, COUNT(*) AS n FROM replies WHERE kind = 'reply' GROUP BY order_id`), rm = Object.fromEntries(rp.map(x => [x.order_id, Number(x.n)]));
            const dc = await q(`SELECT order_id, COUNT(*) AS n FROM order_docs GROUP BY order_id`), dm = Object.fromEntries(dc.map(x => [x.order_id, Number(x.n)]));
            const am = Object.fromEntries((await q(`SELECT order_id, status, version FROM ai_resumes`)).map(x => [x.order_id, {status: x.status, version: Number(x.version)}]));
            for(const r of rows){                                                       // анкета для раскрывающейся карточки доски (без тяжёлых полей)
                if(r.kind === "cv"){ let d = {}; try { d = JSON.parse(r.details || "{}") || {}; } catch(e){} r.cvx = {dob: d.dob, location: d.location, english: d.english, minSalary: d.minSalary, school: d.school, vesselExp: d.vesselExp, linkedin: d.linkedin, messengers: d.messengers, nok: [d.nokName, d.nokRel, d.nokPhone].filter(Boolean).join(", "), comment: String(r.comment || "").slice(0, 300)}; }
                delete r.details; delete r.comment; r.docs = dm[r.id] || 0; r.ai = am[r.id] || null;
            }
            for(const r of rows){ const x = pm[r.id]; r.sent = x ? Number(x.s) : 0; r.total = x ? Number(x.t) : 0; r.failed = x ? Number(x.f) : 0; r.jobs = jm[r.id] || []; r.replies = rm[r.id] || 0; }
            const sum = await q(`SELECT status, COUNT(*) AS n FROM orders GROUP BY status`);
            const stl = await one(`SELECT value FROM meta WHERE key = 'settled_upto'`);
            return json(res, 200, {orders: rows, settled: Number(stl?.value) || 0, summary: Object.fromEntries(sum.map(r => [r.status, Number(r.n)]))});
        }
        if(req.method === "GET" && (m = p.match(/^\/orders\/([\w-]+)$/))){
            const o = await one(`SELECT ${ORDER_LIST}, letter, subject, draft_letter, draft_subject, cover_ok, res_ok, exclude, comment, details, extra_base FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            const jobs = await q(`SELECT * FROM jobs WHERE order_id = $1 ORDER BY m`, [o.id]);
            for(const j of jobs){
                j.wait = Number((await one(`SELECT COUNT(*) AS n FROM queue WHERE job_id = $1 AND status = 'wait'`, [j.id])).n);
                j.fails = await q(`SELECT email, error FROM queue WHERE job_id = $1 AND status = 'fail' LIMIT 30`, [j.id]);
            }
            const notes = await q(`SELECT at, author, text FROM notes WHERE order_id = $1 ORDER BY at DESC LIMIT 100`, [o.id]);
            const boxes = await q(`SELECT id, email, sent, active, last_error, deleted_at FROM boxes WHERE order_id = $1 ORDER BY created_at`, [o.id]);
            const sent = await q(`SELECT qu.company, qu.email, qu.country, qu.status, qu.error, qu.sent_at, j.m FROM queue qu JOIN jobs j ON j.id = qu.job_id WHERE j.order_id = $1 AND qu.status IN ('sent','fail') ORDER BY qu.sent_at DESC LIMIT 1000`, [o.id]);
            const docs = await q(`SELECT id, name, size FROM order_docs WHERE order_id = $1 ORDER BY added_at`, [o.id]);
            let det = null; try { det = o.details ? JSON.parse(o.details) : null; } catch(e){} delete o.details;
            const replies = await q(`SELECT id, from_email, from_name, subject, text, kind, at FROM replies WHERE order_id = $1 ORDER BY at DESC LIMIT 200`, [o.id]);
            const fw2 = new Set((await q(`SELECT reply_id FROM reply_fwd WHERE order_id = $1`, [o.id])).map(x => x.reply_id)); for(const r of replies) r.fwd = fw2.has(r.id);
            const def = o.base ? engine.letterFor({...o, letter: "", subject: ""}) : null;
            const started = Number((await one(`SELECT COUNT(*) AS n FROM queue WHERE job_id IN (SELECT id FROM jobs WHERE order_id = $1)`, [o.id])).n) > 0;
            const baseInfo = o.base ? {test: o.base === C.TEST_KEY && !o.extra_base, name: C.baseName(o.base), extraName: o.extra_base ? C.baseName(o.extra_base) : "", can: !started && o.status !== "cancelled", options: C.BASES.map(b => ({key: b.key, name: b.name})).concat([{key: C.TEST_KEY, name: "Тест (только для владельца)"}])} : null;
            const mails = await q(`SELECT subject, btn, sent_at, status, opened_at, opens, clicked_at, clicks FROM client_mails WHERE order_id = $1 ORDER BY sent_at DESC LIMIT 100`, [o.id]);
            return json(res, 200, {order: o, details: det, def, docs, replies, sent, jobs, notes, boxes, mails, link: Mail.orderLink(o), baseInfo});
        }
        if(req.method === "GET" && (m = p.match(/^\/orders\/([\w-]+)\/files\.zip$/))){      // все файлы моряка одним архивом: резюме/старое резюме, документы, анкета
            const o = await one(`SELECT id, num, kind, first_name, last_name, email, phone, position, vessel, comment, details, cv_name, cv_b64, res_name, res_b64 FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            const files = [], B = x => Buffer.from(x, "base64");
            if(o.cv_b64) files.push({name: (o.kind === "cv" ? "Старое резюме - " : "Резюме - ") + (o.cv_name || "cv"), data: B(o.cv_b64)});
            if(o.res_b64) files.push({name: "Готовое резюме - " + (o.res_name || "resume"), data: B(o.res_b64)});
            for(const d of await q(`SELECT name, b64 FROM order_docs WHERE order_id = $1 ORDER BY added_at`, [o.id])) files.push({name: d.name, data: B(d.b64)});
            if(!files.length) return json(res, 404, {error: "У клиента нет файлов"});
            let det = {}; try { det = JSON.parse(o.details || "{}") || {}; } catch(e){}
            const L = [`Заказ №${o.num}`, `Клиент: ${o.first_name} ${o.last_name}`, `E-mail: ${o.email}`, o.phone ? `Телефон: ${o.phone}` : "", o.position ? `Должность: ${o.position}` : "", o.vessel ? `Суда: ${o.vessel}` : ""].filter(Boolean);
            const names = {dob: "Дата рождения", location: "Город", english: "Английский", minSalary: "Мин. зарплата (USD)", school: "Учебное заведение", vesselExp: "Опыт на судах", engines: "Двигатели", linkedin: "LinkedIn", eyes: "Глаза", height: "Рост", weight: "Вес", overall: "Размер робы", shoe: "Размер обуви", nokName: "Родственник", nokRel: "Кто он", nokPhone: "Телефон родственника"};
            for(const k in names) if(det[k]) L.push(`${names[k]}: ${det[k]}`);
            if(Array.isArray(det.messengers) && det.messengers.length) L.push("Мессенджеры: " + det.messengers.join(", "));
            if(o.comment) L.push("", "Комментарий клиента:", o.comment);
            files.unshift({name: "Анкета.txt", data: Buffer.from("\ufeff" + L.join("\r\n"), "utf8")});
            const zipName = `Заказ ${o.num} - ${[o.first_name, o.last_name].filter(Boolean).join(" ")}.zip`;
            return send(res, 200, require("./zip.js").make(files), "application/zip", {"Content-Disposition": `attachment; filename="order-${o.num}.zip"; filename*=UTF-8''${encodeURIComponent(zipName)}`});
        }
        if(req.method === "GET" && (m = p.match(/^\/orders\/([\w-]+)\/doc\/([\w-]+)$/))){
            const d = await one(`SELECT name, b64 FROM order_docs WHERE id = $1 AND order_id = $2`, [m[2], m[1]]); if(!d) return json(res, 404, {error: "файла нет"});
            return send(res, 200, Buffer.from(d.b64, "base64"), M.mimeOf(d.name), {"Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(d.name)}`});
        }
        if(req.method === "GET" && (m = p.match(/^\/orders\/([\w-]+)\/sent\.csv$/))){
            const rows = await q(`SELECT j.m, qu.sent_at, qu.status, qu.company, qu.country, qu.email, qu.error FROM queue qu JOIN jobs j ON j.id = qu.job_id WHERE j.order_id = $1 AND qu.status IN ('sent','fail') ORDER BY j.m, qu.sent_at`, [m[1]]);
            const cell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
            const csv = "\ufeff" + ["рассылка;время;статус;компания;страна;email;ошибка"].concat(rows.map(r => [r.m, r.sent_at || "", r.status === "sent" ? "отправлено" : "ошибка", r.company, r.country, r.email, r.error].map(cell).join(";"))).join("\r\n");
            return send(res, 200, csv, "text/csv; charset=utf-8", {"Content-Disposition": `attachment; filename="sent-${m[1].slice(0, 8)}.csv"`});
        }
        if(req.method === "GET" && (m = p.match(/^\/orders\/([\w-]+)\/(cv|res)$/))){
            const o = await one(`SELECT cv_name, cv_b64, res_name, res_b64 FROM orders WHERE id = $1`, [m[1]]); const name = o && o[m[2] + "_name"], b64 = o && o[m[2] + "_b64"];
            if(!b64) return json(res, 404, {error: "файла нет"});
            return send(res, 200, Buffer.from(b64, "base64"), M.mimeOf(name), {"Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/ai-resume\/reset$/))){
            await q(`UPDATE ai_resumes SET data = NULL, feedbacks = '[]' WHERE order_id = $1 AND status <> 'run'`, [m[1]]);
            return json(res, 200, {ok: true});
        }
        if((m = p.match(/^\/orders\/([\w-]+)\/ai-resume(\.docx|\.pdf)?$/))){                       // резюме от ИИ: сборка по файлам клиента и пересборка по его правкам
            const id = m[1], dl = !!m[2], asPdf = m[2] === ".pdf", keyOn = !!String(process.env.ASSISTANT_API_KEY || "").trim();
            const cur = await one(`SELECT * FROM ai_resumes WHERE order_id = $1`, [id]);
            const J = (t, d) => { try { return JSON.parse(t) || d; } catch(e){ return d; } };
            if(req.method === "GET"){
                if(dl){
                    const o = await one(`SELECT first_name, last_name FROM orders WHERE id = $1`, [id]); if(!o || !cur || !cur.data) return json(res, 404, {error: "Резюме ещё не собрано"});
                    const nm = `CV_${o.last_name}_${o.first_name}.${asPdf ? "pdf" : "docx"}`.replace(/[^\w.-]+/g, "_");
                    if(asPdf){
                        const dx = Resume.docx(J(cur.data, {})), pdf = await engine.toPdf(dx, "cv.docx");
                        if(!pdf) return json(res, 500, {error: "Не удалось сделать PDF (LibreOffice). Скачайте Word."});
                        return send(res, 200, pdf, "application/pdf", {"Content-Disposition": `attachment; filename="${nm}"`, "Cache-Control": "no-store"});
                    }
                    return send(res, 200, Resume.docx(J(cur.data, {})), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", {"Content-Disposition": `attachment; filename="${nm}"`, "Cache-Control": "no-store"});
                }
                const msgs = await q(`SELECT at, text FROM notes WHERE order_id = $1 AND author = 'Сообщение клиента' ORDER BY at DESC LIMIT 8`, [id]);
                return json(res, 200, {key: keyOn, ai: cur ? {status: cur.status, version: cur.version, data: J(cur.data, null), feedbacks: J(cur.feedbacks, []), error: cur.error, updated_at: cur.updated_at} : null, msgs});
            }
            if(req.method === "POST"){
                const o = await one(`SELECT * FROM orders WHERE id = $1`, [id]); if(!o) return json(res, 404, {error: "нет заказа"});
                if(o.kind !== "cv") return json(res, 400, {error: "Сборка резюме — только для заказов «Резюме»"});
                if(!keyOn) return json(res, 400, {error: "Не задан ключ ASSISTANT_API_KEY в Railway Variables"});
                const b = await body(req, 20000), feedback = clean(b.feedback, 4000);
                if(cur && cur.status === "run" && Date.now() - Date.parse(cur.started_at) < 6 * 60e3) return json(res, 409, {error: "ИИ уже собирает резюме — подождите минуту"});
                const prev = feedback && cur && cur.data ? J(cur.data, null) : null; if(feedback && !prev) return json(res, 400, {error: "Сначала соберите резюме, потом вносите правки"});
                const fbs = J(cur && cur.feedbacks, []), t = now();
                await q(`INSERT INTO ai_resumes(order_id, status, version, data, feedbacks, error, started_at, updated_at) VALUES($1,'run',$2,$3,$4,NULL,$5,$5) ON CONFLICT(order_id) DO UPDATE SET status = 'run', error = NULL, started_at = excluded.started_at, updated_at = excluded.updated_at`,
                    [id, cur ? cur.version : 0, cur ? cur.data : null, JSON.stringify(fbs), t]);
                await engine.note(o.id, feedback ? `ИИ пересобирает резюме с правками клиента: ${feedback.slice(0, 300)}` : "ИИ собирает резюме по анкете и файлам клиента", who);
                (async () => {
                    try {
                        const files = [], dcs = await q(`SELECT name, b64 FROM order_docs WHERE order_id = $1 ORDER BY added_at`, [id]);
                        if(o.cv_b64) files.push({name: o.cv_name || "old-cv.pdf", buf: Buffer.from(o.cv_b64, "base64")});
                        for(const d of dcs) files.push({name: d.name, buf: Buffer.from(d.b64, "base64")});
                        const r = await Resume.askAI({order: o, details: J(o.details, {}), files, prev, feedback, feedbacks: fbs});
                        await q(`UPDATE ai_resumes SET status = 'ready', version = version + 1, data = $1, feedbacks = $2, error = NULL, updated_at = $3 WHERE order_id = $4`, [JSON.stringify(r.data), JSON.stringify(feedback ? fbs.concat([feedback]) : fbs), now(), id]);
                        await engine.note(o.id, `Резюме от ИИ готово (версия ${(cur ? cur.version : 0) + 1}) — проверьте в карточке заказа`, "ИИ");
                    } catch(e){
                        console.error("ИИ-резюме:", e.message);
                        await q(`UPDATE ai_resumes SET status = 'error', error = $1, updated_at = $2 WHERE order_id = $3`, [String(e.message || e).slice(0, 400), now(), id]).catch(() => {});
                    }
                })();
                return json(res, 200, {ok: true});
            }
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/cover-letter$/))){
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            if(!o.base) return json(res, 400, {error: "У заказа нет рассылки — отправьте письмо файлом через «Письмо клиенту»"});
            if(!Number(o.cover)) return json(res, 400, {error: "К этому заказу персональное письмо не заказано — клиент выбрал стандартное. Поменять письмо напрямую можно через orders/<id>/letter"});
            if(o.cover_ok) return json(res, 400, {error: "Клиент уже подтвердил персональное письмо"});
            const b = await body(req, 40000), text = clean(b.text, 4000), subject = clean(b.subject, 200);
            if(text.length < 40) return json(res, 400, {error: "Напишите текст письма"});
            const subj = subject || engine.letterFor({...o, letter: "", subject: ""}).subject;
            await q(`UPDATE orders SET draft_letter = $1, draft_subject = $2 WHERE id = $3`, [text, subj, o.id]);
            await engine.note(o.id, `Персональное письмо отправлено клиенту на подтверждение (тема: ${subj})`, who);
            const o2 = await one(`SELECT * FROM orders WHERE id = $1`, [o.id]);
            Mail.T.coverDraft(o2, subj, text).catch(() => {});
            engine.push.notify(o.email, {title: `💌 Ваше персональное письмо готово · заказ №${o.num}`, body: "Проверьте письмо и нажмите «Подтвердить» — после этого рассылка начнётся.", url: Mail.orderLink(o2), tag: "cover-" + o.id}).catch(() => {});
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/delete$/))){
            const o = await one(`SELECT id, num FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            const errs = await engine.deleteOrder(o, who);
            return json(res, 200, {ok: true, warn: errs.length ? "Ящики не удалились на почтовом сервере (удалите вручную): " + errs.join("; ") : ""});
        }
        if(req.method === "GET" && p === "/mails"){                       // журнал писем клиентам
            const qs = u.searchParams, term = clean(qs.get("q") || "", 80).toLowerCase(), f = qs.get("f") || "", args = [], w = [];
            if(term){ args.push("%" + term + "%"); w.push(`(LOWER(email) LIKE $${args.length} OR LOWER(subject) LIKE $${args.length} OR CAST(num AS TEXT) LIKE $${args.length})`); }
            if(f === "unopened") w.push("opened_at IS NULL AND clicked_at IS NULL AND status = 'sent'"); else if(f === "clicked") w.push("clicked_at IS NOT NULL"); else if(f === "opened") w.push("(opened_at IS NOT NULL OR clicked_at IS NOT NULL)"); else if(f === "fail") w.push("status = 'fail'");
            const rows = await q(`SELECT id, order_id, num, email, subject, btn, sent_at, status, error, opened_at, opens, clicked_at, clicks FROM client_mails ${w.length ? "WHERE " + w.join(" AND ") : ""} ORDER BY sent_at DESC LIMIT 500`, args);
            const st = await one(`SELECT COUNT(*) AS total, SUM(CASE WHEN opened_at IS NOT NULL OR clicked_at IS NOT NULL THEN 1 ELSE 0 END) AS opened, SUM(CASE WHEN clicked_at IS NOT NULL THEN 1 ELSE 0 END) AS clicked, SUM(CASE WHEN status = 'fail' THEN 1 ELSE 0 END) AS failed FROM client_mails`);
            return json(res, 200, {rows, stats: {total: Number(st.total) || 0, opened: Number(st.opened) || 0, clicked: Number(st.clicked) || 0, failed: Number(st.failed) || 0}});
        }
        if(req.method === "GET" && p === "/online") return json(res, 200, {...Online.list(), newReviews: Number((await one(`SELECT COUNT(*) AS n FROM reviews WHERE status = 'new'`)).n)});
        if(req.method === "GET" && p === "/reviews") return json(res, 200, {reviews: await q(`SELECT r.id, r.name, r.position, r.stars, r.text, r.status, r.created_at, o.num FROM reviews r LEFT JOIN orders o ON o.id = r.order_id ORDER BY CASE WHEN r.status = 'new' THEN 0 ELSE 1 END, r.created_at DESC LIMIT 300`)});
        if(req.method === "POST" && (m = p.match(/^\/reviews\/([\w-]+)\/(ok|hide|delete)$/))){
            if(m[2] === "delete") await q(`DELETE FROM reviews WHERE id = $1`, [m[1]]);
            else await q(`UPDATE reviews SET status = $1, decided_at = $2 WHERE id = $3`, [m[2] === "ok" ? "ok" : "hidden", now(), m[1]]);
            await refreshReviews(); return json(res, 200, {ok: true});
        }
        if(req.method === "GET" && p === "/chats"){
            const rows = await q(`SELECT sid, who, text, at FROM chat_msgs ORDER BY at DESC LIMIT 2000`), seen = new Map();
            for(const r of rows){ const c = seen.get(r.sid) || {sid: r.sid, last_who: r.who, last_text: String(r.text).slice(0, 120), last_at: r.at, n: 0}; c.n++; seen.set(r.sid, c); }
            const inf = Object.fromEntries((await q(`SELECT sid, name, email, status FROM chat_info`)).map(x => [x.sid, x]));
            return json(res, 200, {chats: [...seen.values()].slice(0, 100).map(c => ({...c, name: inf[c.sid]?.name || "", email: inf[c.sid]?.email || "", status: inf[c.sid]?.status || "open"}))});
        }
        if(req.method === "GET" && p === "/chats/contacts") return json(res, 200, {contacts: await q(`SELECT email, name, first_at, last_at, chats, msgs, last_sid FROM chat_contacts ORDER BY last_at DESC LIMIT 5000`)});
        if(req.method === "POST" && p === "/chats/contacts/delete"){ const em = clean((await body(req, 1000)).email, 120).toLowerCase(); await q(`DELETE FROM chat_contacts WHERE email = $1`, [em]); return json(res, 200, {ok: true}); }
        if(req.method === "GET" && (m = p.match(/^\/chats\/([a-z0-9]{10,24})$/))) return json(res, 200, {msgs: await q(`SELECT id, who, text, at FROM chat_msgs WHERE sid = $1 ORDER BY at LIMIT 300`, [m[1]]), info: await one(`SELECT name, email, status FROM chat_info WHERE sid = $1`, [m[1]])});
        if(req.method === "POST" && (m = p.match(/^\/chats\/([a-z0-9]{10,24})\/reply$/))){
            const sid = m[1], text = clean((await body(req, 4000)).text, 1500); if(text.length < 1) return json(res, 400, {error: "Напишите ответ"});
            if(!(await one(`SELECT 1 AS x FROM chat_msgs WHERE sid = $1 LIMIT 1`, [sid]))) return json(res, 404, {error: "Чат не найден"});
            await q(`INSERT INTO chat_msgs(id, sid, who, text, at) VALUES($1, $2, 'admin', $3, $4)`, [uuid(), sid, text, now()]);
            await q(`UPDATE chat_info SET status = 'open', upd = $1 WHERE sid = $2`, [now(), sid]);
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/chats\/([a-z0-9]{10,24})\/close$/))){          // «Спасибо за обращение, чат закрыт» — одной кнопкой; если моряк напишет снова, чат откроется
            const sid = m[1]; if(!(await one(`SELECT 1 AS x FROM chat_msgs WHERE sid = $1 LIMIT 1`, [sid]))) return json(res, 404, {error: "Чат не найден"});
            const inf = await one(`SELECT status FROM chat_info WHERE sid = $1`, [sid]); if(inf && inf.status === "closed") return json(res, 200, {ok: true, already: true});
            await q(`INSERT INTO chat_msgs(id, sid, who, text, at) VALUES($1, $2, 'system', $3, $4)`, [uuid(), sid, "Спасибо за ваше обращение! Данный чат закрыт.", now()]);
            if(inf) await q(`UPDATE chat_info SET status = 'closed', upd = $1 WHERE sid = $2`, [now(), sid]); else await q(`INSERT INTO chat_info(sid, name, email, status, upd) VALUES($1, '', '', 'closed', $2)`, [sid, now()]);
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && p === "/settle"){
            const b = await body(req, 2000), n = Math.max(0, Math.floor(Number(b.num) || 0));
            await q(`DELETE FROM meta WHERE key = 'settled_upto'`); if(n) await q(`INSERT INTO meta(key, value) VALUES('settled_upto', $1)`, [String(n)]);
            return json(res, 200, {ok: true, settled: n});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/res-skip$/))){
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            await q(`UPDATE orders SET res_ok = $1, start_ok = COALESCE(start_ok, $1) WHERE id = $2`, [now(), o.id]);
            await engine.note(o.id, "Рассылка разблокирована без подтверждения резюме клиентом", who);
            engine.tick().catch(() => {});
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/start-skip$/))){          // запустить рассылку без нажатия «Старт рассылки» клиентом
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            await q(`UPDATE orders SET start_ok = COALESCE(start_ok, $1) WHERE id = $2`, [now(), o.id]);
            await engine.note(o.id, "Рассылка запущена менеджером без нажатия «Старт рассылки» клиентом", who);
            engine.tick().catch(() => {});
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/cover-skip$/))){
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            await q(`UPDATE orders SET cover_ok = $1, start_ok = COALESCE(start_ok, $1) WHERE id = $2`, [now(), o.id]);
            await engine.note(o.id, "Рассылка разблокирована без подтверждения персонального письма (стандартное письмо)", who);
            engine.tick().catch(() => {});
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/(confirm|cancel|note|result)$/))){
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            const b = await body(req);
            if(m[2] === "confirm"){
                if(!["new", "claimed"].includes(o.status)) return json(res, 400, {error: "Заказ уже не ожидает оплаты"});
                await q(`UPDATE orders SET status = 'paid', paid_at = $1 WHERE id = $2`, [now(), o.id]);
                await engine.note(o.id, "Оплата подтверждена", who);
                Mail.T.paid({...o, status: "paid"}).catch(() => {});
                await engine.startOrder({...o, status: "paid"}, who);
            } else if(m[2] === "cancel"){
                if(["done", "cancelled"].includes(o.status)) return json(res, 400, {error: "Заказ уже закрыт"});
                await q(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [o.id]);
                await q(`UPDATE jobs SET status = 'stop', finished_at = $1 WHERE order_id = $2 AND status IN ('wait','run','pause')`, [now(), o.id]);
                await engine.note(o.id, "Заказ отменён", who);
            } else if(m[2] === "note"){
                const t = clean(b.text, 1000); if(!t) return json(res, 400, {error: "пустая заметка"});
                await engine.note(o.id, t, who);
            } else {
                if(o.kind !== "cv") return json(res, 400, {error: "Файл результата — только для резюме"});
                if(!["paid", "in_progress", "done"].includes(o.status)) return json(res, 400, {error: "Сначала подтвердите оплату"});
                const name = clean(b.name, 120), b64 = String(b.b64 || "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
                if(!name || !/^[A-Za-z0-9+/=]+$/.test(b64) || Buffer.from(b64, "base64").length > 8 * 1024 * 1024) return json(res, 400, {error: "Файл не принят (до 8 МБ)"});
                const withMail = !!o.base && !(await one(`SELECT id FROM jobs WHERE order_id = $1`, [o.id]));
                const began = !!(await one(`SELECT id FROM jobs WHERE order_id = $1 AND started_at IS NOT NULL`, [o.id]));
                await q(`UPDATE orders SET res_name = $1, res_b64 = $2, status = $3, done_at = $4${o.base && !began ? ", res_ok = NULL" : ""} WHERE id = $5`, [name, b64, withMail || o.base ? "in_progress" : "done", o.base ? null : now(), o.id]);
                await engine.note(o.id, `Готовое резюме загружено: ${name}` + (o.base && !began ? " — отправлено клиенту на проверку; рассылка стартует после его подтверждения резюме (и подтверждённой почты)" : ""), who);
                if(b.notify !== false) Mail.T.cvReady(o).catch(() => {});
                if(withMail) await engine.startOrder({...o, res_name: name, res_b64: b64, status: "in_progress"}, who, {resume: true});
            }
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/email-ok$/))){
            const o = await one(`SELECT id FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            await q(`UPDATE orders SET email_ok = $1 WHERE id = $2 AND email_ok IS NULL`, [now(), o.id]); await engine.note(o.id, "E-mail отмечен подтверждённым вручную", who);
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/cab-msg$/))){          // сообщение клиенту в личный кабинет; на почту уходит только уведомление без текста
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            const b = await body(req, 8000), text = clean(b.text, 3000); if(!text) return json(res, 400, {error: "Пустое сообщение"});
            await engine.note(o.id, text, "Ответ менеджера");
            let mailed = false;
            if(b.notify !== false && b.notify !== 0 && b.notify !== "0"){ try { await Mail.T.reply(o, text, "", null); mailed = true; } catch(e){} }   // по умолчанию клиенту уходит уведомление «новое сообщение» (без текста); бот спрашивает и может передать notify: false
            return json(res, 200, {ok: true, mailed});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/reply$/))){
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            const rb = await body(req, 14 * 1024 * 1024), text = clean(rb.text, 5000), subject = clean(rb.subject, 150).replace(/[\r\n]+/g, " "); if(!text) return json(res, 400, {error: "Пустой ответ"});
            let attach = null;
            if(rb.file && rb.file.b64){
                const nm = clean(rb.file.name, 120) || "file", data = Buffer.from(String(rb.file.b64).replace(/^data:[^,]*,/, "").replace(/\s+/g, ""), "base64");
                if(!data.length || data.length > 8 * 1024 * 1024) return json(res, 400, {error: "Файл не принят (до 8 МБ)"});
                attach = {name: nm, mime: M.mimeOf(nm), data};
            }
            try { await Mail.T.reply(o, text, subject, attach); }
            catch(e){ return json(res, 502, {error: "Письмо не ушло: " + String(e.message).slice(0, 200) + ". Проверьте CRM → Серверы и настройки → «Тест системной почты»."}); }
            await engine.note(o.id, (subject ? `${subject}\n` : "") + text + (attach ? `\n📎 Приложен файл: ${attach.name}` : ""), "Ответ менеджера");
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/(hold|unhold)$/))){          // заморозка заказа: паузы + сообщение клиенту + блок его действий
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            const HOLD_ERR = "Заморожено менеджером";
            if(m[2] === "hold"){
                const b = await body(req, 6000), text = clean(b.text, 1500) || "Заказ приостановлен: мы проверяем оплату. Если вы уже оплатили — напишите менеджеру в чате.";
                if(["done", "cancelled"].includes(o.status)) return json(res, 400, {error: "Заказ уже закрыт"});
                await q(`UPDATE orders SET hold = $1, hold_at = $2 WHERE id = $3`, [text, now(), o.id]);
                for(const j of await q(`SELECT * FROM jobs WHERE order_id = $1 AND status IN ('wait','run','pause')`, [o.id])){
                    if(j.status !== "pause") await engine.jobCtl(j, "pause", who);
                    await q(`UPDATE jobs SET last_error = $1, pause_until = NULL WHERE id = $2`, [HOLD_ERR, j.id]);
                }
                await engine.note(o.id, `Заказ заморожен: ${text}`, who);
                let mailed = false;
                if(b.mail){ try { await Mail.T.reply(o, text, `Заказ №${o.num}: приостановлен`, null); mailed = true; } catch(e){} }
                return json(res, 200, {ok: true, mailed});
            }
            await q(`UPDATE orders SET hold = NULL, hold_at = NULL WHERE id = $1`, [o.id]);
            for(const j of await q(`SELECT * FROM jobs WHERE order_id = $1 AND status = 'pause' AND last_error = $2`, [o.id, HOLD_ERR])) await engine.jobCtl(j, "resume", who);
            await engine.note(o.id, "Заморозка снята — заказ снова работает", who);
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/jobs\/([\w-]+)\/(pause|resume|stop|retry)$/))){
            const j = await one(`SELECT * FROM jobs WHERE id = $1`, [m[1]]); if(!j) return json(res, 404, {error: "нет задания"});
            await engine.jobCtl(j, m[2], who); return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/letter$/))){           // владелец правит тему и/или текст письма заказа напрямую (клиенту — заметка в истории); reset — стандартное письмо
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            if(!o.base) return json(res, 400, {error: "У заказа нет рассылки"});
            const b = await body(req, 40000), std = engine.letterFor({...o, letter: "", subject: ""});
            let subject = o.subject || "", text = o.letter || "";
            if(b.reset){ subject = ""; text = ""; }
            else {
                if(b.subject !== undefined){ subject = clean(b.subject, 200).replace(/[\r\n]+/g, " "); if(!subject) return json(res, 400, {error: "Тема пустая"}); if(subject === std.subject) subject = ""; }
                if(b.text !== undefined){ text = String(b.text).replace(/\r/g, "").trim().slice(0, 4000); if(text.length < 20) return json(res, 400, {error: "Письмо слишком короткое"}); if(text.replace(/\s+/g, " ") === std.text.replace(/\s+/g, " ")) text = ""; }
            }
            await q(`UPDATE orders SET letter = $1, subject = $2, letter_ok = $3 WHERE id = $4`, [text, subject, now(), o.id]);
            await engine.note(o.id, b.reset ? "Менеджер вернул стандартное письмо" : `Менеджер изменил ${b.subject !== undefined && b.text !== undefined ? "тему и текст" : b.subject !== undefined ? "тему" : "текст"} письма (новые письма уйдут уже с правкой)`, who);
            const L = engine.letterFor({...o, letter: text, subject}); return json(res, 200, {ok: true, subject: L.subject, text: L.text});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/add-job$/))){            // владелец добавляет заказу ещё одну рассылку (без доплаты)
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            const b = await body(req, 2000);
            try { const r = await engine.addJob(o, {now: !!b.now, at: clean(b.at, 20)}); await engine.note(o.id, `Менеджер добавил рассылку №${r.m} (без доплаты), старт ${new Date(r.at).toLocaleString("ru-RU", {timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"})} МСК`, who); return json(res, 200, {ok: true, ...r}); }
            catch(e){ return json(res, 400, {error: e.message || "Не удалось"}); }
        }
        if(req.method === "POST" && (m = p.match(/^\/boxes\/([\w-]+)\/delete$/))){               // владелец удаляет ящик: на почтовом сервере и в базе
            const b = await one(`SELECT * FROM boxes WHERE id = $1`, [m[1]]); if(!b) return json(res, 404, {error: "нет ящика"});
            if(b.deleted_at) return json(res, 400, {error: "Ящик уже удалён"});
            try { await engine.deleteBox(b); } catch(e){ return json(res, 400, {error: "Не удалось удалить на почтовом сервере: " + String(e.message || e).slice(0, 200)}); }
            if(b.order_id) await engine.note(b.order_id, `Ящик ${b.email} удалён вручную (и на почтовом сервере)`, who);
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/boxes\/delete$/))){      // удалить все живые ящики заказа
            const rows = await q(`SELECT * FROM boxes WHERE order_id = $1 AND deleted_at IS NULL`, [m[1]]); let n = 0; const errs = [];
            for(const b of rows) try { await engine.deleteBox(b); n++; } catch(e){ errs.push(`${b.email}: ${String(e.message || e).slice(0, 120)}`); }
            if(n) await engine.note(m[1], `Менеджер удалил ящики заказа: ${n} (и на почтовом сервере)${errs.length ? "; ошибки: " + errs.join("; ").slice(0, 300) : ""}`, who);
            if(!n && errs.length) return json(res, 400, {error: errs.join("; ")});
            return json(res, 200, {ok: true, deleted: n, errs});
        }
        if(req.method === "POST" && (m = p.match(/^\/jobs\/([\w-]+)\/boxes$/))){                // владелец создаёт ещё ящики для идущей/приостановленной рассылки
            const j = await one(`SELECT * FROM jobs WHERE id = $1`, [m[1]]); if(!j) return json(res, 404, {error: "нет задания"});
            if(!["run", "pause"].includes(j.status)) return json(res, 400, {error: "Ящики создаются автоматически при старте рассылки; вручную — только для идущей или приостановленной"});
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [j.order_id]);
            let r; try { r = await engine.createBoxes(o, j); } catch(e){ return json(res, 400, {error: e.message}); }
            if(!r.ids.length) return json(res, 400, {error: "Ящики не созданы: " + (r.errs.join("; ") || "нет почтовых серверов")});
            await engine.note(o.id, `Менеджер создал ящики для рассылки №${j.m}: ${r.ids.length}${r.errs.length ? " (ошибки: " + r.errs.join("; ").slice(0, 200) + ")" : ""}`, who);
            return json(res, 200, {ok: true, created: r.ids.length, errs: r.errs});
        }
        if(req.method === "POST" && (m = p.match(/^\/orders\/([\w-]+)\/base$/))){          // владелец меняет базу заказа (в т.ч. на «Тест») — пока рассылка не стартовала
            const o = await one(`SELECT id, num, base, extra_base, status FROM orders WHERE id = $1`, [m[1]]); if(!o) return json(res, 404, {error: "нет заказа"});
            if(!o.base) return json(res, 400, {error: "У заказа нет рассылки"});
            const b = await body(req), nb = clean(b.base, 40), ex = clean(b.extra, 40);
            if(nb !== C.TEST_KEY && !C.baseOf(nb)) return json(res, 400, {error: "Неизвестная база"});
            if(ex && (ex === nb || ex === C.TEST_KEY || !C.baseOf(ex))) return json(res, 400, {error: "Неверная дополнительная база"});
            if(o.status === "cancelled") return json(res, 400, {error: "Заказ отменён"});
            if(Number((await one(`SELECT COUNT(*) AS n FROM queue WHERE job_id IN (SELECT id FROM jobs WHERE order_id = $1)`, [o.id])).n)) return json(res, 400, {error: "Рассылка уже началась — базу можно менять только до старта"});
            await q(`UPDATE orders SET base = $1, extra_base = $2 WHERE id = $3`, [nb, ex || null, o.id]);
            await engine.note(o.id, `База заказа изменена: «${C.baseName(o.base)}»${o.extra_base ? ` + «${C.baseName(o.extra_base)}»` : ""} → «${C.baseName(nb)}»${ex ? ` + «${C.baseName(ex)}»` : ""} (цена заказа не пересчитывается)`, who);
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && (m = p.match(/^\/jobs\/([\w-]+)\/postpone$/))){        // «рассылка перенесена»: дата + причина → клиенту письмо, пуш и плашка в кабинете
            const j = await one(`SELECT * FROM jobs WHERE id = $1`, [m[1]]); if(!j) return json(res, 404, {error: "нет задания"});
            const b = await body(req);
            try { const at = await engine.postponeJob(j, clean(b.at || b.date, 20), clean(b.reason, 500), who); return json(res, 200, {ok: true, at}); }
            catch(e){ return json(res, 400, {error: e.message || "Не удалось"}); }
        }
        if(req.method === "POST" && (m = p.match(/^\/jobs\/([\w-]+)\/time$/))){            // владелец ставит время старта ещё не начавшейся рассылки
            const j = await one(`SELECT * FROM jobs WHERE id = $1`, [m[1]]); if(!j) return json(res, 404, {error: "нет задания"});
            if(!["wait", "pause"].includes(j.status) || Number((await one(`SELECT COUNT(*) AS n FROM queue WHERE job_id = $1`, [j.id])).n)) return json(res, 400, {error: "Время можно менять только у рассылки, которая ещё не началась"});
            const o = await one(`SELECT * FROM orders WHERE id = $1`, [j.order_id]), b = await body(req);
            try {
                const at = b.now ? await engine.startJobNow(j) : await engine.setJobTime(o, j, clean(b.at, 20));
                await engine.note(o.id, `Менеджер поставил старт рассылки №${j.m}: ${new Date(at).toLocaleString("ru-RU", {timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"})} МСК (отправка — по будням 06:00–18:00)`, who);
                return json(res, 200, {ok: true, at});
            } catch(e){ return json(res, 400, {error: e.message || "Не удалось"}); }
        }
        if(req.method === "GET" && p === "/bases"){
            counts = null; const c = await getCounts();
            const tn = Number((await one(`SELECT COUNT(*) AS n FROM test_rows`)).n);
            return json(res, 200, {total: c.total, byBase: {...c.byBase, test: tn}, bases: C.BASES.map(b => ({key: b.key, name: b.name})), testName: C.baseName("test")});
        }
        /* служебная база «Тест»: адреса (e-mail + название) вписывает владелец; в реальные базы и на сайт не попадают, ставится только в карточке заказа */
        if(req.method === "GET" && p === "/bases/test") return json(res, 200, {rows: await q(`SELECT email, company FROM test_rows ORDER BY added_at, email`)});
        if(req.method === "POST" && p === "/bases/test"){
            const b = await body(req), seen = new Set(), rows = [];
            for(const l of String(b.text || "").replace(/^\ufeff/, "").split(/\r?\n/)){
                const f = l.split(/[,;\t]/).map(x => x.trim()), email = String(f[0] || "").toLowerCase();
                if(!EMAIL.test(email) || seen.has(email)) continue; seen.add(email); rows.push([email, clean(f.slice(1).join(" ").trim(), 120)]);
                if(rows.length >= 500) break;
            }
            await q(`DELETE FROM test_rows`);
            const t = now(); for(let i = 0; i < rows.length; i++) await q(`INSERT INTO test_rows(email, company, added_at) VALUES($1,$2,$3)`, [rows[i][0], rows[i][1], t + String(i).padStart(4, "0")]);
            return json(res, 200, {ok: true, n: rows.length});
        }
        /* выгрузка базы в CSV: по ключу базы (как её видит рассылка), «all» — все адреса, «test» — тестовая */
        if(req.method === "GET" && (m = p.match(/^\/bases\/([\w-]+)\.csv$/))){
            const key = m[1], cell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
            let rows, name;
            if(key === "test"){ rows = (await q(`SELECT email, company FROM test_rows ORDER BY added_at, email`)).map(r => ({...r, country: "", fleets: "", bases: "test"})); name = "Тест"; }
            else if(key === "all"){ rows = await q(`SELECT email, company, country, fleets, bases FROM base_rows ORDER BY email`); name = "Все"; }
            else if(C.baseOf(key)){ rows = (await q(`SELECT email, company, country, fleets, bases FROM base_rows ORDER BY email`)).filter(r => engine.hasBase(r, key)); name = C.baseOf(key).name; }
            else return json(res, 404, {error: "Нет такой базы"});
            const csv = "\ufeff" + ["email;company;country;fleets;bases"].concat(rows.map(r => [r.email, r.company, r.country, r.fleets, r.bases].map(cell).join(";"))).join("\r\n");
            return send(res, 200, csv, "text/csv; charset=utf-8", {"Content-Disposition": `attachment; filename="base-${key}.csv"; filename*=UTF-8''${encodeURIComponent("база-" + name + ".csv")}`, "Cache-Control": "no-store"});
        }
        if(req.method === "POST" && p === "/bases/ru-rescan"){            // добавить в базу «Россия» уже загруженные адреса российских компаний
            const rows = await q(`SELECT email, country, bases FROM base_rows`); let n = 0;
            for(const r of rows){
                if(String(r.bases || "").split(/[;,\s]+/).includes("rossiya") || !RU.isRu(r.email, r.country, "")) continue;
                await q(`UPDATE base_rows SET bases = $1 WHERE email = $2`, [String(r.bases || "").split(/[;,\s]+/).filter(Boolean).concat("rossiya").join(";"), r.email]); n++;
            }
            counts = null; return json(res, 200, {ok: true, added: n, total: rows.length});
        }
        if(req.method === "POST" && p === "/bases/import"){
            const b = await body(req), def = clean(b.base, 40), rows = parseBase(b.text, def);
            if(def && !C.baseOf(def) && def !== "tanker") return json(res, 400, {error: "Неизвестная база"});
            if(!rows.length) return json(res, 400, {error: "Не нашёл ни одного адреса. Нужен список e-mail (по одному в строке) или CSV с колонкой email и выбранная база."});
            let added = 0, updated = 0;
            for(const r of rows){
                if(/@deltamarinecrewing\.nl$/i.test(String(r.email)) && !["crew@deltamarinecrewing.nl", "ukraine@deltamarinecrewing.nl", "lithuania@deltamarinecrewing.nl"].includes(String(r.email).toLowerCase())) continue;      // 17.12: Delta Marine Crewing — только crew@ и ukraine@
                if(String(r.email).toLowerCase() === "ruslan@lerus-online.com" || /@seawell\.com\.ua$/i.test(String(r.email)) || /@bluemarineoffshore\.co\.uk$/i.test(String(r.email)) || String(r.email).toLowerCase() === "sylvia@proteamaritimeconnection.com" || ["chekanova.lg@pbtf.ru", "support@vos.com.ng", "milen.a@sirmargroup.com", "timesheets.aberdeen@atlasnextwave.com", "timesheets.bristol@atlasnextwave.com", "oncall@etpm.co.uk", "accounts@texorecruitment.co.uk", "uk.accounts@preciseconsultants.com", "ap@hydroeg.com", "privacyofficer@atlasnextwave.com", "info@eastwind.gr", "sara@crewandconcierge.com", "igodzhek@sgmship.ch", "jim.iskes@iskestugs.nl", "anne@blavatten.no", "kn@nesmaritime.no", "deck@crewandconcierge.com", "info@agrl.co.uk", "drilling@agrl.co.uk", "logistics@hydroeg.com", "operation.jakarta@atlasnextwave.com"].includes(String(r.email).toLowerCase())) continue;      // 10.12: убран из баз по просьбе владельца
                const ex = await one(`SELECT bases, company, country, fleets FROM base_rows WHERE email = $1`, [r.email]);
                if(!ex){ await q(`INSERT INTO base_rows(email, company, country, fleets, bases, added_at) VALUES($1,$2,$3,$4,$5,$6)`, [r.email, r.company, r.country, r.fleets, r.bases, now()]); added++; }
                else {
                    const merged = [...new Set(String(ex.bases || "").split(/[;,\s]+/).filter(Boolean).concat(r.bases.split(";")))].join(";");
                    await q(`UPDATE base_rows SET bases = $1, company = $2, country = $3, fleets = $4 WHERE email = $5`, [merged, ex.company || r.company, ex.country || r.country, ex.fleets || r.fleets, r.email]); updated++;
                }
            }
            counts = null; return json(res, 200, {ok: true, added, updated, rows: rows.length});
        }
        if(req.method === "POST" && p === "/bases/clear"){
            const b = await body(req); if(b.confirm !== "очистить") return json(res, 400, {error: "Для очистки введите слово «очистить»"});
            await q(`DELETE FROM base_rows`); counts = null; return json(res, 200, {ok: true});
        }
        /* ящики рассылки: где созданы и когда удалятся */
        if(req.method === "GET" && p === "/boxes"){
            const h = Number(env("BOX_DELETE_H")), hours = Number.isFinite(h) && h >= 0 && env("BOX_DELETE_H") !== "" ? h : 24;
            const rows = await q(`SELECT b.id, b.email, b.domain, b.host, b.active, b.sent, b.created_at, b.deleted_at, b.last_error, j.m, j.status AS jstatus, j.finished_at, j.start_at, o.num, o.first_name, o.last_name
                FROM boxes b LEFT JOIN jobs j ON j.id = b.job_id LEFT JOIN orders o ON o.id = b.order_id ORDER BY b.created_at DESC LIMIT 300`);
            for(const r of rows){
                r.delete_at = r.deleted_at ? null : (r.finished_at ? new Date(Date.parse(r.finished_at) + hours * 3600e3).toISOString() : null);
                r.state = r.deleted_at ? "deleted" : r.finished_at ? "ending" : r.jstatus === "pause" ? "paused" : "working";
            }
            return json(res, 200, {boxes: rows, hours, live: rows.filter(r => !r.deleted_at).length});
        }
        /* тест любого письма, которое получает клиент (и уведомления владельцу) */
        if(req.method === "POST" && p === "/mail-test"){
            const b = await body(req), to = clean(b.to, 120), tpl = clean(b.tpl, 30);
            if(!EMAIL.test(to)) return json(res, 400, {error: "Укажите e-mail, куда отправить тест"});
            let o = null; const num = Number(b.num);
            if(num) o = await one(`SELECT * FROM orders WHERE num = $1`, [num]);
            if(num && !o) return json(res, 404, {error: "Заказ №" + num + " не найден"});
            const cvT = tpl.endsWith("_cv"), name = tpl.replace(/_cv$/, "");
            const demo = {id: "demo", num: 9999, token: "demo-token-0000000", kind: cvT ? "cv" : "mailing", slug: "demo", title: cvT ? "Резюме" : "Рассылка разовая · Россия", base: cvT ? null : "rossiya", times: 1, price: 1439,
                status: "paid", first_name: "Иван", last_name: "Петров", email: to, position: "Второй помощник", vessel: "Танкеры, Балкеры", phone: "+7 900 123 45 67", cv_name: "cv.pdf", created_at: now(), schedule: JSON.stringify([new Date(Date.now() + 864e5).toISOString().slice(0, 10) + "T09:00"])};
            const ord = o ? {...o, email: to} : demo, job = {m: 1, total: 3703, sent: 3698, failed: 5};
            const L = engine.letterFor(ord);
            const map = {
                confirm: () => Mail.T.confirm(ord), paid: () => Mail.T.paid(ord), started: () => Mail.T.started(ord, job), finished: () => Mail.T.finished(ord, job),
                reply: () => Mail.T.reply(ord, "Здравствуйте! Это пример ответа менеджера по вашему заказу.", "", null), newReplies: () => Mail.T.newReplies(ord, 2),
                coverDraft: () => Mail.T.coverDraft(ord, L.subject, L.text), cvReady: () => Mail.T.cvReady(ord), expired: () => Mail.T.expired(ord), reviewAsk: () => Mail.T.reviewAsk(ord), nag: () => Mail.T.nag(ord, (o && engine.nagItems(ord).length) ? engine.nagItems(ord) : ["email", "cover"]), promo: () => Mail.T.promo(ord, "VR-DEMO23", engine.PROMO_PCT()),
                owner_order: () => { const t = ownerOrderText(ord); return Mail.send(to, `Заявка №${ord.num} — ${ord.title}`, ownerOrderHtml(ord, "🆕 Новая заявка Vreise.ru", [["Способ оплаты", "💳 Картой в рублях"], ["Банк", "выберет клиент на странице оплаты"], ["К оплате", Mail.rub(ord.price)], ["Статус", "ожидает оплаты"]]), t, undefined, false, ord.email); },
                claimed: () => Mail.T.claimed(ord),
                postponed: () => Mail.T.postponed(ord, {m: 1}, new Date(Date.now() + 2 * 864e5).toISOString(), "", false),
                postponed_run: () => Mail.T.postponed(ord, {m: 1}, new Date(Date.now() + 2 * 864e5).toISOString(), "", true),
                free: () => Mail.T.free(to, `Заказ №${ord.num} — сообщение от менеджера`, "Здравствуйте!\n\nЭто пример свободного письма менеджера по вашему заказу.\n\nС уважением,\nVreise.ru", null),
                owner_claimed: () => Mail.send(to, `Оплата №${ord.num} — Тинькофф — ${Mail.rub(ord.price)} — ${[ord.first_name, ord.last_name].filter(Boolean).join(" ")}`, ownerOrderHtml({...ord, pay_bank: "Тинькофф"}, "💳 Клиент сообщил об оплате", [["Способ оплаты", "💳 Картой в рублях"], ["Банк (куда перевёл)", `<b style="font-size:16px">Тинькофф</b>`, 1], ["К оплате", Mail.rub(ord.price)], ["Статус", "клиент нажал «Я оплатил(а)» — проверьте поступление"]]), undefined, undefined, false, ord.email),
                company_letter: async () => { const att = (ord.cv_b64 || ord.res_b64) ? await engine.cvAttach(ord) : null; return Mail.send(to, "[ТЕСТ] " + L.subject, null, L.text, att, false, ord.reply_to || ord.email); }};
            if(!map[name]) return json(res, 400, {error: "Неизвестное письмо"});
            const okSend = await map[name]();
            if(okSend === false) return json(res, 500, {error: "Письмо не ушло — проверьте системную почту (Серверы и настройки → Тест системной почты)"});
            return json(res, 200, {ok: true, demo: !o});
        }
        if(req.method === "GET" && p === "/servers"){
            const act = await q(`SELECT domain, COUNT(*) AS n, SUM(sent) AS sent FROM boxes WHERE deleted_at IS NULL AND active = 1 GROUP BY domain`);
            return json(res, 200, {servers: M.cfgs().map(c => ({domain: c.domain, host: c.smtp, port: c.port, skipped: !M.sendCfgs().some(x => x.domain === c.domain),
                boxes: Number((act.find(a => a.domain === c.domain) || {}).n || 0)})), system: M.sysOn(), owner: !!env("OWNER_EMAIL"), gap: Number(env("SEND_GAP_SEC")) || 20,
                pay: !!env("PAY_CARD"), phone: !!env("CONTACT_PHONE")});
        }
        if(req.method === "POST" && p === "/servers/test"){
            const b = await body(req), to = clean(b.to, 120);
            if(!EMAIL.test(to)) return json(res, 400, {error: "Укажите e-mail для теста"});
            const ipNote = async m => { if(/IP не разрешён|ключ API/.test(m)){ try { const ip = (await (await fetch("https://api.ipify.org", {signal: AbortSignal.timeout(5000)})).text()).trim(); if(/^[\d.:a-f]+$/i.test(ip)) m += `. Исходящий IP сайта сейчас: ${ip}`; } catch(x){} } return m; };
            const all = []; let bad = 0;                                   // проверяем каждый рабочий сервер рассылки по очереди (раньше — только первый)
            for(const c of M.sendCfgs()){
                try { await engine.testSend(to, c.domain); all.push("✅ " + c.domain); }
                catch(e){ bad++; all.push("❌ " + c.domain + ": " + await ipNote(String(e.message || e))); }
            }
            if(!all.length) return json(res, 500, {error: "не настроены почтовые серверы"});
            return bad ? json(res, 500, {error: all.join(" · ")}) : json(res, 200, {ok: true, domain: all.map(x => x.slice(2)).join(", ")});
        }
        if(req.method === "GET" && p === "/inbox"){
            const st = await one(`SELECT value FROM meta WHERE key = 'inbox_state'`); let state = null; try { state = JSON.parse(st?.value || "null"); } catch(e){}
            const rows = await q(`SELECT id, from_email, from_name, subject, text, kind, at, seen FROM inbox ORDER BY at DESC LIMIT 100`);
            return json(res, 200, {inbox: rows, unread: rows.filter(r => !Number(r.seen) && r.kind === "reply").length, state, box: env("SYS_SMTP_USER") || ""});
        }
        if(req.method === "POST" && p === "/inbox/read"){ const b = await body(req); if(b.id) await q(`UPDATE inbox SET seen = 1 WHERE id = $1`, [clean(b.id, 60)]); else await q(`UPDATE inbox SET seen = 1 WHERE seen = 0`); return json(res, 200, {ok: true}); }
        if(req.method === "POST" && p === "/inbox/delete"){ const b = await body(req); if(!b.id) return json(res, 400, {error: "id"}); await q(`DELETE FROM inbox WHERE id = $1`, [clean(b.id, 60)]); return json(res, 200, {ok: true}); }     // удаляется только из CRM, на почте письмо остаётся
        if(req.method === "POST" && p === "/inbox/refresh"){ await engine.pollInbox(); return json(res, 200, {ok: true}); }
        if(req.method === "GET" && p === "/letters"){
            return json(res, 200, {letters: await q(`SELECT id, at, to_email, subject, file_name, ok, error FROM crm_letters ORDER BY at DESC LIMIT 100`), from: env("SYS_SMTP_FROM") || env("SYS_SMTP_USER") || ""});
        }
        if(req.method === "POST" && p === "/letter"){
            const lb = await body(req, 14 * 1024 * 1024), to = clean(lb.to, 200).toLowerCase(), subject = clean(lb.subject, 200).replace(/[\r\n]+/g, " "), text = clean(lb.text, 20000);
            if(!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(to)) return json(res, 400, {error: "Укажите один корректный e-mail получателя"});
            if(!subject) return json(res, 400, {error: "Укажите тему письма"});
            if(!text) return json(res, 400, {error: "Напишите текст письма"});
            let attach = null;
            if(lb.file && lb.file.b64){
                const nm = clean(lb.file.name, 120) || "file", data = Buffer.from(String(lb.file.b64).replace(/^data:[^,]*,/, "").replace(/\s+/g, ""), "base64");
                if(!data.length || data.length > 8 * 1024 * 1024) return json(res, 400, {error: "Файл не принят (до 8 МБ)"});
                attach = {name: nm, mime: M.mimeOf(nm), data};
            }
            let err = null;
            try { await Mail.T.free(to, subject, text, attach); } catch(e){ err = String(e.message || e).slice(0, 300); }
            await q(`INSERT INTO crm_letters(id, at, to_email, subject, body, file_name, ok, error) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [uuid(), now(), to, subject, text, attach ? attach.name : null, err ? 0 : 1, err]);
            if(err) return json(res, 502, {error: "Письмо не ушло: " + err + ". Проверьте «Серверы и настройки» → «Тест системной почты»."});
            return json(res, 200, {ok: true});
        }
        if(req.method === "POST" && p === "/servers/test-system"){
            const b = await body(req), to = clean(b.to, 120);
            if(!EMAIL.test(to)) return json(res, 400, {error: "Укажите e-mail для теста"});
            const ok = await Mail.send(to, "Тест писем Vreise.ru", Mail.layout("Тест писем", "<p>Если вы видите это письмо, системная почта настроена верно.</p>"), "Если вы видите это письмо, системная почта настроена верно.");
            return json(res, ok ? 200 : 500, ok ? {ok: true} : {error: "Письмо не ушло — проверьте SYS_SMTP_* и логи"});
        }
        return json(res, 404, {error: "not found"});
    }

    /* ---------- маршрутизатор ---------- */
    const server = http.createServer((req, res) => SEC.als.run({ip: ipOf(req)}, async () => {
        try {
            const u = new URL(req.url, "http://x");
            if(await SEC.guard(req, res, u, send, P.notFound())) return;
            if(u.pathname === "/crm/login" && req.method === "POST"){
                if(!env("CRM_PASSWORD")) return json(res, 503, {error: "CRM_PASSWORD не задан в Railway"});
                if(SEC.loginLocked()) return json(res, 429, {error: "Вход временно закрыт, попробуйте через 15 минут"});
                if(limited("login:" + ipOf(req), 6, 600e3)) return json(res, 429, {error: "Слишком много попыток, подождите 10 минут"});
                const b = await body(req, 10000);
                if(!passOk(b.password || "")){ SEC.loginFail(ipOf(req)); await new Promise(r => setTimeout(r, 700)); return json(res, 401, {error: "Неверный пароль"}); }
                SEC.loginOk(ipOf(req), req.headers["user-agent"]);
                const exp = String(Date.now() + 7 * 864e5);
                res.setHeader("Set-Cookie", `vr_crm=${encodeURIComponent(exp + "." + sign(exp))}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${7 * 86400}${/^https/.test(Mail.siteUrl()) ? "; Secure" : ""}`);
                return json(res, 200, {ok: true});
            }
            if(u.pathname === "/crm/logout"){ res.setHeader("Set-Cookie", "vr_crm=; Path=/; Max-Age=0"); return redirect(res, "/crm"); }
            if(u.pathname === "/crm" || u.pathname === "/crm/") return send(res, 200, CRM.page(crmAuthed(req), !!env("CRM_PASSWORD")), "text/html; charset=utf-8", {"Cache-Control": "no-store", "X-Robots-Tag": "noindex"});
            if(u.pathname.startsWith("/crm/api/")){
                if(!crmAuthed(req)) return json(res, 401, {error: "Войдите в CRM"});
                if(req.method === "POST" && !/^https?:\/\/([^/]+)/.test(req.headers.origin || "http://" + req.headers.host)) return json(res, 403, {error: "origin"});
                return await crmApi(req, res, u);
            }
            if(u.pathname.startsWith("/api/hook/")){                         // управление заказами из админ-бота: по общему ключу, только список разрешённых действий
                const K = env("ADMIN_HOOK_KEY"), k = String(req.headers["x-hook-key"] || ""), ka = Buffer.from(k), kb = Buffer.from(K);
                if(K.length < 16 || ka.length !== kb.length || !crypto.timingSafeEqual(ka, kb)){ if(SEC.hit("hookbad:" + ipOf(req), 10, 3600e3)) SEC.ban(ipOf(req), "подбор ключа админ-бота"); return json(res, 403, {error: "key"}); }
                const rest = u.pathname.slice("/api/hook".length);
                if(req.method === "GET" && rest === "/day-load") return json(res, 200, {load: await DAYCAP.own("")});      // наши заказы по дням — для общего лимита дня
                if(req.method === "GET" && rest === "/crm-link") return json(res, 200, {link: SEC.link()});
                if(req.method === "POST" && rest === "/crm-rotate"){ await SEC.rotate(true); return json(res, 200, {link: SEC.link()}); }
                if(!/^\/(orders|orders\/[\w-]+|orders\/[\w-]+\/(confirm|cancel|hold|unhold|cab-msg|note|reply|email-ok|cover-skip|res-skip|start-skip|base|letter|cover-letter|add-job|result|cv|res|sent\.csv|files\.zip|ai-resume|ai-resume\.docx|ai-resume\.pdf|ai-resume\/reset|boxes\/delete|doc\/[\w-]+)|bases|bases\/test|bases\/[\w-]+\.csv|boxes|boxes\/[\w-]+\/delete|chats|chats\/[a-z0-9]{10,24}|chats\/[a-z0-9]{10,24}\/(reply|close)|jobs\/[\w-]+|jobs\/[\w-]+\/(pause|resume|stop|retry|time|boxes|postpone))$/.test(rest)) return json(res, 404, {error: "not found"});
                if(req.method === "GET" && /^\/jobs\/[\w-]+$/.test(rest)){ const j = await one(`SELECT id, order_id, m, status FROM jobs WHERE id = $1`, [rest.slice(6)]); return j ? json(res, 200, j) : json(res, 404, {error: "нет задания"}); }
                const u2 = new URL(u); u2.pathname = "/crm/api" + rest; u2.viaBot = true;
                return await crmApi(req, res, u2);
            }
            if(u.pathname.startsWith("/api/")) return await publicApi(req, res, u);
            if(req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "method not allowed", "text/plain");
            return await site(req, res, u);
        } catch(e){
            console.error("http:", req.method, req.url, e.stack);
            if(!res.headersSent) json(res, e.status || 500, {error: e.status ? e.message : "Ошибка сервера"}); else res.end();
        }
    }));
    server.requestTimeout = 60000;
    const port = Number(env("PORT")) || 3000;
    server.listen(port, () => { console.log(`✅ Vreise.ru на порту ${port} · БД: ${db.kind} · серверов рассылки: ${M.sendCfgs().length}`); engine.start(); refreshReviews(); });
    process.on("unhandledRejection", e => console.error("unhandled:", e && e.message || e));
})().catch(e => { console.error("СТАРТ НЕ УДАЛСЯ:", e); process.exit(1); });
