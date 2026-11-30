/* Квитанция об оплате заказа (решение владельца 30.11): PDF, который моряк скачивает в кабинете и по кнопке из письма «Оплата получена».
   Собирается из простого HTML через LibreOffice (тот же soffice, что конвертирует резюме); готовый файл кэшируется. */
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), {execFile} = require("child_process");
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const fmt = (iso, withTime) => new Date(iso).toLocaleString("ru-RU", {timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric", ...(withTime ? {hour: "2-digit", minute: "2-digit"} : {})});
const rub = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " ₽";
const canGet = o => !!o && ["paid", "in_progress", "done"].includes(o.status);          // квитанция — только когда оплата подтверждена

function html(o, env = process.env){
    const when = o.paid_at || o.claimed_at || o.created_at, name = [o.first_name, o.last_name].filter(Boolean).join(" ") || "—";
    const legal = env.LEGAL_NAME ? esc(env.LEGAL_NAME) + (env.LEGAL_INN ? `, ИНН ${esc(env.LEGAL_INN)}` : "") : "Vreise.ru";
    const row = (a, b) => `<tr><td width="34%" style="padding:9px 12px;border:1px solid #cfdde0;background:#f3f8f9;color:#4b6670;font-size:11pt">${a}</td><td style="padding:9px 12px;border:1px solid #cfdde0;font-size:12pt;color:#0A3340">${b}</td></tr>`;
    return `<!doctype html><html><head><meta charset="utf-8"><title>Квитанция №${esc(o.num)}</title></head><body style="font-family:'Liberation Sans',Arial,sans-serif;color:#10262c">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#0A3340;padding:16px 20px"><span style="color:#ffffff;font-size:22pt;font-weight:bold">Vreise</span><span style="color:#F2B705;font-size:13pt;font-weight:bold">.ru</span><br><span style="color:#b9d3da;font-size:10pt">Составление и рассылка резюме для моряков</span></td></tr><tr><td style="background:#F2B705;height:4px;font-size:2pt">&nbsp;</td></tr></table>
<p style="text-align:center;margin:26px 0 4px;font-size:20pt;font-weight:bold;color:#0A3340">Квитанция об оплате № ${esc(o.num)}</p>
<p style="text-align:center;margin:0 0 22px;font-size:11pt;color:#4b6670">от ${esc(fmt(when))}</p>
<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
${row("Услуга", esc(o.title))}${row("Номер заказа", "№ " + esc(o.num))}${row("Плательщик", esc(name))}${row("E-mail", esc(o.email))}${row("Дата оплаты", esc(fmt(when, true)) + " (МСК)")}${row("Способ оплаты", "Перевод на банковскую карту, рубли")}${row("Исполнитель", legal)}
</table>
<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr><td style="background:#eaf6ef;border:1px solid #b9dfc8;padding:14px 18px"><span style="font-size:11pt;color:#35604a">Оплачено</span><br><span style="font-size:24pt;font-weight:bold;color:#17806d">${rub(o.price)}</span></td></tr></table>
<p style="margin:22px 0 0;font-size:10pt;line-height:1.5;color:#5b727a">Квитанция подтверждает получение оплаты по заказу № ${esc(o.num)} на сайте Vreise.ru. Документ сформирован автоматически. Вопросы по заказу — в онлайн-чате на сайте.</p>
</body></html>`;
}

const cache = new Map(), busy = new Map();
function convert(htmlStr, env){
    return new Promise(resolve => {
        let dir; try { dir = fs.mkdtempSync(path.join(os.tmpdir(), "vrrc-")); } catch(e){ return resolve(null); }
        const inp = path.join(dir, "receipt.html"), done = r => { try { fs.rmSync(dir, {recursive: true, force: true}); } catch(e){} resolve(r); };
        try { fs.writeFileSync(inp, htmlStr); } catch(e){ return done(null); }
        execFile(env.SOFFICE || "soffice", ["--headless", "--norestore", "--convert-to", "pdf:writer_web_pdf_Export", "--outdir", dir, inp], {timeout: 90000, env: {...process.env, HOME: dir}}, err => {
            if(err){ console.error("Квитанция: PDF не собрался:", err.message); return done(null); }
            try { const b = fs.readFileSync(path.join(dir, "receipt.pdf")); done(b.slice(0, 4).toString() === "%PDF" ? b : null); } catch(e){ done(null); }
        });
    });
}
/* PDF квитанции (Buffer) или null, если LibreOffice недоступен */
async function pdf(o, env = process.env){
    const h = html(o, env), key = crypto.createHash("sha1").update(h).digest("hex");
    if(cache.has(key)) return cache.get(key);
    if(!busy.has(key)) busy.set(key, convert(h, env).then(r => { if(r) cache.set(key, r); if(cache.size > 100) cache.delete(cache.keys().next().value); busy.delete(key); return r; }));
    return busy.get(key);
}
module.exports = {canGet, html, pdf};
