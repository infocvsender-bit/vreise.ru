"use strict";
/* Страницы сайта (HTML на сервере). Только русский язык. */
const C = require("./catalog.js");
const {esc, siteUrl, rub} = require("./mails.js");
const B = require("./blog.js");
const V = (String(process.env.RAILWAY_GIT_COMMIT_SHA || "").slice(0, 8)) || String(Date.now());
const env = k => String(process.env[k] || "").trim();

const POSITIONS = ["Master", "Chief Officer", "Second Officer", "Third Officer", "DPO", "SDPO", "Chief Engineer", "Second Engineer", "Third Engineer", "Fourth Engineer", "ETO", "Electrician",
    "Bosun", "AB", "OS", "Crane Operator", "Deck Cadet", "Engine Cadet", "Motorman", "Fitter", "Welder", "Wiper", "Oiler", "Cook", "Steward", "Messman", "Medic"];
const schedNote = day => `<details class="schnote"><summary>Как идёт рассылка</summary><p>Время московское. Старт — с 06:00 до 18:00. Письма уходят по будням с 06:00 до 18:00. <span data-sn="day"${day ? "" : " hidden"}>Ваша база небольшая и идёт не менее 6 часов: при старте до 12:00 всё уходит в тот же день; при старте с 08:00 и позже письма делятся между днём старта и следующим рабочим днём (с 06:00).</span><span data-sn="std"${day ? " hidden" : ""}>Если старт до 08:00 — вся рассылка уходит в тот же день до 18:00. При старте с 08:00 и позже письма делятся поровну на два рабочих дня: часть уходит в день старта до 18:00, остальные — на следующий рабочий день с 06:00. Дольше двух рабочих дней рассылка не идёт.</span> Дату старта можно выбрать только на будний день (пн–пт): в выходные письма не отправляются, вторая половина рассылки при необходимости продолжается в понедельник.</p></details>`;
const VESSELS = ["Offshore vessels", "Container ships", "Tankers (oil, products, chemicals)", "Gas carriers (LPG / LNG)", "Bulk carriers", "General cargo", "Ro-Ro / ferries", "Passenger ships", "Yachts", "Any vessel type"];   // 04.12 (решение владельца): виды судов и должности в формах — на английском

const ld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const ORG = () => ({"@type": "Organization", "@id": siteUrl() + "/#org", name: "Vreise.ru", url: siteUrl() + "/", logo: {"@type": "ImageObject", url: siteUrl() + "/static/icon-192.png", width: 192, height: 192}, areaServed: "RU", availableLanguage: "ru"});
/* Общая «шапка» страницы: title, description, keywords, canonical, hreflang, Open Graph, Twitter, JSON-LD (всё на русском). */
function shell({title, desc, body, path = "/", hero = "", noindex = false, scripts = "", keywords = "", ogType = "website", published = "", modified = "", jsonld = [], image = null}){
    const url = siteUrl() + path, img = siteUrl() + (image ? image.src : "/static/hero.jpg"), alt = image ? image.alt : "Vreise.ru — рассылка резюме моряков в крюинговые компании", iw = image ? image.w : 1500, ih = image ? image.h : 1303;
    return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${keywords ? `\n<meta name="keywords" content="${esc(keywords)}">` : ""}
<meta name="author" content="Vreise.ru"><meta name="format-detection" content="telephone=no">
${noindex ? '<meta name="robots" content="noindex,nofollow">' : `<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"><link rel="canonical" href="${esc(url)}"><link rel="alternate" hreflang="ru" href="${esc(url)}"><link rel="alternate" hreflang="x-default" href="${esc(url)}">`}
<meta property="og:type" content="${ogType}"><meta property="og:site_name" content="Vreise.ru"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}"><meta property="og:locale" content="ru_RU">
<meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="${iw}"><meta property="og:image:height" content="${ih}"><meta property="og:image:alt" content="${esc(alt)}">${published ? `<meta property="article:published_time" content="${esc(published)}"><meta property="article:modified_time" content="${esc(modified || published)}"><meta property="article:author" content="Vreise.ru"><meta property="article:section" content="Блог для моряков">` : ""}
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}"><meta name="twitter:image:alt" content="${esc(alt)}">
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="/static/favicon.png"><link rel="icon" type="image/png" sizes="192x192" href="/static/icon-192.png"><link rel="apple-touch-icon" href="/static/icon-192.png"><meta name="theme-color" content="#0A3340">
<link rel="stylesheet" href="/static/style.css?v=${V}">${noindex ? "" : jsonld.map(ld).join("")}</head><body>
${hero}${body}
${footer()}
<script>window.__vr=${JSON.stringify({}).replace(/</g, "\\u003c")}</script><script src="/static/assistant.js?v=${V}" defer></script>
${scripts}</body></html>`;
}

const logo = `<a class="brand" href="/"><img src="/static/logo.svg" alt="" width="44" height="44"><span>Vreise<i>.ru</i></span></a>`;
/* Нижняя часть сайта: описание, разделы, статьи блога, документы и чат. Без телефонов, мессенджеров и ФИО владельца. */
const FOOT_BLOG = [["kak-sostavit-rezyume-moryaka", "Как собрать резюме по шагам"], ["soprovoditelnoe-pismo-moryaka", "Сопроводительное письмо: три шаблона"], ["kak-napisat-v-kryuing", "Письмо в крюинг: тема и вложение"], ["gde-iskat-rabotu-moryaku", "План поиска работы на 4 недели"]];
const footer = () => `<footer class="f"><div class="c">
<div class="fg">
<div class="fb">${logo}<p>Рассылка резюме моряков в крюинговые компании и резюме. Вы выбираете базу, дату и время старта, а ход рассылки смотрите в личном кабинете.</p><ul class="fchips"><li>Без регистрации и паролей</li><li>Оплата картой в рублях</li></ul></div>
<div><h4>Сервис</h4><ul><li><a href="/#services">Услуги и цены</a></li><li><a href="/#how">Как это работает</a></li><li><a href="/#pay">Оплата</a></li>${HAS_REVIEWS ? '<li><a href="/reviews">Отзывы</a></li>' : ""}<li><a href="/order?s=reziume-standart">Резюме</a></li><li><a href="/#contacts">Контакты</a></li></ul></div>
<div><h4>Блог</h4><ul>${FOOT_BLOG.filter(([sl]) => B.A[sl]).map(([sl, t]) => `<li><a href="/blog/${sl}">${esc(t)}</a></li>`).join("")}<li><a class="all" href="/blog">Все статьи →</a></li></ul></div>
<div><h4>Документы и помощь</h4><ul><li><a href="/policy">Политика конфиденциальности</a></li><li><a href="/offer">Публичная оферта</a></li><li><a href="/offer#refund">Условия возврата</a></li></ul><div class="fbtn"><button class="btn gold sm" type="button" onclick="window.VRAsst&&VRAsst.open()">Открыть чат</button><button class="btn line sm" type="button" onclick="window.VRAsst&&VRAsst.open('mgr')">Менеджеру</button></div></div>
</div>
<div class="fl"><span>© ${new Date().getFullYear()} Vreise.ru</span><span class="fnote">Мы доставляем резюме компаниям, но не гарантируем трудоустройство и ответы: решение принимает работодатель.</span><a href="#" onclick="window.scrollTo({top:0,behavior:'smooth'});return false">Наверх ↑</a></div>
</div></footer>`;
const navTop = (full = true) => `<nav class="top">${logo}<span class="sp"></span>${full ? `<a class="l" href="/#services">Услуги</a><a class="l" href="/#how">Как это работает</a><a class="l" href="/#pay">Оплата</a><a class="l" href="/blog">Блог</a><a class="l" href="/#contacts">Контакты</a>`  : ""}${full ? `<a class="btn gold sm" href="/order">Заказать рассылку</a>` : `<a class="btn gold sm" href="/#services">← Главное меню</a>`}</nav>`;


/* ---------- отзывы (только настоящие: моряк оставляет сам в личном кабинете, владелец одобряет в CRM) ---------- */
let HAS_REVIEWS = false;
const setReviews = n => { HAS_REVIEWS = Number(n) > 0; };
const starsHtml = n => `<span class="rv-st" aria-label="Оценка ${n} из 5">${"★".repeat(n)}<i>${"★".repeat(5 - n)}</i></span>`;
const reviewCard = r => `<article class="rv-card"><div class="rv-h"><div><b>${esc(r.name)}</b>${r.position ? ` <span class="rv-pos">· ${esc(r.position)}</span>` : ""}</div>${starsHtml(Number(r.stars) || 5)}</div><p>${esc(r.text)}</p></article>`;
const reviewsSection = list => !list.length ? "" : `<section class="sec alt" id="reviews"><div class="c"><div class="kick">Отзывы</div><h2>Отзывы клиентов</h2>
<p class="sub">Эти отзывы моряки оставили сами — в личном кабинете после выполненного заказа.</p>
<div class="rv-car" data-rv><div class="rv-track">${list.map(reviewCard).join("")}</div>
<div class="rv-nav"><button type="button" class="rv-prev" aria-label="Назад">‹</button><button type="button" class="rv-next" aria-label="Вперёд">›</button></div></div>
<p style="text-align:center;margin:18px 0 0"><a class="rv-all" href="/reviews">Все отзывы →</a></p></div></section>`;
function reviewsPage(list, ask = null){
    const askHtml = !ask ? "" : ask.state === "done" ? `<div class="panel"><h3>⭐ Спасибо за отзыв!</h3><p class="hint" style="margin:0">Ваш отзыв получен и появится на сайте после проверки.</p></div>`
        : ask.state === "form" ? `<div class="panel" id="rvBox"><h3>⭐ Оставьте отзыв</h3><p class="hint" style="margin:0 0 12px">Расскажите, как всё прошло. Отзыв появится на сайте после проверки; имя — только имя и первая буква фамилии.</p>
<form id="rvForm"><div class="rv-pick" id="rvStars" role="radiogroup" aria-label="Оценка">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-s="${n}" aria-label="${n}">★</button>`).join("")}</div><input type="hidden" id="rvVal" value="0">
<label class="f" style="margin-top:12px">Ваш отзыв<textarea class="in" id="rvText" maxlength="1500" style="min-height:120px" placeholder="Что понравилось, что получилось, что можно улучшить"></textarea></label>
<div style="margin-top:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><button class="btn gold sm" id="rvGo" type="submit">Отправить отзыв</button><span class="hint" id="rvMsg"></span></div></form></div>`
        : `<div class="panel"><h3>⭐ Отзыв</h3><p class="hint" style="margin:0">Оставить отзыв можно, когда заказ будет выполнен. Мы пришлём ссылку на почту.</p></div>`;
    const body = `<div class="page">${crumbsHtml([["/", "Главная"], [null, "Отзывы"]])}<h1>Отзывы клиентов</h1>
<p class="sub">Эти отзывы моряки оставили сами — по ссылке из письма после выполненного заказа. Мы публикуем только отзывы наших клиентов.</p>
${askHtml}
${list.length ? `<div class="rv-grid">${list.map(reviewCard).join("")}</div>` : `<p class="hint">Пока отзывов нет — они появятся здесь после первых выполненных заказов.</p>`}
<p style="margin-top:26px"><a class="btn gold" href="/order">Оформить заказ</a></p></div>`;
    return shell({title: "Отзывы клиентов — Vreise.ru", desc: "Отзывы моряков о рассылке резюме и составлении резюме на Vreise.ru: оставлены клиентами после выполненного заказа.", path: "/reviews", noindex: !list.length || !!ask,
        hero: `<header class="hero short">${navTop(false)}</header>`, body, scripts: ask && ask.state === "form" ? `<script>window.__tok=${JSON.stringify(ask.token)}</script><script src="/static/order.js?v=${V}" defer></script>` : "", jsonld: [crumbLd([["/", "Главная"], ["/reviews", "Отзывы"]]), {"@context": "https://schema.org", ...ORG()}]});
}

