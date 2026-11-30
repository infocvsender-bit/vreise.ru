/* CRM Vreise.ru */
(function(){
    var view = document.getElementById("view"), tab = "orders", filter = "", search = "", mode = "board";
    var ST = {new: "Ждёт оплаты", claimed: "Клиент оплатил", paid: "Оплачен", in_progress: "В работе", done: "Выполнен", cancelled: "Отменён"};
    var JST = {wait: "ждёт", run: "идёт", pause: "пауза", done: "готово", stop: "остановлена"};
    function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]; }); }
    function rub(n){ return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " ₽"; }
    function dt(s){ return s ? new Date(s).toLocaleString("ru-RU", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"}) : "—"; }
    function api(path, opt){
        opt = opt || {};
        return fetch("/crm/api" + path, {method: opt.body ? "POST" : "GET", headers: {"Content-Type": "application/json"}, body: opt.body ? JSON.stringify(opt.body) : undefined}).then(function(r){
            if(r.status === 401){ location.reload(); throw new Error("auth"); }
            return r.json().then(function(j){ if(!r.ok) throw new Error(j.error || "Ошибка"); return j; });
        });
    }
    function alertErr(e){ if(e.message !== "auth") window.alert(e.message); }
    function readFile(file){ return new Promise(function(ok, no){ var r = new FileReader(); r.onload = function(){ ok({name: file.name, b64: String(r.result).split(",")[1] || ""}); }; r.onerror = no; r.readAsDataURL(file); }); }
    function readText(file){ return new Promise(function(ok, no){ var r = new FileReader(); r.onload = function(){ ok(String(r.result)); }; r.onerror = no; r.readAsText(file, "utf-8"); }); }

    /* ---------- резюме от ИИ ---------- */
    function aiPanel(id, o, ndocs){
        var box = document.getElementById("aibody"); if(!box) return;
        var $ = function(i){ return document.getElementById(i); };
        function go(fb){ api("/orders/" + id + "/ai-resume", {body: {feedback: fb || ""}}).then(function(){ aiPanel(id, o, ndocs); }).catch(alertErr); }
        api("/orders/" + id + "/ai-resume").then(function(r){
            box = document.getElementById("aibody"); if(!box) return;
            var a = r.ai, h = "";
            if(!r.key) return void (box.innerHTML = '<p style="color:#c0392b">Не задан ключ <b>ASSISTANT_API_KEY</b> в Railway Variables — ИИ не сможет собрать резюме.</p>');
            if(a && a.status === "run"){ box.innerHTML = '<p>⏳ ИИ читает анкету, старое резюме и файлы клиента и собирает резюме… обычно 1–3 минуты. Страница обновится сама.</p>'; setTimeout(function(){ aiPanel(id, o, ndocs); }, 5000); return; }
            if(!a || !a.data){
                h = (a && a.status === "error" ? '<p style="color:#c0392b">Не получилось: ' + esc(a.error || "ошибка") + "</p>" : "") +
                    '<p class="mut" style="margin:0 0 8px">ИИ прочитает анкету, старое резюме и все файлы, которые моряк приложил к заказу (файлов: ' + ndocs + '), и составит резюме в международном формате на английском. Вы проверите и отправите клиенту.</p>' +
                    '<div class="acts"><button class="btn gold sm" id="aigo">🤖 Собрать резюме по файлам клиента</button></div>';
                box.innerHTML = h; $("aigo").onclick = function(){ go(""); }; return;
            }
            var d = a.data, P = d.personal || {}, li = function(arr, c){ return arr && arr.length ? '<ul style="margin:4px 0 10px 18px;padding:0;' + (c || "") + '">' + arr.map(function(x){ return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : ""; };
            h = (a.status === "error" ? '<p style="color:#c0392b">Последняя пересборка не удалась: ' + esc(a.error || "") + " — показана предыдущая версия.</p>" : "") +
                '<p style="margin:0 0 6px"><b>Версия ' + a.version + "</b> · " + dt(a.updated_at) + " · <b>" + esc(d.full_name || "") + "</b> — " + esc(d.applied_position || "") + "</p>" +
                (d.summary ? '<p class="mut" style="margin:0 0 8px">' + esc(d.summary) + "</p>" : "") +
                '<p class="mut" style="margin:0 0 8px">Морской стаж: ' + (d.sea_service || []).length + " · Сертификаты и документы: " + (d.certificates || []).length + " · Образование: " + (d.education || []).length + " · Телефон: " + esc(P.phone || "—") + " · Дата рождения: " + esc(P.date_of_birth || "—") + "</p>" +
                ((d.missing || []).length ? '<p style="margin:6px 0 0"><b>⚠ Чего не нашлось в файлах — уточните у моряка:</b></p>' + li(d.missing, "color:#b9770e") : "") +
                ((d.notes || []).length ? '<p style="margin:6px 0 0"><b>Заметки ИИ:</b></p>' + li(d.notes) : "") +
                (a.feedbacks && a.feedbacks.length ? '<p class="mut" style="margin:6px 0 0">Уже внесены правки моряка (' + a.feedbacks.length + "): " + esc(a.feedbacks.join(" | ")).slice(0, 400) + "</p>" : "") +
                '<div class="acts"><a class="btn sm line" style="text-decoration:none;color:var(--deep);border-color:#9fb6bb" href="/crm/api/orders/' + id + '/ai-resume.docx">⬇ Скачать Word</a> <a class="btn sm line" style="text-decoration:none;color:var(--deep);border-color:#9fb6bb" href="/crm/api/orders/' + id + '/ai-resume.pdf">⬇ Скачать PDF</a> <button class="btn gold sm" id="aisend">✅ Отправить клиенту как готовое резюме</button></div>' +
                '<p style="margin:14px 0 4px"><b>Внести изменения моряка</b> <span class="mut">— впишите, что моряк просит поправить; ИИ пересоберёт текущую версию, остальное не тронет</span></p>' +
                '<textarea class="in" id="aifb" style="min-height:90px" placeholder="Например: телефон +7 900 111 22 33; в рейсе на MV Ocean должность была не AB, а Bosun; добавить сертификат ECDIS, № 12345, до 05.2029"></textarea>' +
                '<div class="acts"><button class="btn gold sm" id="aire">↻ Пересобрать с правками</button>' + (r.msgs && r.msgs.length ? '<button class="btn sm line" id="aimsg" style="color:var(--deep);border-color:#9fb6bb">Подставить сообщения клиента из чата</button>' : "") + '<button class="btn sm line" id="aifull" style="color:#a33;border-color:#e0b3a8">Собрать заново с нуля</button></div>';
            box.innerHTML = h;
            $("aire").onclick = function(){ var t = $("aifb").value.trim(); if(!t) return alert("Впишите, что поправить"); go(t); };
            if($("aimsg")) $("aimsg").onclick = function(){ $("aifb").value = r.msgs.slice().reverse().map(function(m){ return m.text; }).join("\n"); };
            $("aifull").onclick = function(){ if(confirm("Собрать резюме заново с нуля? Внесённые правки моряка пропадут из текущей версии.")){ api("/orders/" + id + "/ai-resume/reset", {body: {}}).then(function(){ go(""); }).catch(alertErr); } };
            $("aisend").onclick = function(){
                if(!confirm("Отправить это резюме клиенту на проверку? Клиент получит письмо «Резюме готово». Если вы его правили в Word — сначала загрузите свой файл в блоке «Готовое резюме» ниже.")) return;
                fetch("/crm/api/orders/" + id + "/ai-resume.docx", {credentials: "same-origin"}).then(function(x){ if(!x.ok) throw new Error("файл не получен"); return x.blob(); })
                    .then(function(bl){ return readFile(new File([bl], "CV_" + (d.full_name || "resume").replace(/[^\w]+/g, "_") + ".docx")); })
                    .then(function(fl){ return api("/orders/" + id + "/result", {body: fl}); }).then(function(){ order(id); alert("Резюме отправлено клиенту"); }).catch(alertErr);
            };
        }).catch(function(e){ box.innerHTML = '<p style="color:#c0392b">' + esc(e.message || e) + "</p>"; });
    }

    /* ---------- заказы ---------- */
    function orders(){
        api("/orders?status=" + (mode === "board" ? "" : encodeURIComponent(filter)) + "&q=" + encodeURIComponent(search)).then(function(d){
            if(mode === "board") return board(d);
            if(mode === "list") return table(d);
            var s = d.summary, fl = [["", "Все"]].concat(Object.keys(ST).map(function(k){ return [k, ST[k] + (s[k] ? " · " + s[k] : "")]; }));
            view.innerHTML = '<div class="flt">' + fl.map(function(f){ return '<button data-f="' + f[0] + '"' + (f[0] === filter ? ' class="on"' : "") + ">" + esc(f[1]) + "</button>"; }).join("") +
                '<input class="in" id="q" placeholder="Поиск: №, имя, e-mail" style="max-width:260px;padding:7px 12px" value="' + esc(search) + '"></div>' +
                '<div class="panel" style="padding:8px 14px;overflow:auto"><table class="t"><thead><tr><th>№</th><th>Дата</th><th>Услуга</th><th>Клиент</th><th>Сумма</th><th>Рассылка</th><th>Статус</th></tr></thead><tbody>' +
                (d.orders.length ? d.orders.map(function(o){ return '<tr class="click" data-id="' + o.id + '"><td><b>' + o.num + "</b></td><td>" + dt(o.created_at) + "</td><td>" + esc(o.title) + "</td><td>" + esc(o.first_name + " " + o.last_name) + '<br><span class="mut">' + esc(o.email) + '</span></td><td>' + rub(o.price) + '</td><td>' + (o.total ? o.sent + ' / ' + o.total + (o.failed ? ' <span class="mut">(ош. ' + o.failed + ')</span>' : '') : '<span class="mut">—</span>') + (o.email_ok ? '' : '<br><span class="mut" title="e-mail не подтверждён">⚠️ почта</span>') + '</td><td><span class="tag ' + o.status + '">' + esc(ST[o.status] || o.status) + "</span></td></tr>"; }).join("") : '<tr><td colspan="7" class="mut">Заказов пока нет</td></tr>') + "</tbody></table></div>";
            view.insertAdjacentHTML("afterbegin", modeSwitch()); bindMode();
            [].forEach.call(view.querySelectorAll("[data-f]"), function(b){ b.onclick = function(){ filter = b.getAttribute("data-f"); orders(); }; });
            [].forEach.call(view.querySelectorAll("tr.click"), function(r){ r.onclick = function(){ order(r.getAttribute("data-id")); }; });
            var q = document.getElementById("q"); q.onkeydown = function(e){ if(e.key === "Enter"){ search = q.value; orders(); } };
        }).catch(alertErr);
    }


    /* ---------- таблица заказов: суммы в рублях, «Часть Дима» = сумма минус 40% ---------- */
    var tFold = {}, tStatus = "", tService = "", tMonth = "", PAID = ["paid", "in_progress", "done"], DIMA = 0.6;
    function dfull(s){ return s ? new Date(s).toLocaleString("ru-RU", {day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"}) : "—"; }
    function mailDate(o, m){
        var j = (o.jobs || []).filter(function(x){ return x.m === m; })[0]; if(j && j.start_at) return dfull(j.start_at);
        var sc = []; try { sc = JSON.parse(o.schedule || "[]"); } catch(e){}
        var x = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/.exec(sc[m - 1] || ""); return x ? x[3] + "." + x[2] + "." + x[1] + " " + x[4] : "—";
    }
    function table(d){
        var mk = function(o){ var x = new Date(o.created_at); return String(x.getFullYear() * 100 + x.getMonth() + 1); };
        var all = d.orders.filter(function(o){ return (!tStatus || o.status === tStatus) && (!tService || (tService === "cv" ? o.kind === "cv" : o.kind === "mailing")) && (!tMonth || mk(o) === tMonth); });
        var rows = all.slice().sort(function(a, b){ return a.created_at < b.created_at ? 1 : -1; });
        var paid = function(o){ return !o.hold && (PAID.indexOf(o.status) >= 0) || (o.status === "cancelled" && !!o.done_at && !!o.paid_at); };  /* отмена клиентом после старта: деньги не возвращаются */
        var sum = function(list){ return list.filter(paid).reduce(function(a, o){ return a + Number(o.price); }, 0); };
        var dim = function(o){ return Math.round(Number(o.price) * DIMA); }, sumD = function(list){ return list.filter(paid).reduce(function(a, o){ return a + dim(o); }, 0); }, sumM = function(list){ return sum(list) - sumD(list); };
        var settled = Number(d.settled) || 0, out = function(o){ return paid(o) && Number(o.num) <= settled; }, sumOut = function(list){ return sumD(list.filter(out)); }, sumDue = function(list){ return sumD(list.filter(function(o){ return !out(o); })); };
        var tot = sum(rows), MN = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
        var groups = [], gi = {};
        rows.forEach(function(o){ var dd = new Date(o.created_at), k = dd.getFullYear() * 100 + dd.getMonth(); if(!gi[k]){ gi[k] = {k: k, t: MN[dd.getMonth()] + " " + dd.getFullYear(), l: []}; groups.push(gi[k]); } gi[k].l.push(o); });
        var th = ["№ заказа", "Дата заказа", "1 рассылка", "2 рассылка", "3 рассылка", "Имя Фамилия", "Статус", "Сумма заказа", "Часть Дима (60%)", "Часть Максима (40%)", "Услуга", "Тип судов", "Должность", "E-mail", "Телефон", "Резюме"];
        var body = groups.map(function(g){
            var gs = sum(g.l);
            var fold = !!tFold[g.k];
            return '<tr class="grp" data-g="' + g.k + '"><td colspan="' + th.length + '"><span class="car">' + (fold ? "▸" : "▾") + "</span> " + esc(g.t) + " · " + g.l.length + " заказ(ов) · зашло " + rub(gs) + " · Дима " + rub(sumD(g.l)) + " · Максим " + rub(sumM(g.l)) + (sumDue(g.l) ? " · к выплате Диме " + rub(sumDue(g.l)) : "") + "</td></tr>" + g.l.map(function(o){
                var files = (o.cv_name ? '<a href="/crm/api/orders/' + o.id + '/cv" onclick="event.stopPropagation()">📎 ' + esc(o.cv_name) + "</a>" : "") + (o.res_name ? '<div><a href="/crm/api/orders/' + o.id + '/res" onclick="event.stopPropagation()">📄 ' + esc(o.res_name) + "</a></div>" : "");
                var p = paid(o);
                return '<tr class="click' + (o.status === "cancelled" ? " canc" : "") + (out(o) ? " outd" : "") + '" data-id="' + o.id + '" data-gk="' + g.k + '"' + (fold ? ' style="display:none"' : "") + '><td><b>№' + o.num + "</b></td><td>" + dfull(o.created_at) + "</td><td>" + (o.base ? mailDate(o, 1) : "—") + "</td><td>" + (o.base && Number(o.times) > 1 ? mailDate(o, 2) : "—") + "</td><td>" + (o.base && Number(o.times) > 2 ? mailDate(o, 3) : "—") + "</td><td>" + esc(((o.first_name || "") + " " + (o.last_name || "")).trim()) + "</td><td>" + esc(ST[o.status] || o.status) + (out(o) ? ' <span class="outb">✅ выведено</span>' : "") + '</td><td class="num">' + (p ? rub(o.price) : '<span class="mut">' + rub(o.price) + "</span>") + '</td><td class="num">' + (p ? "<b>" + rub(dim(o)) + "</b>" : '<span class="mut">—</span>') + '</td><td class="num">' + (p ? "<b>" + rub(o.price - dim(o)) + "</b>" : '<span class="mut">—</span>') + "</td><td>" + esc(o.title) + (Number(o.cover) ? " + персональное письмо" : "") + "</td><td>" + esc(o.vessel || "—") + "</td><td>" + esc(o.position || "—") + "</td><td>" + esc(o.email) + "</td><td>" + esc(o.phone || "—") + "</td><td>" + (files || "—") + "</td></tr>";
            }).join("");
        }).join("");
        var opts = function(map, cur){ return Object.keys(map).map(function(k){ return '<option value="' + k + '"' + (k === cur ? " selected" : "") + ">" + esc(map[k]) + "</option>"; }).join(""); };
        var monOpts = {"": "Все месяцы"}, seen = {}; d.orders.slice().sort(function(a, b){ return a.created_at < b.created_at ? 1 : -1; }).forEach(function(o){ var k = mk(o); if(!seen[k]){ seen[k] = 1; var x = new Date(o.created_at); monOpts[k] = MN[x.getMonth()] + " " + x.getFullYear(); } });
        var stOpts = {}; stOpts[""] = "Все статусы"; Object.keys(ST).forEach(function(k){ stOpts[k] = ST[k]; });
        view.innerHTML = '<div class="flt tbar"><b style="font-size:18px">📋 Таблица заказов</b><span class="mut">заказов: ' + rows.length + "</span>" +
            '<input class="in" id="q" placeholder="Поиск: имя, e-mail, телефон, №, должность" style="max-width:300px;padding:7px 12px" value="' + esc(search) + '">' +
            '<select class="in" id="tmo" style="max-width:190px;padding:7px 10px">' + opts(monOpts, tMonth) + '</select><select class="in" id="tst" style="max-width:170px;padding:7px 10px">' + opts(stOpts, tStatus) + '</select><select class="in" id="tsv" style="max-width:170px;padding:7px 10px">' + opts({"": "Все услуги", mailing: "Рассылки", cv: "Резюме"}, tService) + '</select>' +
            '<button class="btn sm" id="tfold" type="button">' + (groups.length && groups.every(function(g){ return tFold[g.k]; }) ? "▾ Развернуть всё" : "▸ Свернуть всё") + '</button><button class="btn gold sm" id="tcsv" type="button">⬇ Excel (CSV)</button></div>' +
            '<div class="tcards"><div><span>Всего зашло</span><b>' + rub(tot) + '</b></div><div class="d"><span>Дима · 60%</span><b>' + rub(sumD(rows)) + '</b></div><div class="m"><span>Максим · 40%</span><b>' + rub(sumM(rows)) + '</b></div><div class="o"><span>Выведено Диме</span><b>' + rub(sumOut(rows)) + '</b></div><div class="u"><span>К выплате Диме</span><b>' + rub(sumDue(rows)) + '</b></div></div>' +
            '<div class="settle"><span>💸 Максим выплатил Диме за заказы до №</span><input class="in" id="stl" type="number" min="0" placeholder="1401" value="' + (settled || "") + '"><span>включительно</span><button class="btn gold sm" id="stlok" type="button">Отметить</button>' + (settled ? '<button class="btn sm" id="stlx" type="button">Сбросить</button><span class="mut">сейчас выведено до №' + settled + "</span>" : '<span class="mut">пока ничего не отмечено</span>') + "</div>" + '<div class="panel tbl" style="padding:0;overflow:auto;max-height:78vh"><table class="t wide"><thead><tr>' + th.map(function(h){ return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" + (body || '<tr><td colspan="' + th.length + '" class="mut" style="padding:20px">Заказов нет</td></tr>') + "</tbody></table></div>";
        view.insertAdjacentHTML("afterbegin", modeSwitch()); bindMode();
        [].forEach.call(view.querySelectorAll("tr.click"), function(r){ r.onclick = function(){ order(r.getAttribute("data-id")); }; });
        var q = document.getElementById("q"); q.onkeydown = function(e){ if(e.key === "Enter"){ search = q.value; orders(); } };
        var setFold = function(k, f){ tFold[k] = f; [].forEach.call(view.querySelectorAll('tr[data-gk="' + k + '"]'), function(r){ r.style.display = f ? "none" : ""; }); var h = view.querySelector('tr.grp[data-g="' + k + '"] .car'); if(h) h.textContent = f ? "▸" : "▾"; };
        [].forEach.call(view.querySelectorAll("tr.grp"), function(r){ r.onclick = function(){ var k = r.getAttribute("data-g"); setFold(k, !tFold[k]); var all = groups.every(function(g){ return tFold[g.k]; }); document.getElementById("tfold").textContent = all ? "▾ Развернуть всё" : "▸ Свернуть всё"; }; });
        document.getElementById("tfold").onclick = function(){ var all = groups.length && groups.every(function(g){ return tFold[g.k]; }); groups.forEach(function(g){ setFold(g.k, !all); }); this.textContent = all ? "▸ Свернуть всё" : "▾ Развернуть всё"; };
        document.getElementById("stlok").onclick = function(){ var n = Number(document.getElementById("stl").value); if(!(n > 0)) return alert("Введите номер заказа, например 1401"); if(!confirm("Отметить заказы до №" + n + " включительно как «выведено» (выплачено Диме)?")) return; api("/settle", {body: {num: n}}).then(function(){ orders(); }).catch(alertErr); };
        var sx = document.getElementById("stlx"); if(sx) sx.onclick = function(){ if(confirm("Снять все отметки «выведено»?")) api("/settle", {body: {num: 0}}).then(function(){ orders(); }).catch(alertErr); };
        document.getElementById("tmo").onchange = function(){ tMonth = this.value; table(d); };
        document.getElementById("tst").onchange = function(){ tStatus = this.value; table(d); };
        document.getElementById("tsv").onchange = function(){ tService = this.value; table(d); };
        document.getElementById("tcsv").onclick = function(){
            var csv = [th.concat([]).join(";")].concat(rows.map(function(o){ var p = paid(o);
                return [o.num, dfull(o.created_at), o.base ? mailDate(o, 1) : "", o.base && o.times > 1 ? mailDate(o, 2) : "", o.base && o.times > 2 ? mailDate(o, 3) : "", ((o.first_name || "") + " " + (o.last_name || "")).trim(), ST[o.status] || o.status, Math.round(o.price), p ? dim(o) : "", p ? Math.round(o.price) - dim(o) : "", o.title, o.vessel || "", o.position || "", o.email, o.phone || "", o.cv_name || o.res_name || ""].map(function(x){ return '"' + String(x == null ? "" : x).replace(/"/g, '""') + '"'; }).join(";"); })).join("\r\n");
            var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], {type: "text/csv;charset=utf-8"})); a.download = "zakazy-vreise-" + new Date().toISOString().slice(0, 10) + ".csv"; a.click();
        };
    }

    /* ---------- доска заказов (канбан) ---------- */
    function modeSwitch(){ return '<div class="flt" id="msw"><button data-m="board"' + (mode === "board" ? ' class="on"' : "") + '>🗂 Доска</button><button data-m="list"' + (mode === "list" ? ' class="on"' : "") + ">📋 Таблица</button></div>"; }
    function bindMode(){ [].forEach.call(document.querySelectorAll("#msw [data-m]"), function(b){ b.onclick = function(){ mode = b.getAttribute("data-m"); orders(); }; }); }
    var COLS = [["new", "🆕 Ждёт оплаты", "#e0a030"], ["claimed", "💬 Проверка оплаты", "#e05a2a"], ["paid", "💰 Оплачен", "#2f9e63"], ["work", "🛠 В работе", "#3b78c9"],
        ["run", "📨 Рассылка", "#6b4fd8"], ["done", "✅ Выполнен", "#0A3340"], ["cancelled", "✖ Отменён", "#a33"]];
    var COLORS = ["#b04a3c", "#3f51b5", "#2f9e8f", "#8e5bb5", "#c77d1a", "#3a7ca5", "#6b8e23"];
    function colOf(o){ if(o.status === "in_progress") return (o.jobs || []).some(function(j){ return j.status === "run"; }) ? "run" : "work"; return o.status; }
    function initials(o){ return ((o.first_name || "?")[0] + (o.last_name || "")[0]).toUpperCase(); }
    function pill(cls, t){ return '<div class="kb-p ' + cls + '">' + t + "</div>"; }
    function delOrder(id, num, done){
        if(!confirm("Удалить заказ №" + num + " НАВСЕГДА?\n\nБудут удалены карточка, файлы клиента, ответы компаний, история; рассылка остановится, ящики рассылки удалятся с серверов. Вернуть будет нельзя.")) return;
        api("/orders/" + id + "/delete", {body: {}}).then(function(r){ if(r && r.warn) alert(r.warn); done(); }).catch(alertErr);
    }
    var openCards = {};
    function card(o){
        var js = o.jobs || [], run = js.filter(function(j){ return j.status === "run"; }), pause = js.some(function(j){ return j.status === "pause"; }), wait = js.filter(function(j){ return j.status === "wait"; });
        var col = COLORS[(o.num || 0) % COLORS.length], pct = o.total ? Math.round((o.sent + o.failed) / o.total * 100) : 0, b = [];
        b.push(o.email_ok ? pill("ok", "✉️ Почта: ✅ подтверждена") : pill("bad", "✉️ Почта не подтверждена" + (o.base ? " — рассылка ждёт" : "")));
        if(o.base){
            if(o.kind === "cv" && o.res_name) b.push(o.res_ok ? pill("ok", "📄 Резюме: ✅ подтверждено клиентом") : pill("warn", "📄 Резюме: ⏳ ждёт подтверждения клиента"));
            if(o.kind === "mailing" && !o.cv_name) b.push(pill("bad", "📎 Резюме не прикреплено — рассылка ждёт клиента"));
            ;
            if(Number(o.cover)) b.push(o.cover_ok ? pill("ok", "💌 Персональное письмо: ✅ подтверждено") : pill("warn", "💌 Персональное письмо: ⏳ " + (o.status === "new" || o.status === "claimed" ? "после оплаты" : "нужно составить / подтвердить")));
            else b.push(pill("", o.own_letter ? "📝 своё письмо" : "📝 стандартное письмо"));
        }
        if(js.length && o.total) b.push('<div class="kb-prog"><i style="width:' + pct + '%"></i></div>' + pill("", "📨 Отправлено <b>" + pct + "%</b> · " + o.sent.toLocaleString("ru-RU") + " из " + o.total.toLocaleString("ru-RU")));
        if(o.hold) b.push(pill("bad", "⛔ Заказ заморожен"));
        if(pause) b.push(pill("warn", "⏸ Рассылка на паузе"));
        if(o.base){   /* рассылки 1-2-3 прямо в карточке: дата и время старта, статус и % */
            var n = Math.max(1, Math.min(3, Number(o.times) || 1)), L = "";
            for(var m = 1; m <= n; m++){
                var j = js.filter(function(x){ return x.m === m; })[0], st = !j ? "" : j.status === "run" ? " · идёт" + (j.total ? " " + Math.round((j.sent + j.failed) / j.total * 100) + "%" : "") : j.status === "pause" ? " · ⏸ пауза" : j.status === "done" ? " · ✅ готово" : j.status === "stop" ? " · остановлена" : j.status === "cancel" || j.status === "cancelled" ? " · отменена" : j.status === "wait" ? " · ждёт" : "";
                L += '<div class="kb-m"><b>' + m + "</b> " + mailDate(o, m).replace(/^(\d+\.\d+)\.\d{4}/, "$1") + st + "</div>";
            }
            b.push('<div class="kb-ms"><span class="mut">Рассылки</span>' + L + "</div>");
        }
        if(o.replies) b.push(pill("ok", "💬 Ответов компаний: " + o.replies));
        if(o.kind === "cv"){   /* резюме: этапы + раскрывающаяся анкета (как карточка рассылки, но с подробностями) */
            var paid = ["paid", "in_progress", "done"].indexOf(o.status) >= 0, ai = o.ai;
            b.push(pill(o.docs ? "ok" : "warn", "📎 Документов: <b>" + (o.docs || 0) + "</b>" + (o.docs || !paid ? "" : " — попросите прислать")));
            b.push(pill(ai && ai.status === "ready" ? "ok" : ai && ai.status === "error" ? "bad" : "", ai ? (ai.status === "ready" ? "🤖 ИИ-резюме v" + ai.version + ": готово" : ai.status === "run" ? "🤖 ИИ собирает резюме…" : "🤖 ИИ: ошибка") : "🤖 ИИ-резюме не собиралось"));
            b.push(o.res_name ? pill("ok", "📄 Резюме отправлено клиенту") : pill(paid ? "warn" : "", "📄 Резюме: " + (paid ? "нужно составить" : "после оплаты")));
            var x = o.cvx || {}, row = function(k, v){ return v ? "<div><span>" + k + "</span> " + esc(v) + "</div>" : ""; };
            var more = row("📞 Телефон", o.phone) + row("✉️ E-mail", o.email) + row("🎂 Родился", x.dob) + row("📍 Город", x.location) + row("🗣 Английский", x.english) + row("💵 Мин. зарплата", x.minSalary ? x.minSalary + " USD" : "") + row("🎓 Учёба", x.school) + row("🚢 Опыт на судах", x.vesselExp) + row("🔗 LinkedIn", x.linkedin) + row("💬 Мессенджеры", (x.messengers || []).join(", ")) + row("👪 Родственник", x.nok) + row("📝 Комментарий", x.comment);
            if(more) b.push('<button class="kb-more" data-more="' + o.id + '" type="button">' + (openCards[o.id] ? "▴ Скрыть анкету" : "▾ Анкета и подробности") + '</button><div class="kb-x"' + (openCards[o.id] ? "" : " hidden") + ">" + more + "</div>");
        }
        var ti = [o.position, o.vessel].filter(Boolean).join(" · ");
        return '<div class="kb-c" data-id="' + o.id + '"><button class="kb-del" data-del="' + o.id + '" data-num="' + o.num + '" title="Удалить заказ" type="button">🗑</button><div class="kb-h"><span>№' + o.num + (o.base ? " · 📨" : "") + (o.kind === "cv" ? " · 📄" : "") + "</span><b class=\"kb-pr\">" + rub(o.price) + "</b></div>" +
            '<div class="kb-who"><span class="kb-av" style="background:' + col + '">' + esc(initials(o)) + '</span><div class="kb-n"><b>' + esc(o.first_name + " " + o.last_name) + "</b><small>" + esc(ti) + "</small></div></div>" +
            '<div class="kb-t">' + esc(o.title) + ' <span class="mut">· ' + dt(o.created_at) + "</span></div>" + b.join("") + "</div>";
    }
    function board(d){
        var by = {}; COLS.forEach(function(c){ by[c[0]] = []; }); d.orders.forEach(function(o){ (by[colOf(o)] || (by[colOf(o)] = [])).push(o); });
        /* пустые колонки сворачиваются в узкую полоску — доска помещается на экран без прокрутки */
        var tpl = COLS.map(function(){ return "minmax(165px,250px)"; }).join(" ");
        var open = d.orders.length;
        var h = modeSwitch() + '<div class="flt"><input class="in" id="q" placeholder="Поиск: №, имя, e-mail" style="max-width:260px;padding:7px 12px" value="' + esc(search) + '"><span class="mut">Всего заказов: ' + d.orders.length + (open ? "" : " · заказов пока нет") + "</span></div>" + '<div class="kb" style="grid-template-columns:' + tpl + '">';
        COLS.forEach(function(c){
            var list = by[c[0]], sum = list.reduce(function(a, o){ return a + o.price; }, 0), cap = c[0] === "cancelled" ? 10 : c[0] === "done" ? 20 : 500;
            h += '<div class="kb-col" style="border-top-color:' + c[2] + '"><div class="kb-ch"><span><i style="background:' + c[2] + '"></i>' + c[1] + '</span><b>' + list.length + "</b></div>" + (list.length ? '<div class="mut" style="margin:-4px 0 8px 2px">' + rub(sum) + "</div>" : "") +
                (list.length ? list.slice(0, cap).map(card).join("") + (list.length > cap ? '<p class="mut" style="text-align:center">…ещё ' + (list.length - cap) + " (смотрите во вкладке «Список»)</p>" : "") : '<div class="kb-empty">Пусто</div>') + "</div>";
        });
        view.innerHTML = h + "</div>"; bindMode();
        [].forEach.call(view.querySelectorAll(".kb-c"), function(c){ c.onclick = function(){ order(c.getAttribute("data-id")); }; });
        [].forEach.call(view.querySelectorAll(".kb-more"), function(b){ b.onclick = function(e){ e.stopPropagation(); var id = b.getAttribute("data-more"), x = b.nextElementSibling; x.hidden = !x.hidden; openCards[id] = !x.hidden; b.textContent = x.hidden ? "▾ Анкета и подробности" : "▴ Скрыть анкету"; }; });
        [].forEach.call(view.querySelectorAll(".kb-del"), function(b){ b.onclick = function(e){ e.stopPropagation(); delOrder(b.getAttribute("data-del"), b.getAttribute("data-num"), orders); }; });
        var q = document.getElementById("q"); q.onkeydown = function(e){ if(e.key === "Enter"){ search = q.value; orders(); } };
    }

    function order(id){
        api("/orders/" + id).then(function(d){
            var o = d.order, cv = o.kind === "cv";
            var h = '<p><a href="#" id="back">← К заказам</a></p><div class="panel"><h3>Заказ №' + o.num + ' · <span class="tag ' + o.status + '">' + esc(ST[o.status] || o.status) + "</span></h3><div class=\"kv\">" +
                "<b>Услуга</b><span>" + esc(o.title) + " — " + rub(o.price) + "</span>" + (d.baseInfo ? "<b>База</b><span>" + esc(d.baseInfo.name) + (d.baseInfo.extraName ? " + " + esc(d.baseInfo.extraName) : "") + "</span>" : "") + "<b>Клиент</b><span>" + esc(o.first_name + " " + o.last_name) + "</span><b>E-mail</b><span>" + esc(o.email) + "</span>" +
                (o.phone ? "<b>Телефон</b><span>" + esc(o.phone) + "</span>" : "") + (o.position ? "<b>Должность</b><span>" + esc(o.position) + "</span>" : "") + (o.vessel ? "<b>Суда</b><span>" + esc(o.vessel) + "</span>" : "") +
                "<b>Подтверждение e-mail</b><span>" + (o.email_ok ? "✅ подтверждён " + dt(o.email_ok) : "⚠️ не подтверждён <button class=\"btn sm gold\" id=\"emok\" style=\"margin-left:8px\">Отметить подтверждённым</button>") + "</span><b>Оформлен</b><span>" + dt(o.created_at) + "</span><b>Нажал «оплатил»</b><span>" + dt(o.claimed_at) + "</span><b>Оплата подтверждена</b><span>" + dt(o.paid_at) + "</span>" +
                '<b>Страница клиента</b><span><a href="' + esc(d.link) + '" target="_blank">' + esc(d.link) + "</a></span>" +
                (o.cv_name ? '<b>Файл клиента</b><span><a href="/crm/api/orders/' + o.id + '/cv">' + esc(o.cv_name) + "</a></span>" : "") + "</div>" +
                (o.letter ? '<p class="mut" style="margin-top:12px">Письмо клиента:</p><div class="pre">' + esc(o.letter) + "</div>" : "") +
                (o.exclude ? '<p class="mut" style="margin-top:12px">Исключить:</p><div class="pre">' + esc(o.exclude) + "</div>" : "") +
                (o.comment ? '<p class="mut" style="margin-top:12px">Данные для резюме:</p><div class="pre">' + esc(o.comment) + "</div>" : "") +
                '<div class="acts">' + (["new", "claimed"].indexOf(o.status) >= 0 ? '<button class="btn gold sm" id="confirm">✔ Подтвердить оплату и запустить</button>' : "") +
                (["done", "cancelled"].indexOf(o.status) < 0 ? (o.hold ? '<button class="btn gold sm" id="unhold">▶ Снять заморозку</button>' : '<button class="btn sm line" id="hold" style="color:#a33;border-color:#e0b3a8">⛔ Заморозить заказ</button>') : "") + (["done", "cancelled"].indexOf(o.status) < 0 ? '<button class="btn sm red" id="cancel">Отменить заказ</button>' : "") + '<button class="btn sm line" id="delorder" style="color:#a33;border-color:#e0b3a8">🗑 Удалить заказ</button></div></div>';
            if(cv && o.base && o.res_name && !o.res_ok) h += '<div class="panel" style="border:2px solid #f2b400"><h3>📄 Резюме отправлено клиенту — ждём его подтверждения</h3><p class="mut">Рассылка стартует только после того, как клиент проверит резюме в кабинете и нажмёт «Подтвердить» (и подтвердит e-mail). Нужна правка — загрузите новый файл в блоке результата: клиент получит его снова.</p><div class="acts"><button class="btn sm line" id="resskip" style="color:var(--deep);border-color:#9fb6bb">Запустить без подтверждения клиента</button></div></div>';
            if(Number(o.cover)) h += '<div class="panel" style="border:2px solid #f2b400"><h3>💌 Персональное письмо (оплачено клиентом)</h3>' + (d.def ?
                (o.cover_ok ? '<p class="mut">✅ Клиент подтвердил письмо ' + dt(o.cover_ok) + '. Новое сохранение снова уйдёт ему на подтверждение, но на уже идущую рассылку не повлияет.</p>' : o.draft_letter ? '<p class="mut" style="color:#b9770e">Письмо отправлено клиенту — <b>ждём его подтверждения</b>, рассылка стоит. Можно поправить и отправить заново.</p>' : '<p class="mut" style="color:#b9770e">Письмо ещё не написано — <b>рассылка ждёт</b>. Отредактируйте текст ниже (подставлен стандартный), сохраните — клиент получит его на подтверждение.</p>') +
                '<input class="in" id="cvs" value="' + esc((o.subject && String(o.subject).trim()) || d.def.subject) + '" placeholder="Тема письма"><textarea class="in" id="cvt" style="min-height:260px;margin-top:10px">' + esc(o.draft_letter || o.letter || d.def.text) + '</textarea>' +
                '<div class="acts"><button class="btn gold sm" id="cvgo">Отправить клиенту на подтверждение</button>' + (o.cover_ok ? "" : '<button class="btn sm line" id="cvskip" style="color:var(--deep);border-color:#9fb6bb">Запустить без подтверждения (стандартное письмо)</button>') + '</div>' :
                '<p class="mut">У заказа нет рассылки: напишите письмо и отправьте клиенту файлом через блок «Переписка и история» → «Письмо клиенту».</p>') + '</div>';
            if(cv && ["paid", "in_progress", "done"].indexOf(o.status) >= 0) h += '<div class="panel" style="border:2px solid #7aa7b3"><h3>🤖 Резюме от ИИ</h3><div id="aibody" class="mut">Загрузка…</div></div>';
            if(cv && ["paid", "in_progress", "done"].indexOf(o.status) >= 0) h += '<div class="panel"><h3>Готовое резюме</h3>' + (o.res_name ? '<p>Загружено: <a href="/crm/api/orders/' + o.id + '/res">' + esc(o.res_name) + "</a></p>" : "<p class=\"mut\">Файл ещё не загружен.</p>") +
                '<input type="file" id="resf" class="in"><div class="acts"><button class="btn gold sm" id="resgo">Загрузить и отправить клиенту</button></div></div>';
            if(d.baseInfo){
                var opt = function(sel, none){ return (none ? '<option value="">— нет —</option>' : "") + d.baseInfo.options.filter(function(b){ return !none || b.key !== "test"; }).map(function(b){ return '<option value="' + b.key + '"' + (b.name === sel || b.key === sel ? " selected" : "") + ">" + esc(b.name) + "</option>"; }).join(""); };
                h += '<div class="panel"><h3>База рассылки</h3>' + (d.baseInfo.can ? '<p class="mut" style="margin-top:0">Можно заменить заказанную базу на любую другую (в том числе на «Тест» — ваши адреса из «Базы адресов»), пока не отправлено ни одного письма. Цена заказа не меняется; клиенту в кабинете остаётся название услуги из заказа.</p><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end"><label class="f" style="margin:0">База<select class="in" id="bsel">' + opt(o.base) + '</select></label><label class="f" style="margin:0">Дополнительная база<select class="in" id="bex">' + opt(o.extra_base || "", true) + '</select></label><button class="btn gold sm" id="bgo2">Применить</button></div>' : '<p class="mut" style="margin:0">Сейчас: <b>' + esc(d.baseInfo.name) + (d.baseInfo.extraName ? " + " + esc(d.baseInfo.extraName) : "") + '</b>. Рассылка уже началась — базу менять нельзя.</p>') + '</div>';
            }
            var editJobs = d.jobs.filter(function(j){ return ["wait", "pause"].indexOf(j.status) >= 0 && !Number(j.total) && !Number(j.sent); });
            if(editJobs.length) h += '<div class="panel"><h3>Время старта</h3>' + (d.baseInfo && d.baseInfo.test ? '<p class="mut" style="margin-top:0">Время — по Москве (06:00 МСК = 03:00 по Лондону). Для тестовой базы можно любое время и день, в том числе ночью и в выходные; «как можно скорее» — прямо сейчас, пауза между письмами короткая. Письма уйдут только после подтверждения оплаты и e-mail. Если заменить базу на реальную, снова действует окно будни 06:00–18:00 МСК.</p>' : '<p class="mut" style="margin-top:0">Время — по Москве. Отправка идёт только по будням с 06:00 до 18:00 МСК; «как можно скорее» — это ближайшее такое время. Письма уйдут только после подтверждения оплаты и e-mail клиента.</p>') + editJobs.map(function(j){
                return '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:8px 0"><b>Рассылка №' + j.m + '</b> <span class="mut">сейчас: ' + dt(j.start_at) + '</span><input class="in" type="datetime-local" style="width:auto" data-tj="' + j.id + '"><button class="btn sm gold" data-tg="' + j.id + '">Задать</button><button class="btn sm line" style="color:var(--deep);border-color:#9fb6bb" data-tn="' + j.id + '">Как можно скорее</button></div>'; }).join("") + '</div>';
            if((d.mails || []).length) h += '<div class="panel"><h3>✉️ Письма клиенту (' + d.mails.length + ')</h3><div style="overflow-x:auto"><table class="t"><tr><th>Письмо</th><th>Когда</th><th>Открыл</th><th>Нажал кнопку</th></tr>' + d.mails.map(function(m){ return '<tr><td>' + esc(m.subject) + (m.btn ? '<br><span class="mut">кнопка «' + esc(m.btn) + '»</span>' : '') + (m.status === "fail" ? ' <b style="color:#b42318">не ушло</b>' : '') + '</td><td>' + dt(m.sent_at) + '</td><td>' + (m.opened_at || m.clicked_at ? '✅ ' + dt(m.opened_at || m.clicked_at) : '—') + '</td><td>' + (m.clicked_at ? '✅ ' + dt(m.clicked_at) + (m.clicks > 1 ? ' · ' + m.clicks + ' раз' : '') : (m.btn ? '—' : '')) + '</td></tr>'; }).join("") + '</table></div></div>';
            var pj = d.jobs.filter(function(j){ return ["wait", "pause", "run"].indexOf(j.status) >= 0; });
            if(pj.length) h += '<div class="panel"><h3>📅 Рассылка перенесена</h3><p class="mut" style="margin-top:0">Выберите новую дату — клиенту сразу уйдёт письмо, пуш и плашка в личном кабинете. Не начатая рассылка стартует в этот день (с 06:00 МСК, выходной — на понедельник); уже идущая встанет на паузу и сама продолжится в этот день. По умолчанию причина — «в связи с большим количеством заявок», её можно изменить.</p>' + pj.map(function(j){
                return '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin:8px 0"><b style="align-self:center">Рассылка №' + j.m + '</b><label class="f" style="margin:0">Новая дата<input class="in" type="date" style="width:auto" data-pd="' + j.id + '"></label><label class="f" style="margin:0;flex:1;min-width:200px">Причина (клиент увидит)<input class="in" type="text" maxlength="300" value="в связи с большим количеством заявок" data-pr="' + j.id + '"></label><button class="btn sm gold" data-pg="' + j.id + '">Перенести и уведомить</button>' + (j.moved_to ? '<span class="mut">уже переносили на ' + dt(j.moved_to) + '</span>' : '') + '</div>'; }).join("") + '</div>';
            if(d.jobs.length) h += '<div class="panel"><h3>Рассылки</h3><table class="t"><thead><tr><th>№</th><th>Статус</th><th>Старт</th><th>Отправлено</th><th>Ошибок</th><th>Осталось</th><th></th></tr></thead><tbody>' +
                d.jobs.map(function(j){ return "<tr><td>" + j.m + "</td><td>" + esc(JST[j.status] || j.status) + (j.last_error ? '<br><span class="mut" style="color:#c0392b">' + esc(j.last_error) + "</span>" : "") + "</td><td>" + dt(j.start_at) + "</td><td>" + j.sent + " / " + j.total + "</td><td>" + j.failed + "</td><td>" + j.wait + '</td><td style="white-space:nowrap">' +
                    (["run", "wait"].indexOf(j.status) >= 0 ? '<button class="btn sm line jc" style="color:var(--deep);border-color:#9fb6bb" data-j="' + j.id + '" data-a="pause">Пауза</button> ' : "") +
                    (j.status === "pause" ? '<button class="btn sm gold jc" data-j="' + j.id + '" data-a="resume">Продолжить</button> ' : "") +
                    (j.failed > 0 ? '<button class="btn sm line jc" style="color:var(--deep);border-color:#9fb6bb" data-j="' + j.id + '" data-a="retry">Повторить ошибки</button> ' : "") +
                    (["run", "wait", "pause"].indexOf(j.status) >= 0 ? '<button class="btn sm red jc" data-j="' + j.id + '" data-a="stop">Стоп</button>' : "") + "</td></tr>"; }).join("") + "</tbody></table>" +
                (d.boxes.length ? '<p class="mut" style="margin:10px 0 4px">Ящики (удаление — и на почтовом сервере):</p>' + d.boxes.map(function(b){ return '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:3px 0"><span' + (b.deleted_at ? ' class="mut"' : "") + ">" + esc(b.email) + " (" + b.sent + (b.active ? "" : ", выкл") + (b.deleted_at ? ", удалён" : "") + ")</span>" + (b.deleted_at ? "" : '<button class="btn sm red" data-bd="' + b.id + '" data-be="' + esc(b.email) + '">🗑 Удалить</button>') + "</div>"; }).join("") +
                    (d.boxes.filter(function(b){ return !b.deleted_at; }).length > 1 ? '<div class="acts"><button class="btn sm red" id="bdall">🗑 Удалить все ящики заказа</button></div>' : "") : "") + "</div>";
            var D = d.details, DL = {linkedin: "LinkedIn", messengers: "Мессенджеры", location: "Местонахождение", dob: "Дата рождения", english: "Английский", minSalary: "Мин. зарплата, USD", school: "Учебное заведение", vesselExp: "Опыт на судах", engines: "Двигатели", eyes: "Глаза", height: "Рост, см", weight: "Вес, кг", overall: "Размер робы", shoe: "Размер обуви", nokName: "Родственник", nokRel: "Кем приходится", nokPhone: "Тел. родственника"};
            if(D) h += '<div class="panel"><h3>Анкета для резюме</h3><div class="kv">' + Object.keys(DL).filter(function(k){ return D[k] && D[k].length; }).map(function(k){ return "<b>" + DL[k] + "</b><span>" + esc(Array.isArray(D[k]) ? D[k].join(", ") : D[k]) + "</span>"; }).join("") + "</div></div>";
            if((d.docs && d.docs.length) || o.cv_name) h += '<div class="panel"><h3>Файлы клиента' + (d.docs && d.docs.length ? ' (' + d.docs.length + ')' : '') + '</h3><p style="margin:0 0 10px"><a class="btn gold sm" href="/crm/api/orders/' + o.id + '/files.zip">⬇ Скачать всё одним архивом (.zip)</a> <span class="mut">резюме + все документы + анкета</span></p>' + (d.docs || []).map(function(f){ return '<p style="margin:4px 0"><a href="/crm/api/orders/' + o.id + '/doc/' + f.id + '">' + esc(f.name) + '</a> <span class="mut">' + Math.round(f.size / 1024) + " КБ</span></p>"; }).join("") + "</div>";
            if(d.replies && d.replies.length) h += '<div class="panel"><h3>Ответы компаний (' + d.replies.length + ')</h3>' + d.replies.map(function(r){ return '<div style="margin:8px 0;padding:10px 12px;border-radius:10px;background:#f3f6f7"><span class="mut">' + dt(r.at) + " · " + esc(r.from_name || "") + " &lt;" + esc(r.from_email) + "&gt;" + (r.kind === "auto" ? " · автоответ" : "") + "</span><br><b>" + esc(r.subject || "(без темы)") + '</b><div class="pre" style="margin-top:4px">' + esc(r.text) + "</div></div>"; }).join("") + "</div>";
            if(d.sent && d.sent.length) h += '<div class="panel"><h3>Кому что отправлено (' + d.sent.length + (d.sent.length >= 1000 ? "+" : "") + ')</h3><p><a href="/crm/api/orders/' + o.id + '/sent.csv">⬇ Скачать полный список (CSV)</a></p><div style="max-height:360px;overflow:auto"><table class="t"><thead><tr><th>№</th><th>Время</th><th>Компания</th><th>Страна</th><th>E-mail</th><th>Статус</th></tr></thead><tbody>' +
                d.sent.slice(0, 400).map(function(s){ return "<tr><td>" + s.m + "</td><td>" + dt(s.sent_at) + "</td><td>" + esc(s.company || "—") + "</td><td>" + esc(s.country || "") + "</td><td>" + esc(s.email) + "</td><td>" + (s.status === "sent" ? "✅" : '<span style="color:#c0392b" title="' + esc(s.error || "") + '">❌ ошибка</span>') + "</td></tr>"; }).join("") + "</tbody></table></div></div>";
            h += '<div class="panel"><h3>Переписка и история</h3><div style="margin-bottom:14px;padding:14px;border:2px solid #2aa58a;border-radius:14px;background:#f1fbf8"><p style="margin:0 0 6px"><b>💬 Сообщение клиенту в личный кабинет</b></p><p class="mut" style="margin:0 0 8px">Текст сразу появится у клиента вверху его кабинета (блок «Сообщения от администрации») и в истории заказа. На почту ничего не уходит, если не поставить галочку.</p><textarea class="in" id="cm" placeholder="Что написать клиенту в кабинет" style="min-height:100px"></textarea><label style="display:flex;gap:8px;align-items:center;margin:8px 0 0;font-size:14px"><input type="checkbox" id="cmn"> Предупредить клиента коротким письмом (в письме только «новое сообщение» + кнопка «Личный кабинет», текста нет)</label><div class="acts"><button class="btn gold sm" id="cmgo">Отправить в кабинет</button></div></div><details style="margin-bottom:14px"><summary class="mut" style="cursor:pointer">Или отправить обычное письмо на e-mail (с темой и вложением)</summary><div style="margin-top:8px"><p class="mut" style="margin:0 0 6px">Письмо уйдёт на ' + esc(o.email) + ' и появится в истории; в письме будет только уведомление, текст — в кабинете</p><input class="in" id="rps" placeholder="Тема (необязательно)" style="margin-bottom:8px"><textarea class="in" id="rp" placeholder="Текст" style="min-height:100px"></textarea><input type="file" id="rpf" class="in" style="margin-top:8px"><p class="mut" style="margin:4px 0 0">Файл можно приложить (до 8 МБ) — он придёт вложением.</p><div class="acts"><button class="btn gold sm" id="rpgo">Отправить письмо клиенту</button></div></div></details><div style="display:flex;gap:8px;margin-bottom:12px"><input class="in" id="nt" placeholder="Внутренняя заметка (клиент не видит)"><button class="btn sm line" style="color:var(--deep);border-color:#9fb6bb" id="ntgo">Заметка</button></div>' +
                d.notes.map(function(n){ var chat = n.author === "Сообщение клиента" || n.author === "Ответ менеджера"; return '<p style="font-size:14px;margin:6px 0' + (chat ? ";padding:8px 10px;border-radius:10px;background:" + (n.author === "Ответ менеджера" ? "#e9f6f3" : "#fff3cd") : "") + '"><span class="mut">' + dt(n.at) + " · " + esc(n.author) + "</span><br>" + esc(n.text) + "</p>"; }).join("") + "</div>";
            view.innerHTML = h;
            var $ = function(i){ return document.getElementById(i); }, post = function(p, body, msg){
                if(msg && !confirm(msg)) return; return api(p, {body: body || {}}).then(function(){ order(id); }).catch(alertErr); };
            $("back").onclick = function(e){ e.preventDefault(); orders(); };
            [].forEach.call(view.querySelectorAll("[data-bd]"), function(b){ b.onclick = function(){ post("/boxes/" + b.getAttribute("data-bd") + "/delete", {}, "Удалить ящик " + b.getAttribute("data-be") + "? Он будет удалён и на почтовом сервере. Если это последний ящик идущей рассылки, она встанет на паузу."); }; });
            if($("bdall")) $("bdall").onclick = function(){ post("/orders/" + id + "/boxes/delete", {}, "Удалить ВСЕ ящики заказа №" + o.num + " (и на почтовом сервере)? Идущая рассылка встанет на паузу, пока не создадите новые."); };
            if($("bgo2")) $("bgo2").onclick = function(){ post("/orders/" + id + "/base", {base: $("bsel").value, extra: $("bex").value}, "Заменить базу заказа №" + o.num + " на «" + $("bsel").selectedOptions[0].text + "»" + ($("bex").value ? " + «" + $("bex").selectedOptions[0].text + "»" : "") + "?"); };
            [].forEach.call(view.querySelectorAll("[data-tg]"), function(b){ b.onclick = function(){ var v = view.querySelector('[data-tj="' + b.getAttribute("data-tg") + '"]').value; if(!v) return alert("Выберите дату и время"); post("/jobs/" + b.getAttribute("data-tg") + "/time", {at: v}); }; });
            [].forEach.call(view.querySelectorAll("[data-pg]"), function(b){ b.onclick = function(){ var jid = b.getAttribute("data-pg"), v = view.querySelector('[data-pd="' + jid + '"]').value, r = view.querySelector('[data-pr="' + jid + '"]').value; if(!v) return alert("Выберите дату"); post("/jobs/" + jid + "/postpone", {date: v, reason: r}, "Перенести рассылку на " + v.split("-").reverse().join(".") + " и уведомить клиента (письмо + кабинет + пуш)?"); }; });
            [].forEach.call(view.querySelectorAll("[data-tn]"), function(b){ b.onclick = function(){ post("/jobs/" + b.getAttribute("data-tn") + "/time", {now: true}, "Поставить старт на ближайшее разрешённое время?"); }; });
            if($("confirm")) $("confirm").onclick = function(){ post("/orders/" + id + "/confirm", {}, "Деньги на карте? Подтвердить оплату заказа №" + o.num + " и запустить работу?"); };
            if($("delorder")) $("delorder").onclick = function(){ delOrder(id, o.num, function(){ orders(); }); };
            if($("hold")) $("hold").onclick = function(){
                var t = prompt("⛔ Заморозить заказ №" + o.num + ": рассылки встанут на паузу, клиент ничего не сможет изменить.\n\nЧто показать клиенту в кабинете?", "Оплата по заказу не найдена. Заказ приостановлен до выяснения. Если вы оплатили — напишите менеджеру в чате и пришлите чек.");
                if(t === null) return; t = t.trim(); if(!t) return alert("Впишите текст для клиента");
                var ml = confirm("Отправить этот же текст клиенту письмом на e-mail?\nОК — да, Отмена — только в кабинете.");
                api("/orders/" + id + "/hold", {body: {text: t, mail: ml}}).then(function(){ order(id); }).catch(alertErr);
            };
            if($("unhold")) $("unhold").onclick = function(){ post("/orders/" + id + "/unhold", {}, "Снять заморозку? Рассылки продолжатся, клиент снова сможет менять заказ."); };
            if($("cancel")) $("cancel").onclick = function(){ post("/orders/" + id + "/cancel", {}, "Отменить заказ №" + o.num + "? Рассылки будут остановлены."); };
            if($("emok")) $("emok").onclick = function(){ post("/orders/" + id + "/email-ok", {}, "Отметить e-mail клиента подтверждённым вручную?"); };
            if($("cvgo")) $("cvgo").onclick = function(){
                if(!confirm("Отправить письмо клиенту на подтверждение? Рассылка начнётся после его «Подтвердить».")) return;
                api("/orders/" + id + "/cover-letter", {body: {subject: $("cvs").value, text: $("cvt").value}}).then(function(){ order(id); }).catch(alertErr);
            };
            if($("startskip")) $("startskip").onclick = function(){ post("/orders/" + id + "/start-skip", {}, "Запустить рассылку без нажатия «Старт рассылки» клиентом?"); };
            if($("resskip")) $("resskip").onclick = function(){ post("/orders/" + id + "/res-skip", {}, "Запустить рассылку без подтверждения резюме клиентом?"); };
            if($("cvskip")) $("cvskip").onclick = function(){ post("/orders/" + id + "/cover-skip", {}, "Снять ожидание и запустить рассылку со стандартным письмом, без подтверждения клиента?"); };
            $("ntgo").onclick = function(){ if($("nt").value.trim()) post("/orders/" + id + "/note", {text: $("nt").value}); };
            $("cmgo").onclick = function(){
                var t = $("cm").value.trim(); if(!t) return alert("Напишите текст сообщения");
                $("cmgo").disabled = true;
                api("/orders/" + id + "/cab-msg", {body: {text: t, notify: $("cmn").checked}}).then(function(){ order(id); alert("Сообщение появилось в кабинете клиента" + ($("cmn").checked ? " (и ушло короткое письмо)" : "")); }).catch(function(e){ $("cmgo").disabled = false; alertErr(e); });
            };
            $("rpgo").onclick = function(){
                if(!$("rp").value.trim()) return alert("Напишите текст письма");
                if(!confirm("Отправить письмо клиенту на " + o.email + "?")) return;
                var f = $("rpf").files[0]; $("rpgo").disabled = true;
                (f ? readFile(f) : Promise.resolve(null)).then(function(fl){ return api("/orders/" + id + "/reply", {body: {subject: $("rps").value, text: $("rp").value, file: fl}}); })
                    .then(function(){ order(id); alert("Письмо отправлено клиенту"); }).catch(function(e){ $("rpgo").disabled = false; alertErr(e); });
            };
            [].forEach.call(view.querySelectorAll(".jc"), function(b){ b.onclick = function(){ post("/jobs/" + b.getAttribute("data-j") + "/" + b.getAttribute("data-a"), {}, b.getAttribute("data-a") === "stop" ? "Остановить рассылку? Продолжить её будет нельзя." : ""); }; });
            if($("aibody")) aiPanel(id, o, d.docs ? d.docs.length : 0);
            if($("resgo")) $("resgo").onclick = function(){
                var f = $("resf").files[0]; if(!f) return alert("Выберите файл");
                readFile(f).then(function(fl){ return post("/orders/" + id + "/result", fl, "Отправить клиенту письмо «Резюме готово»?"); }).catch(alertErr);
            };
        }).catch(alertErr);
    }

    /* ---------- базы ---------- */
    function bases(){
        api("/bases").then(function(d){
            view.innerHTML = '<div class="panel"><h3>Адреса в базах · всего ' + d.total + "</h3><table class=\"t\"><tbody>" + d.bases.concat([{key: "all", name: "Все адреса (общий список)"}, {key: "test", name: d.testName + " — служебная, только для владельца"}]).map(function(b){ return "<tr><td>" + esc(b.name) + "</td><td><b>" + (b.key === "all" ? d.total : (d.byBase[b.key] || 0)) + '</b></td><td style="text-align:right"><a class="btn sm line" style="color:var(--deep);border-color:#9fb6bb" href="/crm/api/bases/' + b.key + '.csv">⬇ CSV</a></td></tr>'; }).join("") + "</tbody></table>" +
                '<p class="mut" style="margin-top:10px">Рассылка идёт только по адресам из этих баз. Адреса хранятся в базе данных, не в репозитории.</p></div>' +
                '<div class="panel"><h3>Тестовая база «' + esc(d.testName) + '»</h3><p class="mut" style="margin-top:0">Ваши адреса для проверки: по одной строке «e-mail, название компании». Клиенты эту базу не видят и заказать не могут; в реальные базы она не попадает. Поставить её можно в карточке заказа (блок «База рассылки») до старта рассылки. Сохранение заменяет весь список.</p><textarea class="in" id="tt" style="min-height:130px" placeholder="my@mail.com, Тестовая компания"></textarea><div class="acts"><button class="btn gold sm" id="tgo">Сохранить тестовую базу</button></div><p id="tmsg" class="mut" style="margin-top:8px"></p></div>' +
                '<div class="panel"><h3>Загрузить адреса</h3><p class="mut" style="margin-bottom:12px">Подойдёт список e-mail (по одному в строке, можно «email,компания») или CSV с колонками email, company, country, fleets, bases. Если в файле нет колонки bases — выберите базу, в которую добавить.</p>' +
                '<label class="f">Добавить в базу<select class="in" id="bs"><option value="">— по колонке bases из файла —</option>' + d.bases.map(function(b){ return '<option value="' + b.key + '">' + esc(b.name) + "</option>"; }).join("") + "</select></label>" +
                '<div style="margin-top:14px"><label class="f">Файл CSV / TXT<input class="in" type="file" id="bf" accept=".csv,.txt,text/csv,text/plain"></label></div>' +
                '<div style="margin-top:14px"><label class="f">…или вставьте список<textarea class="in" id="bt" style="min-height:120px"></textarea></label></div>' +
                '<div class="acts"><button class="btn gold sm" id="bgo">Загрузить</button></div><p id="bmsg" class="mut" style="margin-top:10px"></p></div>' +
                '<div class="panel"><h3>База «Россия»</h3><p class="mut">Адреса на .ru, .su, .рф, компании из России (страна) и с российскими номерами (+7 / 8 в колонке phone) попадают в базу «Россия» сами при загрузке. Эта кнопка добавит в «Россию» уже загруженные адреса.</p><div class="acts"><button class="btn sm" id="rurs">Добавить российские адреса в базу «Россия»</button></div><p id="rumsg" class="mut" style="margin-top:10px"></p></div>' +
                '<div class="panel"><h3>Очистить все базы</h3><p class="mut">Удалит все адреса. Введите слово «очистить».</p><div style="display:flex;gap:8px;margin-top:10px"><input class="in" id="cc" style="max-width:200px"><button class="btn sm red" id="cgo">Очистить</button></div></div>';
            var $ = function(i){ return document.getElementById(i); };
            api("/bases/test").then(function(t){ $("tt").value = t.rows.map(function(r){ return r.email + (r.company ? ", " + r.company : ""); }).join("\n"); }).catch(function(){});
            $("tgo").onclick = function(){ $("tmsg").textContent = "Сохраняю…"; api("/bases/test", {body: {text: $("tt").value}}).then(function(r){ $("tmsg").textContent = "Сохранено адресов: " + r.n; }).catch(function(e){ $("tmsg").textContent = ""; alertErr(e); }); };
            $("rurs").onclick = function(){ $("rumsg").textContent = "Проверяю…"; api("/bases/ru-rescan", {body: {}}).then(function(r){ $("rumsg").textContent = "Добавлено в «Россия»: " + r.added + " (всего адресов в базах: " + r.total + ")"; }).catch(function(e){ $("rumsg").textContent = ""; alertErr(e); }); };
            $("bgo").onclick = function(){
                var f = $("bf").files[0], go = function(text){
                    if(!text.trim()) return alert("Выберите файл или вставьте список");
                    $("bgo").disabled = true; $("bmsg").textContent = "Загружаю…";
                    api("/bases/import", {body: {text: text, base: $("bs").value}}).then(function(r){ $("bmsg").textContent = "Готово: новых " + r.added + ", обновлено " + r.updated + " (строк разобрано: " + r.rows + ")"; setTimeout(bases, 1500); })
                        .catch(function(e){ $("bmsg").textContent = ""; $("bgo").disabled = false; alertErr(e); });
                };
                if(f) readText(f).then(go); else go($("bt").value);
            };
            $("cgo").onclick = function(){ api("/bases/clear", {body: {confirm: $("cc").value.trim().toLowerCase()}}).then(bases).catch(alertErr); };
        }).catch(alertErr);
    }

    /* ---------- серверы ---------- */
    function letter(){
        Promise.all([api("/letters"), api("/inbox")]).then(function(rr){
            var d = rr[0], ib = rr[1], kn = {reply: "", auto: " · автоответ", bounce: " · не доставлено"};
            view.innerHTML = '<div class="panel"><h3>Входящие' + (ib.unread ? ' <span style="background:#c0392b;color:#fff;border-radius:999px;padding:1px 9px;font-size:13px">' + ib.unread + " нов.</span>" : "") + "</h3>" +
                '<p class="mut" style="margin-top:0">Письма, которые пришли на ' + esc(ib.box || "почту сайта") + (ib.state ? " · проверено " + dt(ib.state.at) + (ib.state.error ? ' · <span style="color:#c0392b">ошибка: ' + esc(ib.state.error) + "</span>" : "") : " · проверка идёт каждые несколько минут") + ' <button class="btn sm line" id="ibr" style="margin-left:8px">Проверить сейчас</button></p>' +
                (ib.inbox.length ? ib.inbox.map(function(m){
                    var fresh = !Number(m.seen) && m.kind === "reply", who = (m.from_name ? m.from_name + " " : "") + "<" + m.from_email + ">", snip = String(m.text || "").replace(/\s+/g, " ").slice(0, 90);
                    return '<details class="ml"' + (fresh ? ' data-new="' + esc(m.id) + '"' : "") + ' style="border-top:1px solid #e3ebee"><summary style="cursor:pointer;list-style:none;padding:10px 0;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap">' +
                        '<span style="min-width:150px;max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;' + (fresh ? "font-weight:bold" : "") + '">' + (fresh ? "🆕 " : "") + esc(m.from_name || m.from_email) + "</span>" +
                        '<span style="flex:1;min-width:160px;' + (fresh ? "font-weight:bold" : "") + '">' + esc(m.subject || "(без темы)") + ' <span class="mut" style="font-weight:normal">— ' + esc(snip) + "</span></span>" +
                        '<span class="mut" style="white-space:nowrap">' + dt(m.at) + (kn[m.kind] || "") + "</span></summary>" +
                        '<div style="padding:4px 0 14px"><div class="mut" style="margin-bottom:6px">' + esc(who) + '</div><div style="white-space:pre-wrap;font-size:14px;background:#f6f9fa;border-radius:10px;padding:12px 14px">' + esc(String(m.text || "").slice(0, 4000)) + "</div>" +
                        '<div class="acts">' + (m.kind === "bounce" ? "" : '<button class="btn sm gold" data-re="' + esc(m.id) + '">Ответить</button> ') + '<button class="btn sm line" data-close="1">Закрыть</button> <button class="btn sm line" style="color:#c0392b;border-color:#e3b4ae" data-del="' + esc(m.id) + '">Удалить</button></div></div></details>'; }).join("") : '<p class="mut">Пока писем нет</p>') + "</div>" +
                '<div class="panel" id="wr"><h3>Написать письмо</h3><p class="mut" style="margin-top:0">Любое письмо — тема и текст ваши, можно приложить файл. Уйдёт в фирменном оформлении Vreise.ru' + (d.from ? " от " + esc(d.from) : "") + '. Ответы придут на эту почту.</p>' +
                '<input class="in" id="lto" type="email" placeholder="Кому (e-mail)" style="margin-bottom:8px"><input class="in" id="lsu" placeholder="Тема" style="margin-bottom:8px"><textarea class="in" id="ltx" placeholder="Текст письма" style="min-height:180px"></textarea>' +
                '<input type="file" id="lfl" class="in" style="margin-top:8px"><p class="mut" style="margin:4px 0 0">Вложение — до 8 МБ.</p><div class="acts"><button class="btn gold" id="lgo">Отправить письмо</button> <span class="mut" id="lmg"></span></div></div>' +
                '<div class="panel"><h3>Отправленные письма</h3>' + (d.letters.length ? '<table class="t"><thead><tr><th>Когда</th><th>Кому</th><th>Тема</th><th>Файл</th><th></th></tr></thead><tbody>' + d.letters.map(function(l){
                    return "<tr><td>" + dt(l.at) + "</td><td>" + esc(l.to_email) + "</td><td>" + esc(l.subject) + "</td><td>" + esc(l.file_name || "") + "</td><td>" + (l.ok ? "✅" : '<span style="color:#c0392b" title="' + esc(l.error || "") + '">❌ не ушло</span>') + "</td></tr>"; }).join("") + "</tbody></table>" : '<p class="mut">Пока ничего не отправляли</p>') + "</div>";
            var $ = function(i){ return document.getElementById(i); };
            [].forEach.call(document.querySelectorAll("[data-close]"), function(b){ b.onclick = function(){ var d = b.closest("details"); d.open = false; d.scrollIntoView({block: "nearest"}); }; });
            [].forEach.call(document.querySelectorAll("[data-del]"), function(b){ b.onclick = function(){
                if(!confirm("Удалить письмо из CRM? На самой почте info@ оно останется.")) return;
                api("/inbox/delete", {body: {id: b.getAttribute("data-del")}}).then(letter).catch(alertErr); }; });
            [].forEach.call(document.querySelectorAll("details.ml > summary"), function(sm){ sm.style.outline = "none"; });
            [].forEach.call(document.querySelectorAll("details.ml[data-new]"), function(d){ d.addEventListener("toggle", function(){
                if(!d.open || !d.getAttribute("data-new")) return; var id = d.getAttribute("data-new"); d.removeAttribute("data-new");
                var s1 = d.querySelector("summary"); s1.innerHTML = s1.innerHTML.replace(/🆕 /, "").replace(/font-weight:\s*bold/g, ""); [].forEach.call(s1.querySelectorAll("span"), function(x){ x.style.fontWeight = "normal"; });
                api("/inbox/read", {body: {id: id}}).catch(function(){}); }); });
            $("ibr").onclick = function(){ $("ibr").disabled = true; $("ibr").textContent = "Проверяю…"; api("/inbox/refresh", {body: {}}).then(letter).catch(function(e){ alertErr(e); letter(); }); };
            [].forEach.call(document.querySelectorAll("[data-re]"), function(b){ b.onclick = function(){
                var m = ib.inbox.filter(function(x){ return x.id === b.getAttribute("data-re"); })[0]; if(!m) return;
                $("lto").value = m.from_email; $("lsu").value = /^re:/i.test(m.subject || "") ? m.subject : "Re: " + (m.subject || "");
                $("ltx").value = "\n\n— — —\n" + String(m.text || "").split("\n").map(function(l){ return "> " + l; }).join("\n").slice(0, 1500);
                $("wr").scrollIntoView({behavior: "smooth"}); $("ltx").focus(); $("ltx").setSelectionRange(0, 0); }; });
            $("lgo").onclick = function(){
                if(!$("lto").value.trim() || !$("lsu").value.trim() || !$("ltx").value.trim()) return alert("Заполните: кому, тему и текст письма");
                if(!confirm("Отправить письмо на " + $("lto").value.trim() + "?")) return;
                var f = $("lfl").files[0]; $("lgo").disabled = true; $("lmg").textContent = "Отправляю…";
                (f ? readFile(f) : Promise.resolve(null)).then(function(fl){ return api("/letter", {body: {to: $("lto").value, subject: $("lsu").value, text: $("ltx").value, file: fl}}); })
                    .then(function(){ alert("Письмо отправлено"); letter(); }).catch(function(e){ $("lgo").disabled = false; $("lmg").textContent = ""; alertErr(e); });
            };
        }).catch(alertErr);
    }
    function servers(){
        api("/servers").then(function(d){
            var yes = function(b){ return b ? "✅" : "⚠️ не задано"; };
            view.innerHTML = '<div class="panel"><h3>Серверы рассылки (Hestia)</h3>' + (d.servers.length ? '<table class="t"><thead><tr><th>Домен</th><th>SMTP</th><th>Ящиков</th><th></th></tr></thead><tbody>' + d.servers.map(function(s){ return "<tr><td>" + esc(s.domain) + "</td><td>" + esc(s.host) + ":" + s.port + "</td><td>" + s.boxes + "</td><td>" + (s.skipped ? "не используется" : "в работе") + "</td></tr>"; }).join("") + "</tbody></table>" : '<div class="err">Серверы не подключены: добавьте HESTIA_1_URL / KEY / USER / DOMAIN в Railway.</div>') +
                '<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><input class="in" id="tt" placeholder="Ваш e-mail для теста" style="max-width:280px"><button class="btn gold sm" id="tgo">Тест всех серверов рассылки</button><button class="btn sm line" style="color:var(--deep);border-color:#9fb6bb" id="tsys">Тест системной почты</button></div><p id="tmsg" class="mut" style="margin-top:10px"></p></div>' +
                '<div class="panel"><h3>Настройки</h3><div class="kv"><b>Системная почта</b><span>' + yes(d.system) + " (SYS_SMTP_*)</span><b>Почта владельца</b><span>" + yes(d.owner) + " (OWNER_EMAIL)</span><b>Карта для оплаты</b><span>" + yes(d.pay) + " (PAY_CARD)</span><b>Телефон</b><span>" + yes(d.phone) + " (CONTACT_PHONE)</span><b>Пауза между письмами</b><span>" + d.gap + " с (SEND_GAP_SEC)</span></div></div>";
            var TPL = [["confirm", "Подтверждение e-mail (рассылка)"], ["confirm_cv", "Подтверждение e-mail (резюме)"], ["paid", "Оплата получена (рассылка)"], ["paid_cv", "Оплата получена (резюме)"], 
                ["coverDraft", "Персональное письмо готово — подтвердите"], ["expired", "Заказ отменён: не оплачен 12 часов"], ["reviewAsk", "Просьба об отзыве (через 3 дня после заказа)"], ["promo", "Промокод −10% (через 3 дня после рассылки)"], ["started", "Рассылка началась"], ["finished", "Рассылка завершена"], ["newReplies", "Пришёл ответ компании"], ["reply", "Ответ менеджера"], ["cvReady_cv", "Резюме готово"], ["owner_order", "Вам: новый заказ (полное уведомление)"],
                ["claimed", "Платёж на проверке («Я оплатил(а)», до 19:00 / после 19:00)"], ["postponed", "Рассылка перенесена (до старта)"], ["postponed_run", "Рассылка перенесена (уже шла)"], ["free", "Свободное письмо менеджера"],
                ["owner_claimed", "Вам: клиент сообщил об оплате (с банком)"], ["company_letter", "Письмо рассылки — как увидит компания (с вложением, нужен № заказа с резюме)"]];
            view.insertAdjacentHTML("beforeend", '<div class="panel"><h3>Тест писем клиенту</h3><p class="mut" style="margin-top:0">Отправит выбранное письмо на ваш адрес — так, как его получает клиент. Номер заказа не обязателен: без него берутся примерные данные.</p>' +
                '<div style="display:flex;gap:8px;flex-wrap:wrap"><select class="in" id="mtpl" style="max-width:340px">' + TPL.map(function(t){ return '<option value="' + t[0] + '">' + esc(t[1]) + "</option>"; }).join("") + '</select><input class="in" id="mto" type="email" placeholder="Куда отправить" style="max-width:260px"><input class="in" id="mnum" placeholder="№ заказа (по желанию)" style="max-width:190px"><button class="btn gold sm" id="mgo">Отправить тест</button><button class="btn sm line" style="color:var(--deep);border-color:#9fb6bb" id="mall">📨 Отправить ВСЕ письма</button></div><p id="mmsg" class="mut" style="margin-top:10px"></p></div>');
            try { var sv = localStorage.getItem("vr_mto"); if(sv) document.getElementById("mto").value = sv; } catch(x){}
            document.getElementById("mall").onclick = function(){
                var to = document.getElementById("mto").value, num = document.getElementById("mnum").value, m = document.getElementById("mmsg"), i = 0, bad = [], names = TPL.filter(function(t){ return t[0] !== "company_letter" || num; });
                if(!to){ m.textContent = "❌ Укажите e-mail, куда отправить"; return; }
                try { localStorage.setItem("vr_mto", to); } catch(x){}
                if(!confirm("Отправить на " + to + " все " + names.length + " писем по очереди? Придёт много писем.")) return;
                (function next(){
                    if(i >= names.length){ m.textContent = (bad.length ? "⚠️ Не ушло: " + bad.join(", ") + ". " : "✅ ") + "Отправлено писем: " + (names.length - bad.length) + " из " + names.length + " — проверьте почту"; return; }
                    var t = names[i++]; m.textContent = "Отправляю " + i + " из " + names.length + ": " + t[1] + "…";
                    api("/mail-test", {body: {tpl: t[0], to: to, num: num}}).catch(function(){ bad.push(t[1]); }).then(function(){ setTimeout(next, 1200); });
                })();
            };
            document.getElementById("mgo").onclick = function(){ var m = document.getElementById("mmsg"); m.textContent = "Отправляю…";
                api("/mail-test", {body: {tpl: document.getElementById("mtpl").value, to: document.getElementById("mto").value, num: document.getElementById("mnum").value}}).then(function(r){ try { localStorage.setItem("vr_mto", document.getElementById("mto").value); } catch(x){} m.textContent = "✅ Отправлено" + (r.demo ? " (на примерных данных)" : "") + " — проверьте почту"; }).catch(function(e){ m.textContent = "❌ " + e.message; }); };
            var $ = function(i){ return document.getElementById(i); }, run = function(path, label){
                $("tmsg").textContent = "Отправляю…";
                api(path, {body: {to: $("tt").value}}).then(function(r){ $("tmsg").textContent = "✅ " + label + (r.domain ? " (" + r.domain + ")" : "") + " — проверьте почту"; }).catch(function(e){ $("tmsg").textContent = (/^✅|^❌/.test(e.message) ? "" : "❌ ") + e.message; });
            };
            $("tgo").onclick = function(){ run("/servers/test", "Тест пройден, писем придёт по одному с каждого сервера"); };
            $("tsys").onclick = function(){ run("/servers/test-system", "Системное письмо отправлено"); };
        }).catch(alertErr);
    }


    /* ---------- чаты с моряками ---------- */
    var chatSid = "", chatView = "chats", cQ = "";
    function csvCell(v){ v = String(v == null ? "" : v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    function contactsTab(){
        api("/chats/contacts").then(function(d){
            var all = d.contacts, qq = cQ.toLowerCase(), rows = all.filter(function(c){ return !qq || (c.email + " " + (c.name || "")).toLowerCase().indexOf(qq) >= 0; });
            view.innerHTML = chatSwitch() + '<div class="panel"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px"><input class="in" id="cq" placeholder="Поиск по имени или e-mail" value="' + esc(cQ) + '" style="max-width:320px"><span class="mut">Всего: ' + all.length + (qq ? " · найдено " + rows.length : "") + '</span><button class="btn gold sm" id="ccsv" type="button">⬇ Excel (CSV)</button></div>' +
                (rows.length ? '<div style="overflow:auto"><table class="t"><thead><tr><th>Имя</th><th>E-mail</th><th>Первое обращение</th><th>Последнее</th><th>Чатов</th><th>Сообщ.</th><th></th></tr></thead><tbody>' + rows.map(function(c, i){ return '<tr><td><b>' + esc(c.name || "—") + '</b></td><td>' + esc(c.email) + '</td><td>' + dt(c.first_at) + '</td><td>' + dt(c.last_at) + '</td><td>' + c.chats + '</td><td>' + c.msgs + '</td><td style="white-space:nowrap"><button class="btn sm" data-o="' + i + '" type="button">Открыть чат</button> <button class="btn sm" data-d="' + i + '" type="button" title="Удалить из списка">🗑</button></td></tr>'; }).join("") + '</tbody></table></div>' : '<p class="mut">Контактов пока нет: имя и e-mail попадают сюда, когда моряк пишет в чат.</p>') + '</div>';
            bindSwitch();
            var qi = document.getElementById("cq"); qi.oninput = function(){ cQ = qi.value; clearTimeout(contactsTab.t); contactsTab.t = setTimeout(function(){ contactsTab(); var n = document.getElementById("cq"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
            [].forEach.call(view.querySelectorAll("[data-o]"), function(b){ b.onclick = function(){ chatSid = rows[+b.getAttribute("data-o")].last_sid || ""; chatView = "chats"; chatsTab(); }; });
            [].forEach.call(view.querySelectorAll("[data-d]"), function(b){ b.onclick = function(){ var c = rows[+b.getAttribute("data-d")]; if(confirm("Удалить контакт " + c.email + " из списка? Сами чаты останутся.")) api("/chats/contacts/delete", {body: {email: c.email}}).then(contactsTab).catch(alertErr); }; });
            document.getElementById("ccsv").onclick = function(){
                var csv = ["Имя;E-mail;Первое обращение;Последнее обращение;Чатов;Сообщений"].concat(all.map(function(c){ return [c.name, c.email, c.first_at, c.last_at, c.chats, c.msgs].map(csvCell).join(";"); })).join("\r\n");
                var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], {type: "text/csv;charset=utf-8"})); a.download = "kontakty-chat-vreise-" + new Date().toISOString().slice(0, 10) + ".csv"; a.click();
            };
        }).catch(alertErr);
    }
    function chatSwitch(){ return '<div style="display:flex;gap:8px;margin-bottom:12px"><button class="btn sm' + (chatView === "chats" ? " gold" : "") + '" data-cv="chats" type="button">💬 Чаты</button><button class="btn sm' + (chatView === "contacts" ? " gold" : "") + '" data-cv="contacts" type="button">👥 Контакты (имя и e-mail)</button></div>'; }
    function bindSwitch(){ [].forEach.call(view.querySelectorAll("[data-cv]"), function(b){ b.onclick = function(){ chatView = b.getAttribute("data-cv"); chatView === "contacts" ? contactsTab() : chatsTab(); }; }); }
    function chatsTab(){
        if(chatView === "contacts") return contactsTab();
        api("/chats").then(function(d){
            view.innerHTML = chatSwitch() + '<div class="chs"><div class="chl">' + (d.chats.length ? d.chats.map(function(c){ return '<div class="chi' + (c.sid === chatSid ? " on" : "") + (c.last_who === "user" ? " w" : "") + '" data-s="' + c.sid + '"><b>' + esc(c.name || "#" + c.sid.slice(0, 8)) + " · " + dt(c.last_at) + (c.status === "closed" ? " · ✅ закрыт" : c.last_who === "user" ? " · ждёт ответа" : "") + "</b><span>" + esc((c.last_who === "user" ? "" : c.last_who === "admin" ? "Вы: " : "") + c.last_text) + "</span></div>"; }).join("") : '<div class="mut" style="padding:14px">Чатов пока нет</div>') + '</div><div class="panel" id="chv"><p class="mut">Выберите чат слева</p></div></div>';
            bindSwitch();
            [].forEach.call(view.querySelectorAll(".chi"), function(r){ r.onclick = function(){ chatSid = r.getAttribute("data-s"); chatsTab(); }; });
            if(!chatSid) return;
            api("/chats/" + chatSid).then(function(m){
                var v = document.getElementById("chv"); if(!v) return;
                var inf = m.info || {};
                v.innerHTML = '<h3>' + esc(inf.name || "Чат #" + chatSid.slice(0, 8)) + (inf.email ? ' · <a href="mailto:' + esc(inf.email) + '">' + esc(inf.email) + "</a>" : "") + (inf.status === "closed" ? ' <span class="mut">· чат закрыт</span>' : "") + '</h3>' + (inf.status === "closed" ? "" : '<p><button class="btn sm" id="chx" type="button">✅ Спасибо за обращение — закрыть чат</button></p>') + '<div class="cht" id="cht">' + m.msgs.map(function(x){ return x.who === "system" ? '<div class="cms">' + esc(x.text) + "</div>" : '<div class="' + (x.who === "user" ? "cmu" : "cma") + '">' + esc(x.text) + '<span class="cmt">' + (x.who === "user" ? "Моряк" : "Вы") + " · " + dt(x.at) + "</span></div>"; }).join("") + '</div><form id="chf" style="display:flex;gap:8px;margin-top:10px"><textarea class="in" id="cht2" rows="2" maxlength="1500" placeholder="Ответ моряку — он увидит его в чате на сайте" style="flex:1"></textarea><button class="btn gold" type="submit">Ответить</button></form>';
                var t = document.getElementById("cht"); t.scrollTop = t.scrollHeight;
                var cx = document.getElementById("chx"); if(cx) cx.onclick = function(){ if(confirm("Отправить моряку «Спасибо за ваше обращение! Данный чат закрыт.» и закрыть чат? Если он напишет снова, чат откроется.")) api("/chats/" + chatSid + "/close", {body: {}}).then(chatsTab).catch(alertErr); };
                document.getElementById("chf").onsubmit = function(e){ e.preventDefault(); var x = document.getElementById("cht2").value.trim(); if(!x) return; api("/chats/" + chatSid + "/reply", {body: {text: x}}).then(chatsTab).catch(alertErr); };
            }).catch(alertErr);
        }).catch(alertErr);
    }

    /* ---------- ящики рассылки ---------- */
    function boxesTab(){
        api("/boxes").then(function(d){
            var ST = {working: ["🟢 работает", "ok"], paused: ["⏸ рассылка на паузе", "warn"], ending: ["🕓 доживает срок", "warn"], deleted: ["удалён", ""]};
            view.innerHTML = '<div class="panel"><h3>Ящики рассылки · сейчас живых: ' + d.live + "</h3>" +
                '<p class="mut" style="margin-top:0">Ящик создаётся при старте каждой рассылки (на каждом сервере по одному) и удаляется через ' + d.hours + " ч после её окончания или отмены. Пока рассылка на паузе, ящики остаются — она считается незавершённой.</p>" +
                (d.boxes.length ? '<div style="overflow:auto"><table class="t"><thead><tr><th>Ящик</th><th>Сервер</th><th>Заказ</th><th>Создан</th><th>Отправлено</th><th>Статус</th><th>Удалится</th><th></th></tr></thead><tbody>' +
                d.boxes.map(function(b){ var st = ST[b.state] || ["", ""];
                    return "<tr><td>" + esc(b.email) + (b.last_error ? '<br><span class="mut" style="color:#c0392b">' + esc(b.last_error) + "</span>" : "") + "</td><td>" + esc(b.domain) + "</td><td>" + (b.num ? "№" + b.num + " · " + esc((b.first_name || "") + " " + (b.last_name || "")) + (b.m ? " · рассылка " + b.m : "") : "—") + "</td><td>" + dt(b.created_at) + "</td><td>" + b.sent + "</td><td>" + st[0] + (Number(b.active) ? "" : " · выкл") + "</td><td>" +
                    (b.deleted_at ? "удалён " + dt(b.deleted_at) : b.delete_at ? dt(b.delete_at) : "через " + d.hours + " ч после окончания") + "</td><td>" + (b.deleted_at ? "" : '<button class="btn sm red" data-bd="' + b.id + '" data-be="' + esc(b.email) + '">🗑 Удалить</button>') + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="mut">Ящиков пока нет — они появятся при старте первой рассылки.</p>') + "</div>";
            [].forEach.call(view.querySelectorAll("[data-bd]"), function(b){ b.onclick = function(){
                if(!confirm("Удалить ящик " + b.getAttribute("data-be") + "? Он будет удалён и на почтовом сервере. Если это последний ящик идущей рассылки, она встанет на паузу.")) return;
                api("/boxes/" + b.getAttribute("data-bd") + "/delete", {body: {}}).then(boxesTab).catch(alertErr); }; });
        }).catch(alertErr);
    }

    /* ---------- кто сейчас на сайте ---------- */
    function dur(ms){ var s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? s + " с" : s < 3600 ? Math.floor(s / 60) + " мин " + (s % 60) + " с" : Math.floor(s / 3600) + " ч " + Math.floor(s % 3600 / 60) + " мин"; }
    function onlineBadge(d){ var rb = document.getElementById("tabReviews"); if(rb) rb.textContent = "Отзывы" + (d.newReviews ? " · " + d.newReviews : ""); var b = document.getElementById("tabOnline"); if(b) b.textContent = "🟢 Онлайн" + (d.online ? " · " + d.online : ""); }
    function onlineTab(){
        api("/online").then(function(d){
            onlineBadge(d);
            var ST = {on: ["🟢", "на странице"], idle: ["🟡", "вкладка неактивна"], left: ["⚪", "ушёл"]};
            view.innerHTML = '<div class="panel"><h3>Сейчас на сайте: ' + d.online + (d.active !== d.online ? ' <span class="mut" style="font-weight:400">(активны: ' + d.active + ")</span>" : "") + ' · сегодня уникальных: ' + d.today + "</h3>" +
                '<p class="mut" style="margin-top:0">Список обновляется сам каждые 8 секунд. Показываются те, кто был на сайте за последние 15 минут. Данные хранятся только в памяти сервера (после перезапуска список пустой), без IP-адресов. Имя и e-mail видны, если человек писал в чат; номер заказа — если он в личном кабинете или на странице оплаты. Ваши заходы на сайт, пока вы вошли в CRM, сюда не попадают.</p>' +
                (d.rows.length ? '<div style="overflow:auto"><table class="t"><thead><tr><th></th><th>Страница</th><th>Кто</th><th>Устройство</th><th>Откуда</th><th>На сайте</th><th>Страниц</th><th>Активность</th></tr></thead><tbody>' +
                d.rows.map(function(r){ var st = ST[r.state] || ST.left, who = r.who || {};
                    var wh = (who.order ? "<b>Заказ №" + who.order + "</b> · " + esc(who.name || "") : "") + (who.chatName || who.email ? (who.order ? "<br>" : "") + "💬 " + esc(who.chatName || "") + (who.email ? " &lt;" + esc(who.email) + "&gt;" : "") : "");
                    return '<tr' + (r.state === "left" ? ' style="opacity:.55"' : "") + '><td title="' + st[1] + '">' + st[0] + "</td><td title=\"" + esc((r.trail || []).join(" → ")) + "\">" + esc(r.label) + '</td><td>' + (wh || '<span class="mut">аноним · ' + esc(r.id) + "</span>") + "</td><td>" + esc(r.dev || "") + "</td><td>" + (r.ref ? esc(r.ref) : '<span class="mut">прямой заход</span>') + "</td><td>" + dur(d.now - r.since) + "</td><td>" + r.pages + "</td><td>" + (r.state === "left" ? "ушёл " + dur(d.now - r.last) + " назад" : dur(d.now - r.last) + " назад") + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="mut">Сейчас на сайте никого нет.</p>') + "</div>";
        }).catch(alertErr);
    }

    /* ---------- отзывы ---------- */
    function reviewsTab(){
        api("/reviews").then(function(d){
            var ST = {new: "🆕 на проверке", ok: "✅ на сайте", hidden: "⛔ скрыт"};
            view.innerHTML = '<div class="panel"><h3>Отзывы клиентов</h3><p class="mut" style="margin-top:0">Клиент оставляет отзыв в личном кабинете, когда заказ выполнен. На сайте (главная, «Все отзывы», карусель) видны только одобренные. Пока нет ни одного одобренного — блок на сайте не показывается. Текст можно только показать или скрыть, править нельзя.</p>' +
                (d.reviews.length ? d.reviews.map(function(r){
                    return '<div style="border:1px solid #d9e4e7;border-radius:12px;padding:12px 16px;margin-top:10px;background:' + (r.status === "new" ? "#fffbe8" : "#fff") + '"><div><b>' + esc(r.name) + '</b>' + (r.position ? ' · ' + esc(r.position) : '') + ' · <span style="color:#d49e00">' + "★".repeat(r.stars) + "☆".repeat(5 - r.stars) + '</span> · заказ №' + (r.num || "—") + ' · ' + (ST[r.status] || r.status) + ' <span class="mut">' + esc(new Date(r.created_at).toLocaleDateString("ru-RU")) + '</span></div>' +
                        '<div style="margin:8px 0;white-space:pre-wrap">' + esc(r.text) + '</div><div style="display:flex;gap:8px;flex-wrap:wrap">' +
                        (r.status !== "ok" ? '<button class="btn gold sm" data-a="ok" data-id="' + r.id + '">Опубликовать</button>' : "") +
                        (r.status !== "hidden" ? '<button class="btn sm line" style="color:var(--deep);border-color:#9fb6bb" data-a="hide" data-id="' + r.id + '">Скрыть</button>' : "") +
                        '<button class="btn sm red" data-a="delete" data-id="' + r.id + '">Удалить</button></div></div>';
                }).join("") : '<p class="mut">Пока отзывов нет.</p>') + "</div>";
            [].forEach.call(view.querySelectorAll("[data-a]"), function(b){ b.onclick = function(){
                var a = b.getAttribute("data-a"); if(a === "delete" && !confirm("Удалить отзыв насовсем?")) return;
                api("/reviews/" + b.getAttribute("data-id") + "/" + a, {body: {}}).then(reviewsTab).then(badge).catch(alertErr); }; });
        }).catch(alertErr);
    }


    /* ---------- письма клиентам: что, кому, когда, открыл / нажал кнопку (основа для будущих автоцепочек) ---------- */
    function mailsTab(){
        var q = (window.__mq || ""), f = (window.__mf || "");
        api("/mails?q=" + encodeURIComponent(q) + "&f=" + encodeURIComponent(f)).then(function(d){
            var s = d.stats, pc = function(n){ return s.total ? Math.round(n * 100 / s.total) + "%" : "—"; };
            view.innerHTML = '<div class="panel"><h3>✉️ Письма клиентам</h3><p class="mut" style="margin-top:0">Все письма, которые сайт отправил клиентам (подтверждение почты, оплата, письма о рассылке и резюме…): куда, когда, открыл ли письмо и нажал ли кнопку. «Открыл» определяется по картинке в письме (почтовые программы иногда скрывают её — реальных открытий больше), «нажал» — по переходу с кнопки. Здесь же появятся автоматические цепочки и рекламные письма.</p>' +
                '<div class="kv"><b>Отправлено</b><span>' + s.total + '</span><b>Открыли</b><span>' + s.opened + ' (' + pc(s.opened) + ')</span><b>Нажали кнопку</b><span>' + s.clicked + ' (' + pc(s.clicked) + ')</span><b>Не ушло</b><span>' + s.failed + '</span></div>' +
                '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0"><input class="in" id="mq" placeholder="Поиск: e-mail, тема, номер заказа" value="' + esc(q) + '" style="max-width:300px"><select class="in" id="mf" style="width:auto"><option value="">Все</option><option value="opened">Открыли</option><option value="clicked">Нажали кнопку</option><option value="unopened">Не открыли</option><option value="fail">Не ушло</option></select><button class="btn sm line" id="mgo" style="color:var(--deep);border-color:#9fb6bb">Найти</button></div>' +
                (d.rows.length ? '<div style="overflow-x:auto"><table class="t"><tr><th>Когда</th><th>Кому</th><th>Заказ</th><th>Письмо</th><th>Открыл</th><th>Нажал кнопку</th></tr>' + d.rows.map(function(m){
                    return '<tr><td>' + dt(m.sent_at) + '</td><td>' + esc(m.email) + '</td><td>' + (m.num ? '№' + m.num : '—') + '</td><td>' + esc(m.subject) + (m.btn ? '<br><span class="mut">кнопка «' + esc(m.btn) + '»</span>' : '') + (m.status === "fail" ? ' <b style="color:#b42318">не ушло</b>' : '') + '</td><td>' + (m.opened_at || m.clicked_at ? '✅ ' + dt(m.opened_at || m.clicked_at) : '—') + '</td><td>' + (m.clicked_at ? '✅ ' + dt(m.clicked_at) + (m.clicks > 1 ? ' · ' + m.clicks + ' раз' : '') : (m.btn ? '—' : '')) + '</td></tr>'; }).join("") + '</table></div>' : '<p class="mut">Писем пока нет.</p>') + '</div>';
            view.querySelector("#mf").value = f;
            var go = function(){ window.__mq = view.querySelector("#mq").value; window.__mf = view.querySelector("#mf").value; mailsTab(); };
            view.querySelector("#mgo").onclick = go; view.querySelector("#mf").onchange = go; view.querySelector("#mq").onkeydown = function(e){ if(e.key === "Enter") go(); };
        }).catch(alertErr);
    }

    function show(){ ({orders: orders, mails: mailsTab, online: onlineTab, reviews: reviewsTab, chats: chatsTab, boxes: boxesTab, bases: bases, letter: letter, servers: servers})[tab](); }
    [].forEach.call(document.querySelectorAll("#tabs button"), function(b){ b.onclick = function(){
        tab = b.getAttribute("data-t"); [].forEach.call(document.querySelectorAll("#tabs button"), function(x){ x.classList.toggle("on", x === b); }); show(); }; });
    show();
    setInterval(function(){ if(tab === "chats" && chatView === "chats" && document.activeElement && document.activeElement.tagName !== "TEXTAREA") chatsTab(); }, 20000);
    setInterval(function(){ if(tab === "online") onlineTab(); }, 8000);
    function badge(){ api("/online").then(onlineBadge).catch(function(){}); } badge(); setInterval(badge, 20000);
    setInterval(function(){ if(tab === "orders" && document.activeElement && document.activeElement.id !== "q" && view.querySelector(".flt")) orders(); }, 60000);
})();
