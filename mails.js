"use strict";
/* Письма клиентам и владельцу — только на русском. Отправка через SYS_SMTP_* (mailer.sendSystem). */
const M = require("./mailer.js");
const {env} = M;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const siteUrl = () => (env("SITE_URL") || (env("RAILWAY_PUBLIC_DOMAIN") ? "https://" + env("RAILWAY_PUBLIC_DOMAIN") : "http://localhost:" + (env("PORT") || 3000))).replace(/\/+$/, "");
const phone = () => env("CONTACT_PHONE") || "";
const digits = () => phone().replace(/\D/g, "");

function layout(title, body, btn, url){
    const site = siteUrl(), host = site.replace(/^https?:\/\//, "");
    const A = "text-decoration:none;color:#ffffff", mailTo = String(env("SYS_SMTP_FROM") || env("SYS_SMTP_USER") || "").replace(/^.*<([^>]+)>.*$/, "$1").trim();
    const pill = (href, ico, label, bg) => href ? `<td style="padding:0 8px 0 0"><a href="${esc(href)}" style="display:inline-block;background:${bg};color:#ffffff;text-decoration:none;font-weight:bold;font-size:13px;padding:8px 14px 8px 10px;border-radius:999px"><img src="${esc(site)}/static/mail-${ico}.png" width="18" height="18" alt="" style="vertical-align:middle;border:0;margin-right:6px">${label}</a></td>` : "";
    const pills = pill(mailTo ? "mailto:" + mailTo : "", "mail", "Почта", "#0F4C5C");
    return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>ul,ol{list-style-position:inside;padding:0;margin:12px 0}</style></head><body style="margin:0;background:#eef3f4;font-family:Arial,Helvetica,sans-serif;color:#10262c">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#eef3f4;padding:24px 12px"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td align="center" style="background:#0A3340;padding:22px 28px 18px;text-align:center">
<table cellpadding="0" cellspacing="0" align="center"><tr>
<td valign="middle" style="padding-right:14px"><a href="${esc(site)}" style="${A}"><img src="${esc(site)}/static/icon-192.png" width="52" height="52" alt="Vreise.ru" style="display:block;border:0;border-radius:50%"></a></td>
<td valign="middle" style="text-align:left"><a href="${esc(site)}" style="${A};font-size:26px;font-weight:bold;letter-spacing:.3px;line-height:1.1;display:block">Vreise<span style="color:#F2B705;font-size:16px">.ru</span></a>
<div style="color:#b9d3da;font-size:13px;line-height:1.4;margin-top:4px">Составление и рассылка резюме для моряков</div></td>
</tr></table></td></tr>
<tr><td style="background:#F2B705;height:4px;line-height:4px;font-size:0">&nbsp;</td></tr>
<tr><td align="center" style="padding:28px;text-align:center">
<h2 style="margin:0 0 14px;font-size:20px;color:#0A3340;text-align:center">${esc(title)}</h2>
<div style="font-size:15px;line-height:1.6;text-align:center">${body}</div>
${btn && url ? `<p style="margin:24px 0 4px;text-align:center"><a href="${esc(url)}" style="background:#F2B705;color:#1b1500;text-decoration:none;font-weight:bold;padding:13px 24px;border-radius:999px;display:inline-block">${esc(btn)}</a></p>` : ""}
</td></tr>
<tr><td align="center" style="text-align:center;padding:20px 28px 22px;background:#f6f9fa;color:#5b727a;font-size:12.5px;line-height:1.6;border-top:1px solid #e3ebee">
<b style="color:#0A3340">Vreise.ru</b> — составление резюме и рассылка его в крюинговые компании.<br>
Сайт: <a href="${esc(site)}" style="color:#0F4C5C;font-weight:bold;text-decoration:none">${esc(host)}</a>
${pills ? `<table cellpadding="0" cellspacing="0" align="center" style="margin:14px auto 0"><tr>${pills}</tr></table>` : ""}</td></tr>
</table></td></tr></table></body></html>`;
}
const strip = h => String(h).replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\n{3,}/g, "\n\n").trim();

/* журнал писем клиентам (CRM → «Письма»): что, кому, когда ушло; открыл (пиксель) и нажал кнопку (переход через /t/c/<id>) — основа для будущих автоцепочек */
let LOGGER = null; const setLog = l => { LOGGER = l; };
async function toClient(to, title, body, btn, url, attach, strict){
    let id = null, link = url;
    if(LOGGER){ try { id = await LOGGER.add({to, title, btn, url}); if(id && url) link = `${siteUrl()}/t/c/${id}`; } catch(e){ id = null; link = url; } }
    let html = layout(title, body, btn, link);
    if(id) html = html.replace("</body>", `<img src="${esc(siteUrl())}/t/o/${id}.gif" width="1" height="1" alt="" style="display:none;border:0"></body>`);
    try {
        const ok = await send(to, title, html, strip(body) + (url ? `\n\n${btn}: ${url}` : ""), attach, strict);
        if(id && ok === false) LOGGER.fail(id, "письмо не ушло").catch(() => {});
        return ok;
    } catch(e){ if(id) LOGGER.fail(id, e.message).catch(() => {}); throw e; }
}
async function send(to, subject, html, text, attach, strict, replyTo){
    try { await M.sendSystem(to, subject, text || strip(html), html, replyTo, attach); return true; }
    catch(e){ console.error("✉️ письмо не ушло:", to, e.message); if(strict) throw e; return false; }
}

const rub = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " ₽";
const orderLink = o => `${siteUrl()}/o/${o.token}`;

const T = {
    confirm: o => toClient(o.email, `Подтвердите e-mail — заказ №${o.num} принят`,
        `<p>Здравствуйте, ${esc(o.first_name || "")}!</p><p>Мы приняли ваш заказ <b>№${o.num}</b>: ${esc(o.title)}.<br>Сумма к оплате: <b>${rub(o.price)}</b>.</p>
         <p><b>Подтвердите, пожалуйста, что этот адрес ваш.</b> Это нужно для того, чтобы мы были уверены, что вы не совершили ошибку при заказе!${o.kind === "mailing" ? " Без подтверждения рассылка не начнётся. После подтверждения откроется личный кабинет — рассылка запустится сама в выбранное вами время, нажимать ничего не нужно (письмо или тему при желании можно поменять там же)." : ""}</p>
         <p>Ваш личный кабинет — страница заказа: <a href="${orderLink(o)}">${orderLink(o)}</a>. Вход без пароля, ссылка персональная — сохраните это письмо. В кабинете видны статус, статистика рассылки и ответы компаний.</p>
         <p>Оплатить заказ можно на странице заказа — реквизиты и сумма там. После перевода нажмите «Я оплатил(а)», мы проверим платёж и начнём работу.</p>`, "Подтвердить e-mail", `${orderLink(o)}/confirm`),
    paid: o => toClient(o.email, `Оплата заказа №${o.num} получена`,
        (o.kind === "cv"
            ? `<p>Спасибо! Оплата заказа <b>№${o.num}</b> получена. Резюме будет готово в течение 6 часов — мы пришлём его на эту почту и добавим на страницу заказа.</p>`
            : `<p>Спасибо! Оплата заказа <b>№${o.num}</b> получена. Рассылка вашего резюме скоро начнётся. Все отправленные письма будут видны на странице заказа.</p>
               <p>Ответы компаний придут прямо на вашу почту <b>${esc(o.email)}</b>, а также в личный кабинет!</p>`)
        + `<p style="margin:18px 0 0">Квитанция об оплате готова — её можно скачать в PDF:</p><p style="margin:10px 0 0"><a href="${esc(orderLink(o))}/receipt" style="background:#ffffff;color:#0A3340;text-decoration:none;font-weight:bold;padding:11px 22px;border-radius:999px;display:inline-block;border:2px solid #0A3340">🧾 Скачать квитанцию</a></p>`, "Личный кабинет", orderLink(o)),
    started: (o, j) => toClient(o.email, `Рассылка №${j.m} по заказу №${o.num} началась`,
        (() => { const P = require("./plan.js"), cal = P.calc(Date.now(), j.total, require("./catalog.js").sameDay(o)), act = cal.act, end = cal.end;
            return `<p>Рассылка вашего резюме началась: ${j.total} адресов. Письма уходят постепенно, чтобы не попасть в спам.</p>
         <p>Отправка займёт около <b>${P.hoursText(act)}</b>: письма уходят по будням с 06:00 до 18:00 по Москве, поэтому плановое окончание — <b>${P.fmtMsk(end)} МСК</b>.</p><p>Ответы компаний приходят на вашу почту <b>${esc(o.reply_to || o.email)}</b>, а статистику и ответы можно смотреть в личном кабинете.</p>`; })(), "Личный кабинет", orderLink(o)),
    finished: (o, j) => toClient(o.email, `Рассылка по заказу №${o.num} завершена ✅`,
        `<p>Здравствуйте, ${esc(o.first_name || "")}! Рассылка вашего резюме завершена.</p>
         <table width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0"><tr><td align="center" style="background:#eef8f3;border:1px solid #c5e6d3;border-radius:16px;padding:22px 16px">
           <div style="font-size:13px;letter-spacing:1px;text-transform:uppercase;color:#2f7a55;font-weight:bold">Рассылка №${j.m} · завершена</div>
           <div style="font-size:46px;line-height:1.15;font-weight:bold;color:#0A3340;margin:6px 0 2px">${Number(j.sent).toLocaleString("ru-RU")}</div>
           <div style="font-size:15px;color:#0A3340">${(() => { const n = Number(j.sent), m = n % 100, k = n % 10; return m > 10 && m < 20 ? "компаний получили" : k === 1 ? "компания получила" : k >= 2 && k <= 4 ? "компании получили" : "компаний получили"; })()} ваше резюме</div>
         </td></tr></table>
         <p>Ответы компаний приходят на <b>${esc(o.reply_to || o.email)}</b> и появляются в личном кабинете — мы сообщим, как только придёт письмо.</p>
         ${Number(o.times) > Number(j.m) ? `<p>Следующая рассылка по вашему заказу пройдёт в выбранную вами дату — расписание в личном кабинете.</p>` : ""}`, "Личный кабинет", orderLink(o)),
    /* решение владельца 30.11: в письме только уведомление «новое сообщение от администрации» и кнопка в кабинет; сам текст — в кабинете (блок «Сообщения от администрации») */
    reply: (o, text, subject, attach) => toClient(o.email, `Новое сообщение от администрации сайта — заказ №${o.num}`,
        `<p>Здравствуйте, ${esc(o.first_name || "")}!</p><p>У вас новое сообщение от администрации сайта по заказу №${o.num}.</p><p>Прочитать его можно в личном кабинете.</p>${attach ? `<p style="color:#5b727a;font-size:13.5px">К сообщению приложен файл.</p>` : ""}`, "Личный кабинет", orderLink(o), attach, true),
    free: (to, subject, text, attach) => toClient(to, subject, String(text).split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join(""), null, null, attach, true),
    newReplies: (o, n, live = n) => toClient(o.email, live ? `Ответ компании по заказу №${o.num}` : `Автоответы компаний по заказу №${o.num}`,
        `<p>Здравствуйте, ${esc(o.first_name || "")}!</p><p>${live ? `На вашу рассылку пришл${n === 1 ? "о новое письмо" : "и новые письма"} от компаний (${n}${n > live ? `, из них ${live} — живые ответы` : ""}).` : `На вашу рассылку пришли автоответы компаний (${n}): «получено», «нет на месте» и т. п. Это нормально — письма дошли.`} Прочитать ${n === 1 ? "его" : "их"} можно в личном кабинете.</p>
         <p style="color:#5b727a;font-size:13.5px">Отвечать компаниям лучше со своей личной почты — на ту, с которой вам написали.</p>`, "Открыть ответы", orderLink(o)),
    coverDraft: (o, subject, text) => toClient(o.email, `Ваше персональное письмо готово — подтвердите, заказ №${o.num}`,
        `<p>Здравствуйте, ${esc(o.first_name || "")}!</p><p>Мы составили для вас персональное сопроводительное письмо. Вот как оно выглядит:</p>
         <div style="margin:16px 0;padding:16px 18px;border:1px solid #d5e3e6;border-radius:12px;background:#f6fafb"><div style="font-size:13px;color:#5b727a">Тема письма</div><div style="font-weight:700;margin:2px 0 12px">${esc(subject)}</div><div style="font-size:13px;color:#5b727a">Текст письма</div><div style="margin-top:4px">${esc(text).replace(/\n/g, "<br>")}</div></div>
         <p><b>Рассылка начнётся только после вашего подтверждения.</b> Откройте личный кабинет, проверьте письмо и нажмите «Подтвердить». Нужны правки — поправьте текст там же или напишите менеджеру.</p>`, "Проверить и подтвердить", orderLink(o)),
    postponed: (o, j, iso, reason, started) => { const d = new Date(iso), f = o2 => d.toLocaleString("ru-RU", o2),
        day = f({timeZone: "Europe/Moscow", weekday: "long", day: "numeric", month: "long", year: "numeric"}), tm = f({timeZone: "Europe/Moscow", hour: "2-digit", minute: "2-digit"});
        return toClient(o.email, `Рассылка №${j.m} по заказу №${o.num} перенесена на ${f({timeZone: "Europe/Moscow", day: "numeric", month: "long"})}`,
        `<p>Здравствуйте, ${esc(o.first_name || "")}!</p><p>Мы перенесли рассылку <b>№${j.m}</b> по вашему заказу <b>№${o.num}</b>.</p>
         <div style="margin:16px 0;padding:16px 18px;border:1px solid #d5e3e6;border-radius:12px;background:#f6fafb"><div style="font-size:13px;color:#5b727a">Новая дата ${started ? "продолжения" : "старта"}</div><div style="font-weight:700;font-size:18px;margin-top:2px">${esc(day)}, с ${tm} по Москве</div></div>
         ${reason ? `<p><b>Причина:</b> ${esc(reason)}</p>` : ""}
         <p>${started ? "Рассылка поставлена на паузу и продолжится сама с того места, где остановилась." : "Рассылка начнётся сама в указанный день."} Делать ничего не нужно — письма уходят только по будням с 06:00 до 18:00 по Москве, небольшими порциями. Оплата за заказ сохраняется, платить повторно не нужно.</p>
         <p>Новая дата уже указана в личном кабинете. Если она вам не подходит — напишите нам в чате на сайте, подберём другую.</p>`, "Личный кабинет", orderLink(o)); },
    claimed: o => toClient(o.email, `Платёж по заказу №${o.num} на проверке`,
        `<p>Здравствуйте, ${esc(o.first_name || "")}!</p><p>Спасибо! Мы получили ваше сообщение об оплате заказа <b>№${o.num}</b> и уже проверяем платёж. Как только увидим перевод — сразу подтвердим заказ и напишем вам.</p>
         <div style="margin:16px 0;padding:14px 18px;border-radius:12px;background:#eef8f5;border:1px solid #bfe0d6"><b>🕖 Если вы оплатили после 19:00 по Москве</b>, платёж может быть подтверждён на следующий день — <b>до 10:00 по Москве</b>. Это обычный порядок: платежи мы проверяем вручную.</div>
         <p>Переживать не нужно: заказ закреплён за вами, всю информацию вы видите в личном кабинете. Никаких действий от вас больше не требуется — статус обновится сам, а мы пришлём письмо.</p>`, "Личный кабинет", orderLink(o)),
    expired: o => toClient(o.email, `Заказ №${o.num} отменён — оплата не поступила`,
        `<p>Здравствуйте, ${esc(o.first_name || "")}!</p><p>Мы не получили оплату по заказу <b>№${o.num}</b> (${esc(o.title)}) в течение 12 часов, поэтому заказ отменён и удалён. Деньги с вас не списывались.</p>
         <p>Если вы всё ещё хотите заказать услугу — оформите заказ заново, это займёт пару минут. Если вы уже оплатили, но заказ отменился, напишите нам в чате на сайте — мы всё проверим.</p>`, "Оформить повторно", `${siteUrl()}/order${o.slug ? "?s=" + encodeURIComponent(o.slug) : ""}`),
    reviewAsk: o => toClient(o.email, `Как всё прошло? Оставьте отзыв — заказ №${o.num}`,
        `<p>Здравствуйте, ${esc(o.first_name || "")}!</p><p>Прошло несколько дней после вашего заказа <b>№${o.num}</b> — ${o.kind === "cv" ? "резюме" : "рассылки резюме"}. Нам важно знать, как всё прошло и что можно сделать лучше.</p>
         <p>Оставьте, пожалуйста, отзыв на сайте — это займёт минуту. Он появится на сайте после проверки, имя — только имя и первая буква фамилии.</p>`, "Оставить отзыв", `${siteUrl()}/reviews?o=${o.token}`),
    promo: (o, code, pct) => toClient(o.email, `Ваш персональный промокод −${pct}% — Vreise.ru`,
        `<p>Здравствуйте, ${esc(o.first_name || "")}!</p><p>Рассылка по заказу <b>№${o.num}</b> завершена. Спасибо, что выбрали нас! Дарим вам персональный промокод на скидку <b>${pct}%</b> на любую услугу сайта — рассылку резюме или составление резюме.</p>
         <table width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0"><tr><td align="center" style="background:#fff8e1;border:2px dashed #F2B705;border-radius:16px;padding:20px 16px"><div style="font-size:13px;color:#6b5a1a">Ваш промокод</div><div style="font-size:30px;font-weight:bold;letter-spacing:3px;color:#0A3340;margin:6px 0">${esc(code)}</div><div style="font-size:13px;color:#6b5a1a">скидка ${pct}% · на один заказ</div></td></tr></table>
         <p>Как применить: на странице заказа введите промокод в поле «Промокод» и нажмите «Применить» — сумма пересчитается. Промокод персональный: он действует только при заказе на ваш e-mail <b>${esc(o.email)}</b> и используется один раз.</p>`,
        "Оформить заказ со скидкой", `${siteUrl()}/order?promo=${encodeURIComponent(code)}`),
    /* ежедневное напоминание в 14:00 МСК: рассылка не стартует, пока клиент не подтвердил e-mail / письмо / резюме / не прикрепил файл */
    nag: (o, items) => {
        const L = {
            email: `<b>✉️ E-mail не подтверждён.</b> Нажмите кнопку «Подтвердить e-mail» в нашем первом письме (проверьте папку «Спам») или кнопку внизу этого письма.`,
            cover: `<b>💌 Персональное сопроводительное письмо не подтверждено.</b> Откройте личный кабинет, прочитайте письмо и нажмите «Подтвердить» (или напишите, что исправить).`,
            resume: `<b>📄 Готовое резюме не подтверждено.</b> Откройте личный кабинет, скачайте и проверьте резюме, затем нажмите «Подтвердить резюме» (или напишите, что исправить).`,
            file: `<b>📎 Не прикреплён файл резюме.</b> Загрузите ваше резюме в личном кабинете — без него рассылка не начнётся.`,
        };
        const list = items.filter(k => L[k]).map(k => `<p style="margin:12px 0;padding:12px 14px;background:#fff8e6;border:1px solid #f1dfa6;border-radius:10px">${L[k]}</p>`).join("");
        const first = items.includes("email");
        return toClient(o.email, `Рассылка по заказу №${o.num} не начнётся — нужно ваше подтверждение`,
            `<p>Здравствуйте, ${esc(o.first_name || "")}!</p><p>Вы оформили заказ <b>№${o.num}</b> (${esc(o.title)}), но <b>рассылка вашего резюме пока не стартует</b> — не всё подтверждено:</p>
             ${list}
             <p><b>Без этого рассылка не начнётся.</b> Как только всё будет подтверждено, она стартует сама в выбранное вами время (по будням с 06:00 до 18:00 по Москве).</p>
             <p style="color:#5b727a;font-size:13px">Это напоминание приходит раз в день, пока всё не подтверждено. Есть вопросы — напишите нам в чате на сайте.</p>`,
            first ? "Подтвердить e-mail" : "Личный кабинет", first ? `${orderLink(o)}/confirm` : orderLink(o));
    },
    cvReady: o => toClient(o.email, `Резюме по заказу №${o.num} готово${o.base ? " — проверьте и подтвердите" : ""}`,
        o.base ? `<p>Ваше резюме готово. Скачать его можно в личном кабинете — нажмите кнопку ниже и внимательно проверьте.</p>
         <p><b>Рассылка начнётся только после вашего подтверждения:</b> всё верно — нажмите в кабинете «Подтвердить резюме». Нужна правка — напишите нам там же внизу страницы, одна правка входит в стоимость.</p>
         ${o.email_ok ? "" : `<p style="color:#8a5a00">Также рассылка не начнётся, пока не подтверждён ваш e-mail — нажмите кнопку в нашем первом письме.</p>`}`
        : `<p>Ваше резюме готово — скачать файл можно в личном кабинете. Если нужна правка, напишите нам: одна правка входит в стоимость.</p>`, "Личный кабинет", orderLink(o))
};

/* уведомление владельцу: в админ-бот (если заданы ADMIN_HOOK_URL и ADMIN_HOOK_KEY); письмо на OWNER_EMAIL — только с withEmail (заявка о новом заказе). Клиентам бот нигде не показывается. */
async function toBot(text, id){
    const url = env("ADMIN_HOOK_URL"), key = env("ADMIN_HOOK_KEY"); if(!url || key.length < 16) return;
    try { const r = await fetch(url, {method: "POST", headers: {"Content-Type": "application/json", "x-hook-key": key}, body: JSON.stringify({text: String(text).slice(0, 3500), id: id || ""}), signal: AbortSignal.timeout(15000)}); if(!r.ok) console.error("admin-hook:", r.status); }
    catch(e){ console.error("admin-hook:", e.message); }
}
async function owner(text, id, withEmail = false, html = "", replyTo = undefined, subject = ""){        // решение владельца 26.11: всё — только в админ-бот; на почту — одна заявка (новый заказ, withEmail = true)
    toBot(text, id);
    const subj = subject || text.split("\n")[0].slice(0, 120);
    if(withEmail && env("OWNER_EMAIL")) await send(env("OWNER_EMAIL"), subj, html || `<pre style="font:14px/1.5 Arial,sans-serif;white-space:pre-wrap">${esc(text)}</pre>`, text, undefined, false, replyTo).catch(() => {});
    console.log("🔔", text.replace(/\n/g, " | "));
}

module.exports = {setLog, toBot, esc, siteUrl, phone, rub, orderLink, T, owner, send, layout};