/* ---------- главная ---------- */
const plAddr = n => { const a = n % 10, b = n % 100; return (a === 1 && b !== 11) ? "адрес" : (a >= 2 && a <= 4 && (b < 12 || b > 14)) ? "адреса" : "адресов"; };
const numFmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
const addrCount = n => n > 0 ? `${numFmt(n)}\u00a0${plAddr(n)}` : "";
function home(counts, reviews = []){
    const n = counts && counts.byBase || {};
    const minP = Math.min(...C.BASES.map(b => C.priceOf(b, 1)));
    const faqList = [
        ["Сколько стоит рассылка резюме моряка?", `Цена зависит от базы и количества рассылок: разовая рассылка стоит от ${rub(minP)}. Актуальные цены по каждой базе указаны в разделе «Услуги» выше. Оплата картой в рублях.`],
        ["Куда приходят ответы компаний?", "На ту почту, которую вы указали в заказе. В письме компании видят ваше имя, а ответ уходит прямо вам."],
        ["Можно ли исключить некоторые компании?", "Да. При оформлении заказа впишите названия компаний или домены — мы не будем им писать."],
        ["Какое сопроводительное письмо уйдёт?", "Стандартное письмо уже готово: оно составляется по вашим данным — на русском для российской базы и на английском для остальных. В личном кабинете вы видите его целиком и можете переписать тему и текст как угодно до старта рассылки. Пока вы ничего не меняли, уйдёт стандартное письмо."],
        ["Что есть в личном кабинете?", "Страница вашего заказа по личной ссылке, без регистрации и пароля. На ней: оплата и статус заказа; ход каждой рассылки; список компаний, куда уже ушло письмо; тема и сопроводительное письмо, которые можно поправить; для резюме — готовый файл; и чат с менеджером, если что-то непонятно."],
        ["Как быстро начнётся рассылка?", "В выбранные вами дату и время, но не раньше подтверждения оплаты. Письма уходят постепенно по будням с 06:00 до 18:00 по Москве. Если старт до 08:00 — вся рассылка уходит в тот же день до 18:00; при старте с 08:00 и позже письма делятся поровну на два рабочих дня (день старта и следующий рабочий). Дольше двух рабочих дней рассылка не идёт, паузы между письмами небольшие — так письма не попадают в спам."],
        ["Что нужно для резюме?", "Заполните форму с вашими данными и приложите документы или старое резюме. Готовое резюме придёт на почту и появится на странице заказа в течение 6 часов после оплаты."],
        ["Гарантируете ли вы трудоустройство?", "Нет. Мы доставляем ваше резюме компаниям, которые набирают экипажи, но решение о найме принимает работодатель, и ответы компаний не гарантируются."],
        ["Можно ли вернуть деньги?", "Да, но только до старта услуги: пока не отправлено первое письмо рассылки и не начата работа над резюме, возвращаем всю сумму. После старта возврат не производится. Напишите нам в чат на сайте с номером заказа."],
        ["Сколько заказов вы принимаете в день?", "Не больше 10 заказов в сутки, чтобы выполнять каждый внимательно. Если лимит на сегодня исчерпан, форма заказа временно закрыта, а приём откроется в 00:00 по Москве."],
        ["Как оплатить заказ?", "Переводом на банковскую карту в рублях. После оформления заказа вы увидите сумму и реквизиты, платёж проверяем вручную и запускаем работу."]
    ];
    const svg = d => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const LOOK = {   // у каждой базы свой цвет и значок
        rossiya: ["#ef6a5b", "#cf3f33", svg('<path d="M12 21s-6-5.3-6-10a6 6 0 1112 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>')],
        ofsor: ["#f5b50a", "#e08300", svg('<path d="M4 10h16M6 10v10M18 10v10M6 15h12M9 10V5h6v5"/>')],
        tanker: ["#2fb59f", "#188470", svg('<path d="M3 15h18l-2 4H5l-2-4zM6 15v-5h7v5M13 12h5v3"/>')],
        evropa: ["#5b8def", "#2e56c4", svg('<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4l-5.3 3 1.2-6-4.5-4.1 6-.7L12 3z"/>')],
        "ofsor-evropa": ["#9b6cf6", "#6c3fd2", svg('<circle cx="12" cy="5" r="2"/><path d="M12 7v14M5 14a7 7 0 0014 0M8.5 11h7"/>')],
        mir: ["#3fc27a", "#1f9150", svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>')],
        "mir-ofsor": ["#1b8aa3", "#0a3340", svg('<circle cx="12" cy="9.5" r="6.5"/><path d="M5.5 9.5h13M12 3c2 2 2 11 0 13M12 3c-2 2-2 11 0 13M3 20c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/>')]
    }, topKey = C.BASES.reduce((a, b) => (n[b.key] || 0) > (n[a.key] || 0) ? b : a, C.BASES[0]).key, hasN = C.BASES.some(b => n[b.key] > 0);
    const rows = C.BASES.map((b, i) => `<li class="pc" id="s-${b.key}" style="--ac:${(LOOK[b.key] || LOOK.mir)[0]};--ac2:${(LOOK[b.key] || LOOK.mir)[1]}" data-p="${b.prices.map((_, k) => C.priceOf(b, k + 1)).join(",")}" data-b="${b.key}">
      ${hasN && b.key === topKey ? `<span class="pc-rib">Максимум охвата</span>` : ""}
      <div class="pc-top"><span class="pc-ic">${(LOOK[b.key] || LOOK.mir)[2]}</span><h4>${esc(b.name)}</h4></div><p class="pc-note">${esc(b.note)}</p>
      ${n[b.key] > 0 ? `<div class="pc-cnt"><b>${numFmt(n[b.key])}</b><span>адресов в базе</span></div>` : `<div class="pc-cnt"></div>`}
      <div class="pc-foot"><div class="pc-n"><span>Рассылок:</span><div class="pc-seg" role="group" aria-label="Количество рассылок"><button type="button" data-n="1" class="on">1</button><button type="button" data-n="2">2</button><button type="button" data-n="3">3</button></div></div><div class="pc-pr"><div class="pc-price" data-price>${rub(C.priceOf(b, 1))}</div><s class="pc-old" data-old hidden></s><small data-note>за 1 рассылку</small></div><div class="pc-save" data-save hidden></div><a class="btn gold" data-order href="/order?s=${C.SERVICES.find(s => s.base === b.key && s.times === 1).slug}">Заказать</a><a class="pc-more" href="#included">Что входит в заказ</a></div></li>`).join("");
    const hero = `<header class="hero">${navTop()}<div class="wrap"><div>
<div class="pill"><b></b>Онлайн-сервис для моряков</div>
<h1>Ваше резюме — <span>сразу в крюинговые компании</span></h1>
<p class="lead">Выберите базу, загрузите резюме — мы разошлём его в нужные компании и пришлём отчёт о рассылке. Сопроводительное письмо входит в услугу, а резюме составим с нуля.</p>
<div class="cta"><a class="btn gold" href="#services">Выбрать рассылку</a><a class="btn line" href="#resume">Составить резюме · ${rub(C.cvPrice())}</a></div>
<div class="facts"><div><b>${C.BASES.length} баз</b>Европа · Офшор<br>Танкеры · Мир</div><div><b>Статистика</b>и статус в личном<br>кабинете</div><div><b>от ${rub(Math.min(...C.BASES.map(b => C.priceOf(b, 1))))}</b>оплата картой<br>в рублях</div></div>
</div><div class="photo"><img src="/static/hero.jpg" alt="Морская платформа и судно снабжения" width="1500" height="1303" fetchpriority="high">
<div class="glass g1"><span class="ic">✉️</span><div><b>Рассылка резюме</b>крюинговым компаниям и судовладельцам по всему миру</div></div>
<div class="glass g2"><a class="chip on" href="#s-ofsor">Офшор</a><a class="chip" href="#s-tanker">Танкеры</a><a class="chip" href="#s-evropa">Европа</a><a class="chip" href="#s-mir">Мир</a></div></div></div></header>`;
    const body = `<section class="sec" id="services"><div class="c">
<div class="shead"><div class="kick">Услуги</div><h2>Рассылка резюме по базам</h2>
<p class="sub">Выберите базу и количество рассылок. Письма уходят от вашего имени, а ответы компаний приходят на вашу почту и в личный кабинет!</p>
<ul class="perks"><li><span>✉️</span>Письма от вашего имени</li><li><span>📬</span>Ответы — на почту и в кабинет</li><li><span>🕐</span>Рассылка по будням, 06:00–18:00 МСК</li></ul></div>
<div class="board" id="board"><ul class="pcs">${rows}
<li class="pc cvc" id="resume" style="--ac:#f0c24a;--ac2:#c98b12">
<div class="pc-top"><span class="pc-ic">${svg('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>')}</span><h4>Составление резюме</h4></div>
<p class="pc-note">Составим резюме с нуля в международном формате (Application Form) по вашим данным и документам: оформим морской стаж, документы и сертификаты.</p>
<div class="pc-cnt"><b>6 часов</b><span>до готовности после оплаты</span></div>
<div class="pc-foot"><div class="pc-pr"><div class="pc-price">${rub(C.cvPrice())}</div><small>Word и PDF · одна бесплатная правка</small></div>
<a class="btn gold" href="/order?s=${C.CV.slug}">Заказать резюме</a>
<button class="btn line rexbtn" type="button" data-rex>👁 Как выглядит резюме</button>
<details class="cvmore"><summary class="pc-more">Что входит в резюме</summary><ul>${C.CV.bullets.map(b => `<li>${esc(b)}</li>`).join("")}</ul></details></div></li></ul></div>
<div class="lb" id="rexlb" hidden role="dialog" aria-modal="true" aria-label="Пример резюме"><div class="lb-in"><button class="lb-x" type="button" aria-label="Закрыть">✕</button>
<div class="lb-note">Пример резюме · вымышленные данные</div><div class="lb-pages"><img data-src="/static/resume-example-1.jpg?v=2" alt="Пример резюме, страница 1" width="1240" height="1754" draggable="false"><img data-src="/static/resume-example-2.jpg?v=2" alt="Пример резюме, страница 2" width="1240" height="1754" draggable="false"></div></div></div>
<div class="included" id="included"><h3>Что входит в заказ?</h3><ul>
<li>Рассылка вашего резюме по выбранной базе компаний</li><li>Сопроводительное письмо — своё или готовое</li><li>Личный кабинет: ход рассылки и отправленные письма</li><li>Тему и письмо можно поменять в любой момент</li><li>Возможность заменить резюме</li><li>Можно исключить ненужные компании</li><li>Ответы компаний — в кабинете и на вашу почту</li><li>Вопросы менеджеру — прямо из кабинета</li></ul></div>

</div></section>
<section class="sec alt" id="how"><div class="c"><div class="kick">Как это работает</div><h2>Четыре шага до рассылки</h2><p class="sub">Никакой регистрации и паролей — всё по ссылке из письма.</p>
<ol class="steps"><li><b>Выберите базу</b><span>Европа, Офшор, Танкеры, Мир или сочетание — и число рассылок.</span></li>
<li><b>Загрузите резюме</b><span>Укажите должность и типы судов, при желании — своё письмо и компании-исключения. Письмо всегда можно проверить в кабинете.</span></li>
<li><b>Оплатите картой</b><span>Переводом на карту в рублях. Мы проверяем платёж и подтверждаем заказ.</span></li>
<li><b>Получите отчёт</b><span>На странице заказа видно, куда ушли письма. Ответы приходят вам на почту.</span></li></ol></div></section>
<section class="sec" id="pay"><div class="c"><div class="pay"><div><div class="kick">Оплата</div><h2>Картой, в рублях</h2>
<p class="sub" style="margin-bottom:0">После оформления заказа вы увидите сумму и реквизиты карты для перевода. Платёж проверяем вручную и сразу запускаем работу.</p></div>
<div class="note"><p><b>Что входит в стоимость.</b> Рассылка по выбранной базе, сопроводительное письмо, статистика и статус рассылки в личном кабинете.</p>
<details class="datesd"><summary>Даты рассылок — как это работает</summary><p>Дату и время старта каждой рассылки вы выбираете при оформлении заказа: сегодня — если заказ оформлен в будний день до 12:00 по Москве; старт — до 13:00 по Москве (если выбрать время позже 13:00, рассылка не успеет начаться в этот день и перенесётся на следующий рабочий день), иначе — с завтрашнего дня; старт с 06:00 до 18:00 по Москве. Если рассылок две или три, между ними должен пройти минимум один день (первая 26.11 — вторая не раньше 28.11), чтобы рассылку не приняли за спам. Письма уходят по будням с 06:00 до 18:00: если старт до 08:00 — вся рассылка уходит в тот же день до 18:00, при старте с 08:00 и позже письма делятся поровну на два рабочих дня (день старта и следующий рабочий); больше двух рабочих дней рассылка не идёт; в выходные перерыв — продолжение в понедельник.</p></details></div></div></div></section>
${reviewsSection(reviews)}
<section class="sec${reviews.length ? "" : " alt"}"><div class="c faq"><div class="kick">Вопросы</div><h2>Коротко о главном</h2><details class="faqall"><summary>Показать все вопросы (${faqList.length})</summary><div style="margin-top:14px">
${faqList.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("\n")}
</div></details></div></section>
<section class="sec" id="blog"><div class="c"><div class="kick">Блог для моряков</div><h2>Полезное перед отправкой резюме</h2><p class="sub">Как составить резюме, написать в крюинг и не наделать ошибок — короткие практические статьи.</p>
<div class="bl-grid">${B.SLUGS.slice(0, 3).map(sl => `<a class="bl-card" href="/blog/${sl}"><h3>${esc(B.A[sl].h1)}</h3><p>${esc(B.A[sl].lead)}</p><b>Читать →</b></a>`).join("")}</div>
<p style="margin-top:22px"><a class="btn ghost" href="/blog">Все статьи блога →</a></p></div></section>
<section class="sec" id="contacts"><div class="c"><div class="contacts"><div><h2>Остались вопросы?</h2><p>Спросите онлайн-помощника — он ответит сразу, а живой менеджер ответит прямо в этом же чате.</p></div>
<div class="btns"><button class="btn gold" type="button" onclick="window.VRAsst&&VRAsst.open()">Открыть чат</button><button class="btn line" type="button" onclick="window.VRAsst&&VRAsst.open('mgr')">Написать менеджеру</button></div></div></div></section>`;
    const scripts = `<script src="/static/site.js?v=${V}" defer></script>`;
    const offers = C.BASES.map(b => ({"@type": "Offer", name: `Рассылка резюме · база «${b.name}»`, description: b.note, price: String(C.priceOf(b, 1)), priceCurrency: "RUB", availability: "https://schema.org/InStock", url: siteUrl() + "/order?s=" + C.SERVICES.find(x => x.base === b.key && x.times === 1).slug}));
    return shell({title: "Рассылка резюме моряков в крюинговые компании — Vreise.ru",
        desc: "Рассылка резюме моряков по базам крюингов и судовладельцев: Европа, Офшор, Танкеры, Мир. Сопроводительное письмо, отчёт и ответы компаний в личном кабинете. Резюме с нуля. Оплата картой в рублях.",
        keywords: "рассылка резюме моряков, резюме моряка, крюинговые компании, работа для моряков, рассылка резюме в крюинг, отправить резюме в крюинг, база крюингов, сопроводительное письмо моряка, составление резюме моряка, офшор, танкеры, работа на судне",
        hero, body, scripts, jsonld: [
            {"@context": "https://schema.org", "@graph": [ORG(), {"@type": "WebSite", "@id": siteUrl() + "/#site", url: siteUrl() + "/", name: "Vreise.ru", inLanguage: "ru-RU", publisher: {"@id": siteUrl() + "/#org"}}]},
            {"@context": "https://schema.org", "@type": "Service", name: "Рассылка резюме моряков в крюинговые компании", serviceType: "Рассылка резюме", provider: {"@id": siteUrl() + "/#org"}, areaServed: "RU", audience: {"@type": "Audience", audienceType: "Моряки"}, offers,
                description: "Рассылка резюме и сопроводительного письма по базам крюинговых компаний и судовладельцев: Европа, Офшор, Танкеры, Мир. Отчёт и ответы компаний — в личном кабинете."},
            {"@context": "https://schema.org", "@type": "Service", name: "Составление резюме моряка", serviceType: "Составление резюме", provider: {"@id": siteUrl() + "/#org"}, areaServed: "RU", offers: {"@type": "Offer", price: String(C.cvPrice()), priceCurrency: "RUB", availability: "https://schema.org/InStock", url: siteUrl() + "/order?s=" + C.CV.slug}},
            {"@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqList.map(([q, a]) => ({"@type": "Question", name: q, acceptedAnswer: {"@type": "Answer", text: a}}))}]});
}

/* ---------- форма заказа ---------- */
const ENGLISH = ["Elementary", "Pre-Intermediate", "Intermediate", "Upper-Intermediate", "Advanced"];
const chips = (name, list, max, ph) => `<div class="msel" data-chips="${name}"${max ? ` data-max="${max}"` : ""} data-ph="${esc(ph)}"><button type="button" class="ms-btn">${esc(ph)}</button><div class="ms-pop" hidden><div class="ms-tip">Отметьте нужное${max ? ` (до ${max})` : ""} и нажмите «Выбрать»</div>${list.map(x => `<label><input type="checkbox" value="${esc(x)}"><span>${esc(x)}</span></label>`).join("")}<button type="button" class="btn gold ms-done">✅ Выбрать</button></div></div>`;
/* Форма заказа резюме: те же поля, что нужны для международной анкеты (Application Form) */
const coverModal = () => `<div class="modal" id="coverModal" data-price="${C.coverPrice()}" hidden role="dialog" aria-modal="true" aria-labelledby="cvmT"><div class="mbox">
<div class="mico">💌</div><h3 id="cvmT">Добавить персональное сопроводительное письмо?</h3>
<p>Составим письмо лично под вас: с вашей должностью, опытом и сильными сторонами. Стоимость — <b>${rub(C.coverPrice())}</b>. Итого к оплате будет <b id="coverTotal"></b>.</p>
<p class="hint" id="coverStd">Если нажмёте «Нет», рассылка уйдёт со стандартным письмом — таким, как у большинства заказчиков. Его всегда можно поменять в личном кабинете.</p>
<p class="hint" id="coverOk">Персональное письмо мы пришлём вам на подтверждение — рассылка начнётся после вашего «Подтвердить».</p>
<div class="macts"><button type="button" class="btn gold" id="coverYes">Да, добавить за ${rub(C.coverPrice())}</button><button type="button" class="btn line" id="coverNo">Нет, без письма</button></div>
<button type="button" class="mback" id="coverBack">← Вернуться к форме</button></div></div>`;

const promoPanel = () => `<details class="panel promo" id="promoBox"><summary>🎟 Есть промокод?</summary><div class="promo-row"><input class="in" id="promo" type="text" maxlength="30" autocomplete="off" autocapitalize="characters" placeholder="VR-XXXXXX"><button class="btn line sm" type="button" id="promoGo" style="color:var(--deep);border-color:#9fb6bb">Применить</button></div><p class="hint" id="promoMsg" style="margin:8px 0 0">Промокод персональный: действует только на e-mail, на который он выдан.</p></details>`;
function orderFormCv(counts){
    const r = (id, label, extra = "", req = true) => `<label class="f">${label}${req ? ' <i class="rq">*</i>' : ""}<input class="in" id="${id}" ${extra}></label>`;
    const body = `<div class="page"><h1>Заказ резюме</h1>
<p class="sub">Заполните анкету или просто прикрепите резюме — анкету мы заполним сами. По вашим данным составим резюме по международному образцу (Application Form). Поля со звёздочкой обязательны.</p>
<form id="f" novalidate><div class="err" id="err" hidden></div>
<input type="hidden" id="slug" value="${C.CV.slug}" data-price="${C.cvPrice()}">
<div class="panel"><h3>Услуга</h3><p class="hint" style="margin-top:0">${esc(C.CV.title)} · <b>${rub(C.cvPrice())}</b></p><p class="hint" style="margin:8px 0 0"><a href="/static/resume-example.pdf?v=2" target="_blank" rel="noopener">👁 Посмотреть пример готового резюме</a></p></div>
<details class="panel autofill"><summary>⚡ Не хотите заполнять вручную?</summary>
<p class="hint" style="margin-top:10px">Прикрепите <b>один файл</b> с вашим резюме — PDF, Word (.doc, .docx) или Excel (.xls, .xlsx); подойдут также фото или скан. Мы прочитаем его и заполним анкету сами. Вам останется проверить данные и дописать то, чего в резюме нет.</p>
<input class="in" type="file" id="autoFile" accept=".pdf,.doc,.docx,.xls,.xlsx,.odt,.txt,.rtf,.jpg,.jpeg,.png,.webp"><div class="hint" id="autoMsg" style="margin-top:8px"></div></details>
<div class="panel"><h3>👤 Основные данные</h3><div class="grid2">
${r("first", "Имя (на английском)", 'autocomplete="given-name" placeholder="Ivan" lang="en"')}
${r("last", "Фамилия (на английском)", 'autocomplete="family-name" placeholder="Petrov" lang="en"')}
<label class="f">E-mail <i class="rq">*</i><small> — сюда придут письма и готовое резюме</small><input class="in" id="email" type="email" autocomplete="email"></label>
${r("phone", "Телефон", 'type="tel" autocomplete="tel" placeholder="+7 900 000 00 00"')}
</div>
<div class="fld"><div class="lbl">Должность <i class="rq">*</i> <small>— до 3-х</small></div><input type="hidden" id="position">${chips("position", POSITIONS.concat(["Other"]), 3, "Select position")}
<input class="in" id="positionOther" placeholder="Укажите вашу должность" hidden></div>
<div class="fld"><div class="lbl">Предпочитаемый вид судов <i class="rq">*</i> <small>— до 5 типов</small></div><input type="hidden" id="vessel">${chips("vessel", VESSELS, 5, "Select vessel types")}</div>
<div class="grid2" style="margin-top:16px">
<label class="f">Ссылка на LinkedIn<input class="in" id="linkedin" placeholder="https://linkedin.com/in/…"></label>
<div class="fld" style="margin:0"><div class="lbl">Мессенджеры на этом номере <i class="rq">*</i></div><div class="chips" id="msgs"><label><input type="checkbox" name="msg" value="WhatsApp"><span>WhatsApp</span></label><label><input type="checkbox" name="msg" value="Telegram"><span>Telegram</span></label><label><input type="checkbox" name="msg" value="Viber"><span>Viber</span></label></div></div>
${r("location", "Ваше местонахождение", 'placeholder="Город, страна"')}
${r("dob", "Дата рождения", 'type="date"')}</div></div>
<div class="panel"><h3>⚓ Профессиональные данные</h3><div class="grid2">
<label class="f">Уровень английского <i class="rq">*</i><select class="in" id="english"><option value="">Выберите уровень</option>${ENGLISH.map(x => `<option>${x}</option>`).join("")}</select></label>
<label class="f">Минимальная зарплата (USD)<input class="in" id="minSalary" inputmode="numeric" placeholder="например, 6500"></label></div>
<div style="margin-top:16px">${r("school", "Учебное заведение", 'placeholder="Название, город, годы обучения"')}</div>
<div style="margin-top:16px">${r("vesselExp", "На каких судах у вас есть опыт", 'placeholder="например, PSV, AHTS, Bulk Carrier"')}</div>
<div style="margin-top:16px">${r("engines", "Опыт с двигателями (для механиков)", 'placeholder="MAN B&amp;W, Wärtsilä, Caterpillar…"', false)}</div></div>
<div class="panel"><h3>📏 Физические параметры</h3><div class="grid5">
${r("eyes", "Цвет глаз")}${r("height", "Рост (см)", 'inputmode="numeric"')}${r("weight", "Вес (кг)", 'inputmode="numeric"')}${r("overall", "Размер робы", 'placeholder="L, 52…"')}${r("shoe", "Размер обуви", 'inputmode="numeric"')}</div></div>
<div class="panel"><h3>👨‍👩‍👧 Ближайший родственник</h3><div class="grid3">
${r("nokName", "Имя Фамилия")}${r("nokRel", "Кем приходится", 'placeholder="жена, мать…"')}${r("nokPhone", "Телефон родственника", 'type="tel" placeholder="+7 …"')}</div></div>
<div class="panel"><h3>📎 Документы</h3>
<label class="f">Старое резюме, паспорт моряка, дипломы, сертификаты<small> — по желанию: можно выбрать сразу несколько файлов (PDF, Word, Excel, JPG, PNG…), до 15 МБ каждый, не больше 25 файлов</small>
<input class="in" type="file" id="docs" multiple accept=".pdf,.doc,.docx,.rtf,.odt,.xls,.xlsx,.ods,.txt,.jpg,.jpeg,.png,.webp"></label>
<div id="docList" class="doclist"></div>
<p class="hint docsnote">📌 <b>Прикрепите все ваши документы!</b> Либо старое резюме, либо документы, по которым мы составим новое: паспорт моряка, дипломы, сертификаты, медкомиссия, визы, а также мореходная книжка — по ней мы берём ваш опыт работы на судах (суда, должности, сроки). Чем больше файлов — тем точнее и полнее получится резюме.</p>
<div style="margin-top:16px"><label class="f">Дополнительно<small> — по желанию: опыт, пожелания к резюме</small><textarea class="in" id="comment" style="min-height:110px"></textarea></label></div></div>
<div class="panel addon"><h3>➕ Добавить рассылку резюме <span class="badge">−${C.discPct()}%</span></h3>
<p class="hint" style="margin-top:0">Разошлём готовое резюме в крюинговые компании со скидкой ${C.discPct()}%. Рассылка стартует сама, как только резюме будет готово и вы подтвердите e-mail.</p>
<label class="f">База и количество рассылок<select class="in" id="addBase"><option value="" data-p="0">Не нужна</option>${C.BASES.map(b => `<optgroup label="${esc(b.name)}${(counts && counts.byBase && counts.byBase[b.key] > 0) ? " · " + addrCount(counts.byBase[b.key]) : ""}">${[1, 2, 3].map(n => `<option value="${b.key}:${n}" data-day="${b.day ? 1 : 0}" data-p="${C.addonPrice(C.priceOf(b, n))}">${C.TIMES[n - 1]} — ${numFmt(C.priceOf(b, n))} ₽ → ${numFmt(C.addonPrice(C.priceOf(b, n)))} ₽</option>`).join("")}</optgroup>`).join("")}</select></label>
<div id="addMore" hidden style="margin-top:14px"><div class="lbl" style="font-weight:700;color:var(--deep);margin-bottom:8px">📅 Дата и время рассылки</div><div id="sched"></div><div class="hint" style="margin:8px 0 14px">${schedNote(false)}</div><label class="f">Исключить компании<small> — по желанию, по одному в строке. Можно указать название компании, но лучше домен — так точнее: например, <b>@marlownavigation.com</b></small><textarea class="in" id="exclude" style="min-height:80px" placeholder="@marlownavigation.com"></textarea></label></div></div>
${promoPanel()}
<div class="panel"><label class="check"><input type="checkbox" id="agree" required><span>Я принимаю условия <a href="/offer" target="_blank">публичной оферты</a> и согласен(на) на обработку персональных данных согласно <a href="/policy" target="_blank">политике конфиденциальности</a>.</span></label></div>
<input type="text" id="hp" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
<div class="sum"><div>К оплате<br><b id="total">${rub(C.cvPrice())}</b></div><button class="btn gold" id="go" type="submit">Оформить заказ</button></div></form></div>${coverModal()}`;
    return shell({title: "Заказ резюме — Vreise.ru", desc: "Оформление заказа на Vreise.ru", path: "/order", noindex: true,
        hero: `<header class="hero short">${navTop(false)}</header>`, body, scripts: `<script src="/static/order.js?v=${V}" defer></script><script src="/static/datepick.js?v=${V}" defer></script>`});
}

/* Если дневной лимит заказов исчерпан (closedMsg), сверху показывается плашка, а кнопка «Оформить заказ» отключена. */
function orderForm(slug, counts, closedMsg = ""){
    const h = orderFormMain(slug, counts);
    if(!closedMsg) return h;
    return h.replace("</header>", `</header><div class="closedbar"><b>🚦 Приём заказов на сегодня закрыт.</b> ${esc(closedMsg)}</div>`).replace('id="go" type="submit"', 'id="go" type="submit" disabled');
}
function orderFormMain(slug, counts){
    if(slug === C.CV.slug) return orderFormCv(counts);
    const sv = C.bySlug(slug) || C.SERVICES.find(s => s.base === "ofsor" && s.times === 1), cv = sv.kind === "cv";
    const cnt = counts && counts.byBase || {};
    const bs = C.baseOf(sv.base), slugs = [1, 2, 3].map(n => C.SERVICES.find(x => x.base === bs.key && x.times === n).slug), prices = [1, 2, 3].map(n => C.priceOf(bs, n));
    const timesLbl = ["1 рассылка", "2 рассылки", "3 рассылки"];
    const pick = cv ? `<input type="hidden" id="slug" value="${C.CV.slug}" data-price="${C.cvPrice()}">` :
        `<input type="hidden" id="slug" value="${sv.slug}" data-day="${bs.day ? 1 : 0}" data-slugs="${slugs.join(",")}" data-prices="${prices.join(",")}">
<div class="lbl" style="font-weight:700;color:var(--deep);margin-bottom:10px">Количество рассылок</div>
<div class="seg full" id="timesSeg" role="group" aria-label="Количество рассылок">${[1, 2, 3].map(n => `<button type="button" data-n="${n}"${sv.times === n ? ' class="on"' : ""}>${timesLbl[n - 1]}<small>${rub(prices[n - 1])}</small></button>`).join("")}</div>
<div class="xnote big" id="baseNote">Рассылка по базе <b>«${esc(bs.name)}»</b>${cnt[bs.key] > 0 ? " · " + addrCount(cnt[bs.key]) : ""} · <span id="tmsTxt">${timesLbl[sv.times - 1]}</span> — <b id="tmsSum">${rub(prices[sv.times - 1])}</b><br><span class="hint">Дату и время каждой рассылки выберите ниже. <a href="/#services">Выбрать другую базу</a></span></div>`;
    const extraPanel = cv ? "" : `<div class="panel addon"><h3>➕ Добавить ещё одну базу <span class="badge">−${C.extraDiscPct()}%</span></h3>
<p class="hint" style="margin-top:0">Любую базу можно добавить в те же рассылки на ${C.extraDiscPct()}% дешевле — например, к базе «Европа + Россия + СНГ» добавить «Танкеры и газовозы». Адреса не повторяются.</p>
<label class="f">Дополнительная база<select class="in" id="extra"><option value="">Не нужна</option>${C.BASES.map(b => `<option value="${b.key}" data-day="${b.day ? 1 : 0}" data-p="${[1, 2, 3].map(n => C.extraPrice(C.priceOf(b, n))).join(",")}" data-f="${[1, 2, 3].map(n => C.priceOf(b, n)).join(",")}">${esc(b.name)}</option>`).join("")}</select></label>
<div class="xnote" id="extraNote" hidden></div></div>`;
    const body = `<div class="page"><h1>${cv ? "Заказ резюме" : `Оформление заказа на базу <span id="ttl">«${esc(C.baseOf(sv.base).name)}»</span>`}</h1>
<p class="sub">${cv ? "Заполните данные — мы подготовим резюме по международному образцу." : "Заполните форму и загрузите резюме. Оплата — на следующем шаге."}</p>
<form id="f" novalidate><div class="err" id="err" hidden></div>
<div class="panel">${cv ? "<h3>Услуга</h3>" : ""}${pick}${cv ? `<p class="hint" style="margin-top:0">${esc(C.CV.title)} · <b>${rub(C.cvPrice())}</b></p>` : ""}</div>
${cv ? "" : `<div class="panel"><h3>📅 Дата и время рассылки</h3><div id="sched"></div><div class="hint" style="margin:12px 0 0">${schedNote(!!C.baseOf(sv.base).day)}</div></div>`}
${cv ? "" : `<details class="panel autofill"><summary>⚡ Не хотите заполнять вручную?</summary>
<p class="hint" style="margin-top:10px">Прикрепите <b>один файл</b> с вашим резюме — PDF, Word (.doc, .docx) или Excel (.xls, .xlsx). Мы прочитаем его и заполним имя, e-mail, телефон, должность и суда сами. Это же резюме уйдёт в рассылку, второй раз прикреплять не нужно.</p>
<input class="in" type="file" id="autoFile" accept=".pdf,.doc,.docx,.xls,.xlsx"><div class="hint" id="autoMsg" style="margin-top:8px"></div></details>`}
<div class="panel"><h3>О вас</h3><div class="grid2">
<label class="f">Имя<input class="in" id="first" autocomplete="given-name" required></label>
<label class="f">Фамилия<input class="in" id="last" autocomplete="family-name" required></label>
<label class="f">E-mail<small> — сюда придут письма и ответы компаний</small><input class="in" id="email" type="email" autocomplete="email" required></label>
<label class="f">Телефон<input class="in" id="phone" type="tel" autocomplete="tel" placeholder="+7 …"></label>
</div>
<div class="fld"><div class="lbl">Должность <small>— до 3-х</small></div><input type="hidden" id="position">${chips("position", POSITIONS.concat(["Other"]), 3, "Select position")}
<input class="in" id="positionOther" placeholder="Укажите вашу должность" hidden></div>
<div class="fld"><div class="lbl">Предпочитаемый вид судов <small>— до 5 типов</small></div><input type="hidden" id="vessel">${chips("vessel", VESSELS, 5, "Select vessel types")}</div></div>
${cv ? `<div class="panel"><h3>Данные для резюме</h3>
<label class="f">Расскажите о себе и опыте<small> — должности, суда, даты контрактов, образование, сертификаты, языки</small><textarea class="in" id="comment" style="min-height:190px"></textarea></label>
<div style="margin-top:16px"><label class="f">Старое резюме или документы<small> — по желанию, PDF / Word / фото, до 5 МБ</small><input class="in" type="file" id="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"></label></div></div>` :
`<div class="panel"><h3>Резюме и письмо</h3>
<label class="f">Ваше резюме<small> — по желанию, PDF, Word или Excel, до 5 МБ. Можно прикрепить позже в личном кабинете — без файла рассылка не начнётся</small><input class="in" type="file" id="file" accept=".pdf,.doc,.docx,.xls,.xlsx"></label>
<div style="margin-top:16px"><label class="f">Сопроводительное письмо<small> — по желанию</small><textarea class="in" id="letter" placeholder="Если оставить пустым, отправим стандартное письмо"></textarea></label></div>
<div style="margin-top:16px"><label class="f">Исключить компании<small> — по желанию, по одному в строке. Можно указать название компании, но лучше домен — так точнее: например, <b>@marlownavigation.com</b></small><textarea class="in" id="exclude" style="min-height:80px" placeholder="@marlownavigation.com"></textarea></label></div></div>`}
${extraPanel}
${promoPanel()}
<div class="panel"><label class="check"><input type="checkbox" id="agree" required><span>Я принимаю условия <a href="/offer" target="_blank">публичной оферты</a> и согласен(на) на обработку персональных данных согласно <a href="/policy" target="_blank">политике конфиденциальности</a>.</span></label></div>
<input type="text" id="hp" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
<div class="sum"><div>К оплате<br><b id="total">${rub(cv ? C.cvPrice() : sv.price)}</b></div><button class="btn gold" id="go" type="submit">Оформить заказ</button></div></form></div>${coverModal()}`;
    return shell({title: (cv ? "Заказ резюме" : "Заказ рассылки") + " — Vreise.ru", desc: "Оформление заказа на Vreise.ru", path: "/order", noindex: true,
        hero: `<header class="hero short">${navTop(false)}</header>`, body, scripts: `<script src="/static/order.js?v=${V}" defer></script><script src="/static/datepick.js?v=${V}" defer></script>`});
}

/* ---------- страница заказа ---------- */
const STATUS = {new: "Ожидает оплаты", claimed: "Проверяем оплату", paid: "Оплачен", in_progress: "В работе", done: "Выполнен", cancelled: "Отменён"};
const fmtCard = c => String(c).replace(/\s+/g, "").replace(/(\d{4})(?=\d)/g, "$1 ");
function orderPage(o, jobs, sent, msgs = [], std = null, replies = [], rv = null, canReview = false, payOnly = false){
    const cv = o.kind === "cv", mail = !!o.base, pay = o.status === "new" || o.status === "claimed";
    const cards = [["PAY_CARD", "PAY_BANK"], ["PAY_CARD_2", "PAY_BANK_2"]].map(([c, b]) => ({card: String(env(c) || "").replace(/\s+/g, ""), bank: env(b) || ""})).filter(x => x.card);
    const cardsHtml = (cards.length > 1 ? `<div class="seg" style="margin-top:12px">${cards.map((x, i) => `<button type="button" class="${i ? "" : "on"}" data-bank="${i}">${esc(x.bank || "Карта " + (i + 1))}</button>`).join("")}</div>` : "")
        + cards.map((x, i) => `<div data-bankcard="${i}" style="margin-top:6px"${i ? " hidden" : ""}><div><span class="card-num">${esc(fmtCard(x.card))}</span><button class="copy" type="button" data-copy="${esc(x.card)}">Скопировать</button></div></div>`).join("");
    const payBlock = pay ? `<div class="panel"><h3>Оплата картой в рублях</h3>
${o.status === "claimed" ? `<div class="ok"><b>✅ Спасибо! Мы получили ваше сообщение и проверяем платёж.</b><br>Как только увидим перевод — сразу подтвердим заказ и напишем вам на почту.<br><br>🕖 Если вы оплатили <b>после 19:00 по Москве</b>, платёж может быть подтверждён на следующий день — <b>до 10:00 по Москве</b>. Это обычный порядок: платежи мы проверяем вручную.<br>Переживать не нужно — заказ закреплён за вами, статус обновится сам.</div>` : ""}
${o.status === "claimed" ? `<details class="payd"><summary>💳 Показать реквизиты — если вы нажали «Я оплатил(а)» по ошибке и ещё не оплатили</summary>` : ""}<p>Сумма к оплате: <b style="font-size:22px">${rub(o.price)}</b></p>
${cards.length ? `<p style="margin-top:12px;margin-bottom:0">${cards.length > 1 ? "Выберите банк и переведите на карту" : "Переведите на карту" + (cards[0].bank ? " " + esc(cards[0].bank) : "")}:</p>${cardsHtml}${env("PAY_HOLDER") ? `<p class="hint">Получатель: ${esc(env("PAY_HOLDER"))}</p>` : ""}`
 : `<div class="err">Реквизиты для оплаты пока не заданы. Напишите нам в чате на сайте (кнопка справа внизу).</div>`}
<p class="hint" style="margin-top:14px">В комментарии к платежу, если есть такая возможность, укажите номер заказа <b>№${o.num}</b>. Переводите точную сумму.</p>
${o.status === "claimed" ? "</details>" : ""}${o.status === "new" ? `<div style="margin-top:18px"><button class="btn gold" id="claim" type="button">Я оплатил(а)</button></div>` : ""}</div>` : "";
    if(payOnly){                                                              // страница оплаты (/payment_in_rub): только оплата, кабинет откроется после «Я оплатил(а)»
        const pbody = `<div class="page"><h1>Оплата заказа №${o.num}</h1><p class="sub">${esc(o.title)}</p>
${!o.email_ok ? `<div class="err" style="background:#fff7dc;color:#6b4e00;border-color:#f0d78a;margin-bottom:18px">✉️ Не забудьте подтвердить e-mail: нажмите кнопку в письме, которое мы отправили на <b>${esc(o.email)}</b>.</div>` : ""}
${payBlock}
<p class="hint" style="margin-top:4px">После нажатия «Я оплатил(а)» откроется ваш личный кабинет: статус заказа, письмо, рассылка и ответы компаний.</p></div>`;
        return shell({title: `Оплата заказа №${o.num} — Vreise.ru`, desc: "Оплата заказа", path: "/payment_in_rub", noindex: true, hero: `<header class="hero short">${navTop(false)}</header>`, body: pbody,
            scripts: `<script>window.__tok=${JSON.stringify(o.token)}</script><script src="/static/order.js?v=${V}" defer></script><script src="/static/noselect.js?v=${V}" defer></script>`});
    }
    const fmtMsk = s => new Date(s).toLocaleString("ru-RU", {timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"});
    /* трекер этапов заказа */
    const paidDone = ["paid", "in_progress", "done"].includes(o.status), jobsEnded = jobs.length > 0 && jobs.every(j => ["done", "stop"].includes(j.status));
    const steps = [{t: "Заказ оформлен", s: "done", d: ""},
        {t: "Оплата", s: paidDone ? "done" : "todo", d: o.status === "claimed" ? "проверяем платёж" : o.status === "new" ? "ждём оплату" : "получена"}];
    const noCv = o.kind === "mailing" && !o.cv_b64 && !o.cv_name && o.status !== "cancelled";
    const resPending = cv && mail && !!o.res_name && !o.res_ok && o.status !== "cancelled";
    /* статус в шапке кабинета (30.11): Ожидает клиента → В очереди на рассылку → В процессе → Заказ завершён */
    const coverMine = !!(std && std.coverWait && std.hasDraft);
    const clientWait = (mail && (noCv || !o.email_ok || coverMine)) || resPending;
    let cab = STATUS[o.status] || o.status, cabCls = o.status;
    if(["paid", "in_progress"].includes(o.status)){
        if(clientWait){ cab = "Ожидает клиента"; cabCls = "new"; }
        else if(mail && jobs.some(j => j.status === "run")){ cab = "В процессе"; cabCls = "paid"; }
        else if(mail && jobs.some(j => j.status === "pause")){ cab = "Рассылка на паузе"; cabCls = "claimed"; }
        else if(mail && jobs.some(j => j.status === "wait") && !(std && std.coverWait)){ cab = "В очереди на рассылку"; cabCls = "claimed"; }
        else cab = "В работе";
    }
    if(o.status === "done" || (mail && jobsEnded && paidDone)){ cab = "Заказ завершён"; cabCls = "done"; }
    if(cv) steps.push({t: "Резюме", s: o.res_name && !resPending ? "done" : "todo", d: resPending ? "ждёт вашего подтверждения" : o.res_name ? (mail ? "подтверждено" : "готово") : paidDone ? "составляем" : ""});
    if(mail) steps.push({t: "Рассылка", s: jobsEnded ? "done" : "todo", d: jobsEnded ? "завершена" : jobs.some(j => j.status === "pause") ? "на паузе" : jobs.some(j => j.status === "run") ? "идёт" : jobs.length ? (!paidDone ? "после оплаты" : resPending ? "ждёт вашего подтверждения резюме" : noCv ? "ждём ваше резюме" : !o.email_ok ? "ждём подтверждения e-mail" : coverMine ? "ждём подтверждения письма" : std && std.coverWait ? "готовим письмо" : "в очереди") : paidDone ? "готовим" : ""});
    steps.push({t: "Готово", s: o.status === "done" || steps.every(x => x.s === "done") ? "done" : "todo", d: ""});
    const nowIdx = steps.findIndex(x => x.s !== "done"); if(nowIdx >= 0) steps[nowIdx].s = "now";
    const tracker = o.status === "cancelled" ? `<div class="err">Заказ отменён.</div>`
        : `<ol class="trk">${steps.map(x => `<li class="${x.s}"><i>${x.s === "done" ? "✓" : ""}</i><b>${x.t}</b><span>${x.d}</span></li>`).join("")}</ol>`;
    /* карточки рассылок */
    const MSKMS = 3 * 3600e3, DAYMS = 864e5;
    const PL = require("./plan.js"), plannedEnd = (startMs, left) => PL.plannedEnd(startMs, left);
    const fmtShort = ms => new Date(ms).toLocaleString("ru-RU", {timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"});
    const JST = {wait: "Запланирована", run: "Идёт", pause: "На паузе", done: "Завершена", stop: "Отменена"};
    const progress = mail && jobs.length ? `<div class="panel"><h3>Рассылка</h3>${jobs.map(j => {
        const sentN = Number(j.sent), failN = Number(j.failed), total = Number(j.total || 0), pct = total ? Math.round((sentN + failN) / total * 100) : 0, left = Math.max(0, total - sentN - failN);
        const startMs = Date.parse(j.started_at || j.start_at), late = j.status === "wait" && Date.parse(j.start_at) < Date.now(), nAll = total || C.estCount(o) || 1;
        /* окончание — реальное, как считает сервер: ещё не начатая — от фактического старта (если время уже прошло — от «сейчас»); идущая — от «сейчас» по числу оставшихся писем и текущей паузе (с учётом окна 06:00–18:00 и выходных) */
        const effStart = j.started_at ? startMs : Math.max(startMs, Date.now()), cal = PL.calc(effStart, nAll, C.sameDay(o)), act = cal.act;
        const endMs = ["run", "pause"].includes(j.status) && total ? PL.plannedEnd(Math.max(Date.now(), startMs), left * PL.gapFor(startMs, nAll, C.sameDay(o))) : cal.end;
        const notStarted = !j.started_at && ["wait", "pause"].includes(j.status), active = ["wait", "run", "pause"].includes(j.status);
        const why = j.status === "wait" ? (noCv ? "Рассылка не начнётся, пока вы не прикрепите резюме (блок «Прикрепите ваше резюме» ниже на странице)." : !o.email_ok ? "Рассылка не начнётся, пока вы не подтвердите e-mail — нажмите кнопку в письме, которое мы отправили на " + o.email + "." : resPending ? "Рассылка начнётся после того, как вы проверите и подтвердите готовое резюме (блок выше)." : Number(o.cover) && !o.cover_ok ? "Рассылка начнётся после подтверждения персонального письма." : pay ? "Рассылка начнётся после подтверждения оплаты." : "Всё готово — рассылка стартует сама в запланированное время (будни с 06:00 до 18:00 МСК). Нажимать ничего не нужно.") : "";
        const badge = j.status === "wait" && why ? "⏳ Ждёт подтверждения" : j.status === "wait" ? `🕒 Запланирована на ${fmtShort(Date.parse(j.start_at))}` : JST[j.status] || j.status;
        const info = {
            wait: why ? why : late ? "Рассылка стартует в ближайшее рабочее время (будни с 06:00 до 18:00 МСК)." : "До старта можно поменять время, письмо, резюме и список исключений — всё ниже на этой странице.",
            run: `Письма уходят по будням с 06:00 до 18:00 МСК небольшими порциями, чтобы не попадать в спам.${left ? ` Осталось отправить: ${left}.` : ""}`,
            pause: j.last_error ? "Рассылка приостановлена с нашей стороны — мы уже разбираемся. Если срочно, напишите менеджеру внизу страницы." : `Письма не отправляются. Пауза — не дольше 2 рабочих дней${j.pause_until ? `: рассылка продолжится сама ${fmtMsk(j.pause_until)} МСК` : ""}. Можно нажать «Продолжить» раньше — рассылка пойдёт с того места, где остановилась.`,
            done: j.finished_at ? `Завершена ${fmtMsk(j.finished_at)} МСК.` : "Рассылка завершена.", stop: "Рассылка отменена."}[j.status] || "";
        const mskVal = new Date(Date.parse(j.start_at) + MSKMS).toISOString().slice(0, 16);
        const btns = [];
        /* 30.11: «Пауза/Продолжить» и «Изменить время» из карточки убраны — пауза есть в «Настройках рассылки» ниже; здесь только отмена */
        if(notStarted && !o.hold) btns.push(`<button class="btn sm jline jtime" data-j="${esc(j.id)}" type="button">🕒 Изменить дату и время</button>`);       // 05.12: возвращено — моряк сам меняет дату старта (занятые дни в календаре зачёркнуты)
        if(active && !o.hold) btns.push(`<button class="btn sm jbtn jred" data-j="${esc(j.id)}" data-a="cancel" data-sent="${Number(j.sent) || 0}" type="button">✖ Отменить рассылку</button>`);
        return `<div class="jc2"><div class="jh"><b>Рассылка №${j.m}</b><span class="jst ${j.status}">${badge}</span></div>
${j.moved_at && j.moved_to && ["wait", "pause"].includes(j.status) ? `<div class="movd">📅 <b>Рассылка перенесена</b> — новая дата ${j.started_at ? "продолжения" : "старта"}: <b>${fmtShort(Date.parse(j.moved_to))} МСК</b>${j.moved_note ? `<br><span>Причина: ${esc(j.moved_note)}</span>` : ""}<br><span>Делать ничего не нужно — рассылка стартует сама. Не подходит дата — напишите менеджеру в чате.</span></div>` : ""}
${active && j.status !== "pause" ? `<div class="chips"><span>🕒 ${fmtShort(startMs)} – ${fmtShort(endMs)} МСК</span><span class="dk">${Math.round(act / 3600e3)} ч</span></div>` : ""}
${["run", "done"].includes(j.status) ? `<div class="bigp"><div class="bgn">${pct}<small>%</small></div><div class="bgr"><div class="bar"><i style="width:${pct}%"></i></div>
<div>${j.status === "done" ? `✅ Резюме отправлено в <b>${sentN.toLocaleString("ru-RU")}</b> ${sentN % 10 === 1 && sentN % 100 !== 11 ? "компанию" : "компаний"}` : total ? `Отправлено: <b>${sentN}</b> из ${total.toLocaleString("ru-RU")} адресов` : j.status === "stop" ? "Рассылка не была запущена" : "Отправлено: <b>0</b> · адреса подберём перед стартом"}</div>
${active ? `<span class="hint">Старт: ${fmtShort(startMs)} МСК · плановое окончание: ${fmtShort(endMs)} МСК</span>` : ""}</div></div>` : ""}
<p class="jn">${info}</p>
${(!["run", "done"].includes(j.status) || btns.length) ? `<details class="cvd jdt"><summary>${["run", "done"].includes(j.status) ? "⚙️ Управление рассылкой" : "📊 Ход рассылки и управление"}</summary>${["run", "done"].includes(j.status) ? "" : `<div class="bigp"><div class="bgn">${pct}<small>%</small></div><div class="bgr"><div class="bar"><i style="width:${pct}%"></i></div>
<div>${j.status === "done" ? `✅ Резюме отправлено в <b>${sentN.toLocaleString("ru-RU")}</b> ${sentN % 10 === 1 && sentN % 100 !== 11 ? "компанию" : "компаний"}` : total ? `Отправлено: <b>${sentN}</b> из ${total.toLocaleString("ru-RU")} адресов` : j.status === "stop" ? "Рассылка не была запущена" : "Отправлено: <b>0</b> · адреса подберём перед стартом"}</div>
${active ? `<span class="hint">Старт: ${fmtShort(startMs)} МСК · плановое окончание: ${fmtShort(endMs)} МСК</span>` : ""}</div></div>`}${btns.length ? `<div class="ja">${btns.join("")}<span class="hint jmsg"></span></div>` : ""}
${notStarted && !o.hold ? (() => { const dv = mskVal.slice(0, 10), tv = mskVal.slice(11, 16), minD = Number(o.cover) ? dv : new Date(Date.now() + MSKMS).toISOString().slice(0, 10), ts = []; for(let h = 6; h < 18; h++) for(const mm of ["00", "30"]) ts.push(`${String(h).padStart(2, "0")}:${mm}`); if(!ts.includes(tv)) ts.push(tv); ts.sort();
return `<div class="jtf" hidden data-j="${esc(j.id)}"><label class="f">Новая дата и время старта <small>— ${Number(o.cover) ? "время старта назначил менеджер: его можно только перенести на более позднее, раньше нельзя. " : ""}по Москве, будни, с 06:00 до 18:00, не раньше чем через час; на сегодня — только до 12:00 (старт не позже 15:00); между рассылками — минимум один день. Занятые дни в календаре зачёркнуты красным.</small></label>
<div class="schrow"><input class="in jtd" type="date" min="${minD}" value="${dv}"><select class="in jtt">${ts.map(t => `<option${t === tv ? " selected" : ""}>${t}</option>`).join("")}</select></div>
<div class="ja"><button class="btn gold sm jtsave" type="button">Сохранить время</button><button class="btn sm jline jtcancel" type="button">Отмена</button><span class="hint jtmsg"></span></div></div>`; })() : ""}
</details>` : ""}</div>`; }).join("")}</div>` : "";
    /* куда не отправлять / адрес для ответов */
    const exList = String(o.exclude || "").split(/[\n,;]+/).map(x => x.trim()).filter(Boolean);
    const started = jobs.some(j => j.started_at);
    const exclBlock = mail && o.status !== "cancelled" && !o.hold ? `<div class="panel"><h3>🚫 Куда НЕ отправлять</h3>
<p class="hint" style="margin:0 0 8px" id="exview">${exList.length ? esc(exList.join(", ")) : "Ограничений нет — резюме уйдёт всем компаниям из базы."}</p>
<div id="exform" hidden><textarea class="in" id="extxt" maxlength="1500" style="min-height:90px" placeholder="По одному в строке: домен (например, @marlownavigation.com) или название компании">${esc(exList.join("\n"))}</textarea>
<p class="hint">${started ? "Новые исключения применятся сразу ко всем ещё не отправленным письмам. Вернуть уже убранные адреса нельзя." : "Мы уберём эти компании из рассылки перед стартом."}</p>
<div class="ja"><button class="btn gold sm" id="exsave" type="button">Сохранить</button><button class="btn sm jline" id="excancel" type="button">Отмена</button><span class="hint" id="exmsg"></span></div></div>
<button class="btn sm jline" id="exedit" type="button">✏️ Изменить</button></div>` : "";
    const replyAddr = o.reply_to || o.email;
    const replyBlock = mail && o.status !== "cancelled" && !o.hold ? `<div class="panel"><h3>📩 Ответы компаний придут на</h3>
<p style="margin:0 0 10px"><b id="rtview">${esc(replyAddr)}</b> <span class="hint">· ${o.reply_to ? "указанный вами адрес" : "e-mail заказа"}</span></p>
<div id="rtform" hidden><input class="in" id="rtin" type="email" maxlength="120" value="${esc(replyAddr)}" style="max-width:380px"><p class="hint">Этот адрес будет указан в письмах компаниям для ответа.${started ? " Для уже отправленных писем адрес не изменится." : ""}</p>
<div class="ja"><button class="btn gold sm" id="rtsave" type="button">Сохранить</button><button class="btn sm jline" id="rtcancel" type="button">Отмена</button><span class="hint" id="rtmsg"></span></div></div>
<button class="btn sm jline" id="rtedit" type="button">✏️ Изменить адрес</button></div>` : "";
    const list = mail && sent.length ? `<div class="panel nosel"><h3>Куда отправлено</h3><table class="t"><thead><tr><th>Компания</th><th>E-mail</th><th>Когда</th></tr></thead><tbody>${sent.map(r =>
        `<tr><td>${esc(r.company || "—")}</td><td>${esc(r.email)}</td><td>${esc(new Date(r.sent_at).toLocaleString("ru-RU", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"}))}</td></tr>`).join("")}</tbody></table>
<p class="hint">Показаны последние отправленные письма. Названия и адреса компаний частично скрыты — это защита базы.</p></div>` : "";
    const repl = mail && (replies.length || jobs.length) ? `<div class="panel" id="replies"><h3>Ответы компаний${replies.length ? ` · ${replies.length}` : ""}</h3>${replies.length ? replies.map(r => `<details class="rpl"><summary class="nosel"><span class="rk${r.kind === "auto" ? " auto" : ""}">${r.kind === "auto" ? "автоответ" : "💬 ответ"}</span><b>${esc(r.from_name || r.from_email)}</b><time>${esc(new Date(r.at).toLocaleString("ru-RU", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"}))}</time><span class="rs">${esc(r.subject || "(без темы)")}</span></summary>
<div class="nosel hint" style="margin-top:8px">${r.from_name ? esc(r.from_email) : ""}</div><div class="b nosel">${esc(r.text || "")}</div>
<div class="rfw">${r.fwd ? `<span class="hint">✅ Переслано администратору</span>` : `<button class="btn sm jline rfwd" type="button" data-id="${esc(r.id)}">📤 Переслать администратору</button>`}</div></details>`).join("") : `<p class="hint" style="margin:0">Пока ответов нет. Компании отвечают не сразу — как только придёт письмо, оно появится здесь, и мы сообщим на почту.</p>`}<p class="hint" style="margin-top:12px">Отвечать компаниям лучше со своей личной почты — на адрес, с которого вам написали. Ящик рассылки работает ещё сутки после окончания рассылки.</p></div>` : "";
    const res = cv && o.res_name ? (resPending ? `<div class="panel" style="border:2px solid #f2b400"><h3>📄 Ваше резюме готово — проверьте и подтвердите</h3>
<p class="hint" style="margin:0 0 12px">Скачайте резюме и внимательно проверьте данные. <b>Рассылка начнётся только после вашего подтверждения</b>${o.email_ok ? "" : " и подтверждения e-mail"}. Нужна правка — напишите менеджеру внизу страницы (одна правка входит в стоимость), мы пришлём исправленный файл.</p>
<p><a class="btn line" href="/o/${o.token}/file" style="color:var(--deep);border-color:#9fb6bb">Скачать: ${esc(o.res_name)}</a></p>
<div style="margin-top:14px"><button class="btn gold" id="resok" type="button">✅ Всё верно — подтвердить резюме</button> <span class="hint" id="resmsg"></span></div></div>`
 : `<div class="panel"><h3>Ваше резюме готово${mail ? " ✅" : ""}</h3><p><a class="btn gold" href="/o/${o.token}/file">Скачать: ${esc(o.res_name)}</a></p></div>`) : "";
    const wait = cv && ["paid", "in_progress"].includes(o.status) && !o.res_name ? `<div class="ok">Оплата получена. Готовим ваше резюме — оно придёт на почту и появится здесь в течение 6 часов.</div>` : "";
    const receiptBtn = paidDone ? `<div class="panel" style="display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap"><div><h3 style="margin:0 0 2px">🧾 Квитанция об оплате</h3><p class="hint" style="margin:0">Оплата заказа №${o.num} подтверждена — квитанцию можно скачать в PDF.</p></div><a class="btn gold sm" href="/o/${o.token}/receipt">⬇ Скачать квитанцию</a></div>` : "";
    const emailBanner = !o.email_ok && o.status !== "cancelled" ? `<div class="err" style="background:#fff7dc;color:#6b4e00;border-color:#f0d78a;margin-bottom:18px">✉️ <b>Подтвердите e-mail.</b> Мы отправили письмо на <b>${esc(o.email)}</b> — нажмите в нём кнопку. ${cv ? "" : "Без подтверждения рассылка не начнётся. "}Письма нет? Проверьте «Спам» или <button class="btn gold sm" id="resend" type="button" style="margin:0 6px">отправьте ещё раз</button><span class="hint" id="rsmsg"></span></div>` : "";
    const running = jobs.some(j => j.status === "run");
    const finished = o.status === "done" && !jobs.some(j => ["wait", "run", "pause"].includes(j.status));   // всё выполнено — править письмо и резюме уже незачем
    const startPending = false && mail && !noCv && !o.start_ok && !!o.email_ok && o.status !== "cancelled" && !(cv && !o.res_ok) && !(Number(o.cover) && !o.cover_ok) && !!std;
    let schedList = []; if(jobs.length) schedList = jobs.map(j => fmtMsk(Date.parse(j.start_at))); else { try { schedList = (JSON.parse(o.schedule || "[]") || []).map(v => fmtMsk(Date.parse(v + ":00+03:00"))); } catch(e){} }
    const startBlock = startPending ? `<div class="panel" id="start" style="border:2px solid #f2b400"><h3>🚀 Ждём вашего подтверждения на старт рассылки</h3>
<p class="hint" style="margin:0 0 12px">Всё готово, E-mail подтверждён ✅. Проверьте дату и время, тему и письмо ниже. Нажмите <b>«Старт рассылки»</b> — и она уйдёт в выбранное вами время (будни с 06:00 до 18:00 МСК)${pay ? ", как только мы подтвердим оплату" : ""}. Если выбранное время уже прошло — рассылка начнётся сразу. Хотите что-то поменять — измените тему или письмо ниже на странице <b>до</b> нажатия кнопки.</p>
${schedList.length ? `<p style="margin:0 0 10px"><b>Старт${schedList.length > 1 ? " рассылок" : " рассылки"}:</b> ${schedList.map(esc).join(" · ")} МСК</p>` : ""}
<div style="margin:0 0 14px;padding:12px 14px;border:1px solid #d5e3e6;border-radius:12px;background:#f6fafb"><div class="hint" style="margin:0">Тема письма</div><div style="font-weight:700;margin:2px 0 8px">${esc(std.cur.subject)}</div><div class="hint" style="margin:0">Текст письма</div><div style="white-space:pre-wrap;max-height:140px;overflow:hidden">${esc(String(std.cur.text).slice(0, 420))}${String(std.cur.text).length > 420 ? "…" : ""}</div></div>
<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><button class="btn gold" id="startgo" type="button">🚀 Старт рассылки</button><a class="btn line" href="#lf" style="color:var(--deep);border-color:#9fb6bb">✏️ Изменить письмо или тему</a><span class="hint" id="startmsg"></span></div></div>` : "";
    const draftReady = Number(o.cover) && o.base && !o.cover_ok && String(o.draft_letter || "").trim() && o.status !== "cancelled";
    const coverBanner = Number(o.cover) && o.status !== "cancelled" && !draftReady ? `<div class="err" style="background:#eef8f5;color:#0b3641;border-color:#bfe0d6;margin-bottom:18px">💌 <b>Персональное сопроводительное письмо</b> — ${!o.base ? "заказано. Пришлём его вместе с готовым резюме." : o.cover_ok ? "готово и подтверждено вами ✅" : "заказано. Мы составляем его для вас. Когда оно будет готово, мы пришлём его вам на почту и покажем на этой странице — рассылка начнётся только после вашего подтверждения."}</div>` : "";
    const coverDraft = draftReady ? `<div class="panel" style="border:2px solid #f2b400"><h3 style="margin-bottom:6px">💌 Ваше персональное письмо готово — подтвердите</h3>
<p class="hint" style="margin:0 0 12px"><b>Ваше письмо готово.</b> Проверьте его и нажмите «Подтвердить» — рассылка встанет в очередь на запуск.</p>
<details class="cvd"><summary>📖 Показать письмо — прочитать или поправить</summary>
<p class="hint" style="margin:10px 0 12px">Нужны правки — поправьте тему и текст прямо здесь или напишите менеджеру внизу страницы.</p>
<label class="f">Тема письма<input class="in" id="cvsub" maxlength="200" value="${esc(o.draft_subject || "")}"></label>
<div style="margin-top:14px"><label class="f">Текст письма<textarea class="in" id="cvtxt" maxlength="4000" style="min-height:260px">${esc(o.draft_letter)}</textarea></label></div></details>
<div style="margin-top:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><button class="btn gold" id="cvok" type="button">Подтвердить и запустить рассылку</button><span class="hint" id="cvmsg"></span></div></div>` : "";
    const resumeBlock = o.kind === "mailing" && o.status !== "cancelled" && !o.hold && !finished ? `<div class="panel mgp" id="cvfile"${noCv ? ' style="border:2px solid #e0a100"' : " hidden"}><h3>${noCv ? "📎 Прикрепите ваше резюме" : "Ваше резюме"}</h3>
<p class="hint" style="margin:0 0 12px">${noCv ? "<b>Файл резюме не прикреплён.</b> Прикрепите ваше резюме — без него рассылка не начнётся." : `Сейчас компаниям уходит файл <b>${esc(o.cv_name || "резюме")}</b>.`} ${noCv ? "" : `Можно заменить его в любой момент${running ? " — новый файл будет приложен к письмам, которые ещё не отправлены" : ""}.`}</p>
<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><input class="in" type="file" id="rsfile" accept=".pdf,.doc,.docx,.xls,.xlsx" style="max-width:360px"><button class="btn gold sm" id="rsgo" type="button">${noCv ? "Прикрепить резюме" : "Заменить резюме"}</button><span class="hint" id="rsmsg2"></span></div>
<p class="hint" style="margin:10px 0 0">PDF, Word или Excel, до 5 МБ.</p></div>` : "";
    const letterBlock = std && !std.coverWait && o.status !== "cancelled" && !finished ? `<div class="panel mgp" id="letterbox" hidden><h3>Тема и сопроводительное письмо</h3>
<p class="hint" style="margin:0 0 14px">${o.letter || o.subject ? "Здесь ваш вариант письма." : "Сейчас стоит стандартное письмо, составленное по вашим данным."} Резюме прикладывается автоматически. <b>Если хотите что-то поменять — сделайте это здесь:</b> новый вариант применится ко всем ещё не отправленным письмам${running ? " (уже отправленные не изменятся)" : ""}.</p>
<form id="lf"><label class="f">Тема письма<input class="in" id="lsub" maxlength="200" value="${esc(std.cur.subject)}"></label>
<div style="margin-top:14px"><label class="f">Текст письма<textarea class="in" id="ltxt" maxlength="4000" style="min-height:230px">${esc(std.cur.text)}</textarea></label></div>
<div style="margin-top:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><button class="btn gold sm" id="lsave" type="submit">Сохранить</button><button class="btn line sm" id="lreset" type="button" style="color:var(--deep);border-color:#9fb6bb">Вернуть стандартное</button><span class="hint" id="lmsg"></span></div></form>
<script type="application/json" id="lstd">${JSON.stringify({subject: std.def.subject, text: std.def.text}).replace(/</g, "\\u003c")}</script></div>` : "";
    const pj = jobs.find(j => j.status === "run") || jobs.find(j => j.status === "wait"), rj = jobs.find(j => j.status === "pause" && !j.last_error);
    const mgbar = mail && !pay && o.status !== "cancelled" && !o.hold && !finished && (letterBlock || resumeBlock) ? `<div class="panel mgbar"><div class="mgb">${letterBlock ? `<button class="btn sm jline mgo" data-open="letterbox" type="button">✉️ Сменить письмо</button>` : ""}${pj ? `<button class="btn sm jline jbtn" data-j="${esc(pj.id)}" data-a="pause" type="button">⏸ Пауза рассылки</button>` : rj ? `<button class="btn gold sm jbtn" data-j="${esc(rj.id)}" data-a="resume" type="button">▶ Продолжить рассылку</button>` : ""}${resumeBlock ? `<button class="btn sm jline mgo" data-open="cvfile" type="button">📎 Заменить резюме</button>` : ""}<span class="hint jmsg"></span></div></div>` : "";
    const attName = (std && std.attName) || (o.kind === "cv" ? o.res_name : o.cv_name);
    const previewBlock = std && std.coverWait && !std.hasDraft && !finished && o.status !== "cancelled" ? `<div class="panel"><h3>💌 Персональное письмо готовится</h3><p class="hint" style="margin:0">Менеджер пишет для вас сопроводительное письмо. Как только оно будет готово, вы получите письмо и уведомление: проверите текст (можно поправить) и нажмёте «Подтвердить» — после этого начнётся рассылка. Письмо, которое вы указали при заказе, мы учтём при составлении.</p></div>`
      : std && !finished && o.status !== "cancelled" ? `<details class="panel prev"><summary>👁 Так будет выглядеть ваша рассылка</summary>
<div class="pvb"><div class="hint" style="margin:0">От кого</div><div style="font-weight:700;margin:2px 0 8px">${esc([o.first_name, o.last_name].filter(Boolean).join(" "))}</div><div class="hint" style="margin:0">Тема письма</div><div style="font-weight:700;margin:2px 0 8px">${esc(std.cur.subject)}</div><div class="hint" style="margin:0">Текст письма</div><div style="white-space:pre-wrap">${esc(std.cur.text)}</div>${attName ? `<div class="hint" style="margin:10px 0 0">📎 Прикладывается файл: <b>${esc(attName)}</b></div>` : ""}</div>
<p class="hint" style="margin:10px 0 0">Так письмо получит каждая компания. ${std.coverWait ? "Это письмо мы составили для вас: проверьте его в блоке выше, при необходимости поправьте и нажмите «Подтвердить»." : "Изменить тему, текст или резюме можно кнопками ниже."}</p></details>` : "";
    const chat = `<div class="faq" style="margin-bottom:22px"><details${msgs.length ? " open" : ""} style="border:1px solid var(--line);border-radius:16px;padding:16px 20px;background:#fff"><summary>💬 Что-то непонятно? Напишите менеджеру</summary>
${msgs.map(m => `<div style="margin-top:14px;padding:10px 14px;border-radius:12px;background:${m.author === "Ответ менеджера" ? "#e9f6f3" : "#f3f6f7"}"><span class="hint">${m.author === "Ответ менеджера" ? "Менеджер" : "Вы"} · ${esc(new Date(m.at).toLocaleString("ru-RU", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"}))}</span><div style="color:var(--ink);white-space:pre-wrap">${esc(m.text)}</div></div>`).join("")}
<form id="msgf" style="margin-top:14px"><textarea class="in" id="msgt" maxlength="1500" placeholder="Ваш вопрос. Ответ придёт на ${esc(o.email)} и появится здесь." style="min-height:90px"></textarea>
<div style="margin-top:10px"><label class="hint" style="display:block;margin:0 0 4px">📎 Прикрепить файл (необязательно): PDF, Word, Excel, TXT или фото, до 10 МБ</label><input type="file" id="msgfile" accept=".pdf,.doc,.docx,.rtf,.odt,.xls,.xlsx,.ods,.txt,.jpg,.jpeg,.png,.webp" style="max-width:100%"></div><div style="margin-top:10px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><button class="btn gold sm" id="msgb" type="submit">Отправить</button><span class="hint" id="msgs"></span></div></form></details></div>`;
    const body = `<div class="page"><h1>Заказ №${o.num}</h1><p class="sub">${esc(o.title)} · <span class="tag ${cabCls}">${cab}</span></p>
${tracker}<div class="panel"><h3>Данные заказа</h3><table class="t"><tbody>
<tr><td>Клиент</td><td>${esc([o.first_name, o.last_name].filter(Boolean).join(" "))}</td></tr><tr><td>E-mail</td><td>${esc(o.email)}</td></tr>
${o.phone ? `<tr><td>Телефон</td><td>${esc(o.phone)}</td></tr>` : ""}${o.position ? `<tr><td>Должность</td><td>${esc(o.position)}</td></tr>` : ""}
<tr><td>Сумма</td><td>${rub(o.price)}</td></tr><tr><td>Оформлен</td><td>${esc(new Date(o.created_at).toLocaleString("ru-RU"))}</td></tr></tbody></table></div>
${o.hold ? `<div class="err" style="background:#fdecea;color:#8a1f11;border:2px solid #e08a7d;margin-bottom:18px;font-size:16px">⛔ <b>Заказ приостановлен менеджером</b><br>${esc(o.hold).replace(/\n/g, "<br>")}<br><span style="font-size:14px;opacity:.85">Пока заказ приостановлен, изменить в нём ничего нельзя. Напишите менеджеру в чате (кнопка справа).</span></div><style>.jbtn,.jtime,.mgbar,.mgp,.jtf,.panel.excl,.reply-edit{display:none!important}</style>` : ""}${(() => { const mm = msgs.filter(x => x.author === "Ответ менеджера").slice(-3).reverse(); return mm.length ? `<div class="panel" id="admmsg" style="border:2px solid #2aa58a;background:#f1fbf8"><h3 style="margin-top:0">📩 Сообщения от администрации</h3>${mm.map(x => `<div style="margin-top:10px;padding:10px 14px;border-radius:12px;background:#fff;border:1px solid #cfe9e2"><span class="hint">${esc(new Date(x.at).toLocaleString("ru-RU", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"}))}</span><div style="color:var(--ink);white-space:pre-wrap">${esc(x.text)}</div></div>`).join("")}<p class="hint" style="margin:10px 0 0">Ответить можно в блоке «Напишите менеджеру» ниже или в чате справа.</p></div>` : ""; })()}${mail ? `<div id="pushbar"></div>` : ""}${emailBanner}${noCv ? `<div class="err" style="background:#fff7dc;color:#6b4e00;border-color:#f0d78a;margin-bottom:18px">📎 <b>Файл резюме не прикреплён.</b> <a href="#cvfile" style="color:#6b4e00;text-decoration:underline">Прикрепите ваше резюме в личном кабинете</a> — без него рассылка не начнётся.</div>` : ""}${startBlock}${coverBanner}${coverDraft}${payBlock}${wait}${receiptBtn}${res}${progress}${previewBlock}${(mgbar || letterBlock || resumeBlock || exclBlock || replyBlock) ? `<details class="panel prev setd" id="setd"${noCv ? " open" : ""}><summary>⚙️ Настройки рассылки: пауза, письмо, резюме, исключения</summary><div class="setb">${mgbar}${letterBlock}${resumeBlock}${exclBlock}${replyBlock}</div></details>` : ""}${repl}${list}${chat}
</div>`;
    const live = ["claimed", "paid", "in_progress"].includes(o.status) ? `<script>setInterval(function(){var a=document.activeElement;if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return;if(document.querySelector("textarea[data-dirty]"))return;location.reload()},45000);document.addEventListener("input",function(e){if(e.target&&e.target.tagName==="TEXTAREA")e.target.setAttribute("data-dirty","1")})</script>` : "";
    return shell({title: `Заказ №${o.num} — Vreise.ru`, desc: "Страница заказа", path: "/o/" + o.token, noindex: true, hero: `<header class="hero short">${navTop(false)}</header>`, body,
        scripts: `<script>window.__tok=${JSON.stringify(o.token)}</script><script src="/static/order.js?v=${V}" defer></script><script src="/static/datepick.js?v=${V}" defer></script><script src="/static/noselect.js?v=${V}" defer></script>${live}`});
}

/* ---------- политика и оферта ---------- */
const who = () => env("LEGAL_NAME") || "владелец сайта Vreise.ru (далее — Исполнитель)";
function legal(kind){
    const contact = "через чат на сайте";
    const policy = `<h1>Политика конфиденциальности</h1>
<p>Настоящая политика описывает, какие данные собирает сайт Vreise.ru и как они используются. Оператор данных — ${esc(who())}${env("LEGAL_INN") ? `, ИНН ${esc(env("LEGAL_INN"))}` : ""}.</p>
<h2>Какие данные мы получаем</h2><ul><li>Имя, фамилия, e-mail, телефон, должность и типы судов — из формы заказа.</li><li>Файлы, которые вы загружаете: резюме, документы, текст письма.</li><li>Технические данные: IP-адрес и сведения о браузере — для защиты сайта от злоупотреблений.</li></ul>
<h2>Для чего используем</h2><ul><li>Для выполнения заказа: рассылка вашего резюме в выбранные компании, составление резюме, связь с вами.</li><li>Для уведомлений о ходе заказа на указанную вами почту.</li></ul>
<p>Ваше резюме и контактные данные передаются только тем компаниям, которым вы заказали рассылку, и только в составе отправляемого письма. Мы не продаём данные и не передаём их третьим лицам для рекламы.</p>
<h2>Сколько храним</h2><p>Данные заказа хранятся столько, сколько нужно для выполнения услуги и разрешения возможных вопросов. По вашей просьбе мы удалим данные заказа — напишите нам: ${contact}.</p>
<h2>Cookies</h2><p>Сайт не использует рекламные и аналитические cookies.</p>
<h2>Контакты</h2><p>По вопросам обработки данных: ${contact}.</p>`;
    const offer = `<h1>Публичная оферта</h1>
<p>Настоящий документ — предложение ${esc(who())} (далее — Исполнитель) любому лицу (далее — Заказчик) заключить договор на оказание услуг на условиях ниже. Оформление заказа на сайте Vreise.ru означает согласие с этой офертой.</p>
<h2>1. Услуги</h2><ul><li><b>Рассылка резюме</b> — отправка резюме Заказчика на адреса электронной почты компаний из выбранной базы с сопроводительным письмом. Количество рассылок (одна, две или три) выбирается при заказе; дату и время старта каждой рассылки Заказчик выбирает при оформлении заказа (не ранее чем со следующего дня; старт — с 06:00 до 18:00 по московскому времени); отправка осуществляется по будням с 06:00 до 18:00 по московскому времени: рассылка по базам «Европа + Россия + СНГ», «Офшор» и «Танкеры и газовозы» занимает не менее 6 часов, по остальным базам — не менее 10 часов, неотправленный остаток переносится на следующий рабочий день; в выходные дни отправка переносится на понедельник.</li><li><b>Резюме</b> — составление резюме по данным, предоставленным Заказчиком; одна бесплатная правка.</li></ul>
<h2>2. Стоимость и оплата</h2><p>Стоимость указана на сайте в рублях. Оплата — переводом на банковскую карту по реквизитам, указанным на странице заказа. Заказ принимается в работу после подтверждения поступления платежа: после перевода нажмите на странице заказа кнопку «Я оплатил(а)», мы проверим поступление и подтвердим оплату, обычно в течение нескольких часов. Условия возврата — в разделе 5.</p>
<h2>3. Порядок оказания услуг</h2><ul><li>Рассылка начинается после подтверждения оплаты. Письма отправляются постепенно в течение нескольких часов.</li><li>Ход рассылки и список компаний доступны Заказчику на странице заказа.</li><li>Резюме готовится в течение 6 часов после подтверждения оплаты и направляется на e-mail Заказчика.</li></ul>
<h2>4. Ограничение ответственности</h2><p>Исполнитель обязуется отправить резюме по выбранной базе, но не гарантирует ответ компаний, приглашение на собеседование или трудоустройство: решения принимают работодатели. Исполнитель не отвечает за недоставку писем по причинам на стороне получателя (неактуальный адрес, спам-фильтры, переполненный ящик). Заказчик отвечает за достоверность своих данных и за право распространять предоставленные документы.</p>
<h2 id="refund">5. Возврат средств</h2>
<p><b>Главное правило.</b> Деньги можно вернуть только до старта услуги. Любой старт — это начало оказания услуги: после него возврат не производится.</p>
<ul>
<li><b>До старта — полный возврат.</b> Рассылка ещё не стартовала (первое письмо не отправлено) и работа над резюме или письмом не начата — Заказчик может отказаться от заказа и получить всю сумму.</li>
<li><b>Старт рассылки — точка невозврата.</b> Как только отправлено первое письмо, услуга считается оказанной и средства не возвращаются. Не важно, сколько писем уже ушло и остановил ли Заказчик рассылку позже.</li>
<li><b>Заказ из нескольких рассылок.</b> Если в заказ входит несколько рассылок и хотя бы одна уже стартовала или завершилась, возврат не производится ни за одну из них, в том числе за ещё не запущенные.</li>
<li><b>Отмена рассылки в личном кабинете</b> останавливает отправку писем, но не является возвратом средств: то, что уже стартовало, оплачено.</li>
<li><b>Составление резюме или письма.</b> До начала работы — полный возврат; после начала работы возврат не производится, вместо него — бесплатные правки по замечаниям Заказчика.</li>
<li><b>Если по вине Исполнителя рассылка не была выполнена</b> — полный возврат или повторная рассылка на выбор Заказчика.</li>
</ul>
<p>Почему так: услуга оказывается по запросу Заказчика в выбранную им дату, и с первого отправленного письма Исполнитель уже расходует ресурсы — почтовые серверы, адресные базы и работу команды.</p>
<p>Для возврата до старта напишите ${contact} и укажите номер заказа. Деньги возвращаются на карту, с которой был сделан платёж, в течение 14 дней.</p>
<h2>6. Результат услуги</h2><p>Исполнитель <b>не гарантирует трудоустройство</b>, приглашение на собеседование и ответы компаний: решения принимают работодатели. Отсутствие ответов не является основанием для возврата средств за надлежащим образом оказанную услугу.</p>
<h2>7. Контакты и реквизиты</h2><p>${esc(who())}${env("LEGAL_INN") ? `, ИНН ${esc(env("LEGAL_INN"))}` : ""}. Связь: ${contact}.</p>`;
    return shell({title: (kind === "policy" ? "Политика конфиденциальности" : "Публичная оферта") + " — Vreise.ru", desc: kind === "policy" ? "Политика конфиденциальности Vreise.ru: какие данные мы собираем при оформлении заказа, как их храним и защищаем, сроки хранения и ваши права." : "Публичная оферта Vreise.ru: условия оказания услуг по рассылке резюме моряков и составлению резюме, стоимость, порядок оплаты, возврат и ответственность.", path: "/" + kind,
        hero: `<header class="hero short">${navTop(false)}</header>`, body: `<div class="legal">${kind === "policy" ? policy : offer}</div>`});
}


/* ---------- блог ---------- */
const crumbsHtml = items => `<nav class="crumbs" aria-label="Навигация">${items.map(([h, t]) => h ? `<a href="${h}">${esc(t)}</a>` : `<span>${esc(t)}</span>`).join(" / ")}</nav>`;
const crumbLd = items => ({"@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map(([path, name], i) => ({"@type": "ListItem", position: i + 1, name, item: siteUrl() + path}))});
const BLOG_TITLE = "Блог для моряков: резюме, сопроводительное письмо, поиск работы — Vreise.ru";
const BLOG_DESC = "Практические статьи для моряков: как составить резюме, написать сопроводительное письмо и письмо в крюинг, собрать документы и найти работу на судне. Советы по офшору, танкерам и рассылке резюме.";
const BLOG_KW = "блог для моряков, резюме моряка, сопроводительное письмо моряка, как написать в крюинг, где искать работу моряку, документы моряка, работа на офшорных судах, рассылка резюме";
function blogIndex(){
    const cards = B.SLUGS.map(sl => `<a class="bl-card" href="/blog/${sl}"><h2>${esc(B.A[sl].h1)}</h2><p>${esc(B.A[sl].lead)}</p><b>Читать →</b></a>`).join("");
    const body = `<div class="page blog">${crumbsHtml([["/", "Главная"], [null, "Блог"]])}<h1>Блог для моряков</h1>
<p class="sub">Как составить резюме, написать в крюинг и найти работу на судне — практические советы без воды.</p>
<div class="bl-grid">${cards}</div>${B.CTA}</div>`;
    return shell({title: BLOG_TITLE, desc: BLOG_DESC, keywords: BLOG_KW, path: "/blog", hero: `<header class="hero short">${navTop(false)}</header>`, body, jsonld: [
        crumbLd([["/", "Главная"], ["/blog", "Блог"]]),
        {"@context": "https://schema.org", "@type": "Blog", "@id": siteUrl() + "/blog#blog", name: "Блог для моряков — Vreise.ru", description: BLOG_DESC, url: siteUrl() + "/blog", inLanguage: "ru-RU", publisher: {"@id": siteUrl() + "/#org"},
            blogPost: B.SLUGS.map(sl => ({"@type": "BlogPosting", headline: B.A[sl].h1, url: siteUrl() + "/blog/" + sl, datePublished: B.A[sl].date}))},
        {"@context": "https://schema.org", ...ORG()}]});
}
function blogArticle(slug){
    const a = B.A[slug]; if(!a) return null;
    const faq = a.faq.map(([q, an]) => `<details><summary>${esc(q)}</summary><p>${esc(an)}</p></details>`).join("");
    const also = B.SLUGS.filter(x => x !== slug).slice(0, 5).map(x => `<a href="/blog/${x}">${esc(B.A[x].h1)}</a>`).join("");
    const body = `<div class="page blog">${crumbsHtml([["/", "Главная"], ["/blog", "Блог"], [null, a.h1]])}<h1>${esc(a.h1)}</h1><p class="sub">${esc(a.lead)}</p>
<article class="prose">${a.html}${B.CTA}<div class="faq blog-faq"><h2>Частые вопросы</h2>${faq}</div><div class="also"><h2>Читайте также</h2>${also}</div></article></div>`;
    const url = siteUrl() + "/blog/" + slug;
    return shell({title: a.t, desc: a.d, keywords: a.kw, path: "/blog/" + slug, ogType: "article", image: a.img || null, published: a.date, modified: a.date, hero: `<header class="hero short">${navTop(false)}</header>`, body, jsonld: [
        crumbLd([["/", "Главная"], ["/blog", "Блог"], ["/blog/" + slug, a.h1]]),
        {"@context": "https://schema.org", "@type": "Article", headline: a.h1, description: a.d, inLanguage: "ru-RU", datePublished: a.date, dateModified: a.date, mainEntityOfPage: {"@type": "WebPage", "@id": url}, url,
            keywords: a.kw, image: [siteUrl() + (a.img ? a.img.src : "/static/hero.jpg")], author: {"@type": "Organization", name: "Vreise.ru", url: siteUrl() + "/"}, publisher: {"@type": "Organization", name: "Vreise.ru", logo: {"@type": "ImageObject", url: siteUrl() + "/static/icon-192.png"}}},
        {"@context": "https://schema.org", "@type": "FAQPage", mainEntity: a.faq.map(([q, an]) => ({"@type": "Question", name: q, acceptedAnswer: {"@type": "Answer", text: an}}))}]});
}

const notFound = () => shell({title: "Страница не найдена — Vreise.ru", desc: "", noindex: true, hero: `<header class="hero short">${navTop(false)}</header>`,
    body: `<div class="page"><h1>Страница не найдена</h1><p class="sub">Такой страницы нет. <a href="/">Перейти на главную</a></p></div>`});

module.exports = {POSITIONS, VESSELS, ENGLISH, setReviews, reviewsPage, home, orderForm, orderPage, legal, notFound, shell, blogIndex, blogArticle};
