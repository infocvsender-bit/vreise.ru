/* Календарь выбора даты рассылки: занятые дни зачёркнуты красным (общий дневной лимит, /api/days → full), выходные и прошедшие серые.
   Подключается на формах заказа (type=date: #mailDate*, [data-sd]) — заменяет встроенный календарь браузера;
   в личном кабинете (type=datetime-local .ws/.we) — кнопка 📅 рядом с полем, время не трогаем. Одинаковый файл на обоих сайтах. */
(function(){
    if(window.__datepick) return; window.__datepick = 1;
    var REPL = 'input[type=date][id^="mailDate"],input[type=date][data-sd],input[type=date].jtd', BTN = 'input[type=datetime-local].ws,input[type=datetime-local].we';
    var TXT = {
        ru: {busy: "На {d} нет свободных мест — выберите другой день.", we: "Выходной — выберите будний день (пн–пт).", past: "Эта дата уже прошла.", free: "свободно", full: "занято", off: "выходной", prev: "Предыдущий месяц", next: "Следующий месяц", pick: "Выбрать дату"},
        uk: {busy: "На {d} немає вільних місць — оберіть інший день.", we: "Вихідний — оберіть будній день (пн–пт).", past: "Ця дата вже минула.", free: "вільно", full: "зайнято", off: "вихідний", prev: "Попередній місяць", next: "Наступний місяць", pick: "Обрати дату"},
        en: {busy: "No spots available on {d} — please choose another day.", we: "Weekend — please choose a weekday (Mon–Fri).", past: "This date has passed.", free: "available", full: "full", off: "weekend", prev: "Previous month", next: "Next month", pick: "Pick a date"}
    };
    function lang(){
        var l = ""; try { l = (typeof C !== "undefined" && C && C.lang) || ""; } catch(e){}
        if(!l){ var m = /^\/(ru|en|hi|ph|uk)(\/|$)/.exec(location.pathname); l = m ? m[1] : document.documentElement.lang || "ru"; }
        return l === "uk" ? "uk" : l === "ru" ? "ru" : l === "en" || l === "hi" || l === "ph" || l === "fil" ? "en" : "ru";
    }
    var T = function(){ return TXT[lang()]; };
    var loc = function(){ return {ru: "ru-RU", uk: "uk-UA", en: "en-GB"}[lang()]; };
    var p2 = function(n){ return (n < 10 ? "0" : "") + n; };
    var iso = function(y, m, d){ return y + "-" + p2(m + 1) + "-" + p2(d); };
    var ddmm = function(s){ return s.slice(8, 10) + "." + s.slice(5, 7); };
    function today(){ try { return new Date().toLocaleDateString("sv-SE", {timeZone: /vreise/i.test(location.hostname) ? "Europe/Moscow" : "Europe/Kyiv"}); } catch(e){ return new Date().toISOString().slice(0, 10); } }

    /* занятые дни: кэш 30 с на заказ (в кабинете свой заказ не считается занимающим место) */
    var CACHE = {};
    function days(except){
        var k = except || "", c = CACHE[k];
        if(c && Date.now() - c.at < 30e3) return c.p;
        var p = fetch("/api/days" + (except ? "?except=" + encodeURIComponent(except) : ""), {cache: "no-store"}).then(function(r){ return r.json(); }).then(function(d){ return d || {}; }).catch(function(){ return {}; });
        CACHE[k] = {at: Date.now(), p: p}; return p;
    }
    var exceptOf = function(inp){ var b = inp.closest && inp.closest("[data-k]"); return b && b.getAttribute("data-k") ? b.getAttribute("data-k").split(":")[0] : ""; };
    var isWe = function(s){ var w = new Date(s + "T12:00:00Z").getUTCDay(); return w === 0 || w === 6; };

    var css = document.createElement("style");
    css.textContent = ".dp{position:absolute;z-index:100000;width:304px;max-width:calc(100vw - 16px);background:#fff;color:#17202e;border:1px solid #d5dce6;border-radius:12px;box-shadow:0 12px 36px rgba(15,25,45,.22);padding:12px;font:14px/1.3 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}" +
        ".dp *{box-sizing:border-box}.dp-h{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}.dp-h b{font-size:15px}" +
        ".dp-n{width:32px;height:32px;border-radius:8px;border:1px solid #d5dce6;background:#fff;color:#17202e;font-size:16px;cursor:pointer;padding:0}.dp-n:disabled{opacity:.35;cursor:default}" +
        ".dp-g{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}.dp-w{font-size:11px;text-align:center;color:#6b778a;padding:3px 0}.dp-w.o{color:#aab3c1}" +
        ".dp-d{position:relative;aspect-ratio:1/1;min-width:0;border:0;border-radius:8px;background:transparent;color:#17202e;font:inherit;font-weight:600;cursor:pointer;padding:0;font-variant-numeric:tabular-nums}" +
        ".dp-d:hover{background:#eef2f8}.dp-d.o,.dp-d.p{color:#aab3c1;font-weight:400;cursor:default}.dp-d.o:hover,.dp-d.p:hover{background:transparent}" +
        ".dp-d.b,.dp-d.b:hover{color:#d4262c;background:#fdecec;text-decoration:line-through;text-decoration-thickness:2px;cursor:not-allowed;font-weight:600}" +
        ".dp-d.s,.dp-d.s:hover{background:#1f5eff;color:#fff;font-weight:700}.dp-d.t::after{content:'';position:absolute;left:50%;bottom:4px;width:4px;height:4px;margin-left:-2px;border-radius:50%;background:#1f5eff}.dp-d.s.t::after{background:#fff}" +
        ".dp-l{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:10px;font-size:12px;color:#6b778a}.dp-l i{display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:-3px;margin-right:5px;font-style:normal}" +
        ".dp-m{margin-top:8px;font-size:13px;color:#d4262c;min-height:0}.dp-m:empty{display:none}.dp-n:focus-visible,.dp-d:focus-visible,.dp-b:focus-visible{outline:2px solid #1f5eff;outline-offset:1px}" +
        ".dp-b{margin-left:6px;width:38px;height:38px;border-radius:8px;border:1px solid #d5dce6;background:#fff;font-size:17px;cursor:pointer;vertical-align:middle;padding:0}" +
        ".dp-warn{color:#d4262c;font-size:13px;margin-top:4px}input.dp-bad{border-color:#d4262c!important;outline-color:#d4262c}";
    document.head.appendChild(css);

    var pop = null, cur = null;
    function close(){ if(pop){ pop.remove(); pop = null; cur = null; } }
    function setValue(inp, s){
        var v = s;
        if(inp.type === "datetime-local") v = s + "T" + ((inp.value || "").slice(11, 16) || "10:00");
        inp.value = v;
        inp.dispatchEvent(new Event("input", {bubbles: true})); inp.dispatchEvent(new Event("change", {bubbles: true}));
    }

    function open(inp){
        close(); cur = inp;
        var D = {}, val = (inp.value || "").slice(0, 10), min = (inp.min || "").slice(0, 10) || today(), max = (inp.max || "").slice(0, 10);
        var base = /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : min, y = +base.slice(0, 4), m = +base.slice(5, 7) - 1, t0 = today();
        pop = document.createElement("div"); pop.className = "dp"; pop.setAttribute("role", "dialog"); document.body.appendChild(pop);
        function place(){
            var r = inp.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, sx = window.pageXOffset, sy = window.pageYOffset;
            var left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8)) + sx;
            var below = window.innerHeight - r.bottom, top = below >= h + 10 || r.top < h + 10 ? r.bottom + 6 + sy : r.top - h - 6 + sy;
            pop.style.left = left + "px"; pop.style.top = top + "px";
        }
        function draw(){
            var first = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), tx = T();
            var mn = new Date(Date.UTC(y, m, 1)).toLocaleDateString(loc(), {month: "long", year: "numeric", timeZone: "UTC"}); mn = mn.charAt(0).toUpperCase() + mn.slice(1);
            var h = '<div class="dp-h"><button type="button" class="dp-n" data-a="p" aria-label="' + tx.prev + '"' + (iso(y, m, 1) <= min.slice(0, 7) + "-01" ? " disabled" : "") + '>‹</button><b>' + mn + '</b><button type="button" class="dp-n" data-a="n" aria-label="' + tx.next + '">›</button></div><div class="dp-g">';
            for(var i = 0; i < 7; i++) h += '<div class="dp-w' + (i > 4 ? " o" : "") + '">' + new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(loc(), {weekday: "short", timeZone: "UTC"}) + '</div>';
            for(i = 0; i < first; i++) h += "<span></span>";
            for(var d = 1; d <= n; d++){
                var s = iso(y, m, d), c = "dp-d", wd = (first + d - 1) % 7;
                if(s < min || (max && s > max)) c += " p"; else if(wd > 4) c += " o"; else if((D.full || []).indexOf(s) >= 0) c += " b";
                if(s === val) c += " s"; if(s === t0) c += " t";
                h += '<button type="button" class="' + c + '" data-s="' + s + '">' + d + '</button>';
            }
            h += '</div><div class="dp-l"><span><i style="border:1px solid #d5dce6"></i>' + tx.free + '</span><span><i style="background:#fdecec;color:#d4262c;text-decoration:line-through;text-align:center;font-size:10px;line-height:14px">7</i>' + tx.full + '</span><span><i style="color:#aab3c1;text-align:center;font-size:10px;line-height:14px">6</i>' + tx.off + '</span></div><div class="dp-m" role="status"></div>';
            pop.innerHTML = h; place();
        }
        pop.addEventListener("mousedown", function(e){ e.stopPropagation(); });
        pop.addEventListener("click", function(e){
            var b = e.target.closest && e.target.closest("button"); if(!b) return;
            var a = b.getAttribute("data-a"), s = b.getAttribute("data-s"), msg = pop.querySelector(".dp-m"), tx = T();
            if(a === "p"){ m--; if(m < 0){ m = 11; y--; } return draw(); }
            if(a === "n"){ m++; if(m > 11){ m = 0; y++; } return draw(); }
            if(!s) return;
            if(b.classList.contains("p")){ msg.textContent = tx.past; return; }
            if(b.classList.contains("o")){ msg.textContent = tx.we; return; }
            if(b.classList.contains("b")){ msg.textContent = tx.busy.replace("{d}", ddmm(s)); return; }
            setValue(inp, s); close(); try { inp.focus(); } catch(e2){}
        });
        draw();
        days(exceptOf(inp)).then(function(d){ if(cur !== inp || !pop) return; D = d; draw(); });
    }
    document.addEventListener("mousedown", function(e){ if(pop && !pop.contains(e.target) && e.target !== cur && !(e.target.classList && e.target.classList.contains("dp-b"))) close(); }, true);
    document.addEventListener("keydown", function(e){ if(e.key === "Escape") close(); });
    window.addEventListener("resize", close);

    /* форма заказа: вместо встроенного календаря браузера */
    function isRepl(el){ return el && el.matches && el.matches(REPL) && !el.disabled; }
    document.addEventListener("mousedown", function(e){ if(isRepl(e.target)){ e.preventDefault(); } }, true);
    document.addEventListener("click", function(e){ if(isRepl(e.target)){ e.preventDefault(); e.stopPropagation(); if(cur === e.target) close(); else open(e.target); } }, true);
    document.addEventListener("keydown", function(e){
        if(!isRepl(e.target)) return;
        if(e.key === "Enter" || e.key === " " || e.key === "ArrowDown" || e.key === "F4"){ e.preventDefault(); open(e.target); }
        else if(e.key !== "Tab" && e.key !== "Escape" && !e.ctrlKey && !e.metaKey && e.key.length === 1) e.preventDefault();
    }, true);

    /* кабинет: кнопка 📅 рядом с полями «С / До» и предупреждение, если день занят */
    function warn(inp){
        var s = (inp.value || "").slice(0, 10), box = inp.closest("label") || inp.parentElement, w = box.querySelector(".dp-warn");
        if(!s){ if(w) w.remove(); inp.classList.remove("dp-bad"); return; }
        days(exceptOf(inp)).then(function(d){
            var bad = (d.full || []).indexOf(s) >= 0; w = box.querySelector(".dp-warn");
            if(bad && !w){ w = document.createElement("div"); w.className = "dp-warn"; box.appendChild(w); }
            if(w){ if(bad) w.textContent = T().busy.replace("{d}", ddmm(s)); else w.remove(); }
            inp.classList.toggle("dp-bad", bad);
        });
    }
    function enhance(){
        [].forEach.call(document.querySelectorAll(BTN), function(inp){
            if(inp.disabled || inp.__dp) return; inp.__dp = 1;
            var b = document.createElement("button"); b.type = "button"; b.className = "dp-b"; b.textContent = "📅"; b.title = T().pick; b.setAttribute("aria-label", T().pick);
            b.addEventListener("click", function(){ if(cur === inp) close(); else open(inp); });
            inp.insertAdjacentElement("afterend", b); warn(inp);
        });
    }
    document.addEventListener("change", function(e){ if(e.target.matches && e.target.matches(BTN)) warn(e.target); });
    var tm = 0, mo = new MutationObserver(function(){ clearTimeout(tm); tm = setTimeout(enhance, 80); });
    function start(){ enhance(); mo.observe(document.body, {childList: true, subtree: true}); }
    if(document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
