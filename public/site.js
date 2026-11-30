/* Главная: у каждой карточки свой переключатель 1 / 2 / 3 рассылки — меняет цену и ссылку «Заказать» только в этой карточке */
(function(){
    var slugs = {1: "rassylka-1-", 2: "rassylka-2-", 3: "rassylka-3-"}, words = {1: "за 1 рассылку", 2: "за 2 рассылки", 3: "за 3 рассылки"};
    function fmt(n){ return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " ₽"; }
    [].forEach.call(document.querySelectorAll("#board .pc:not(.cvc)"), function(card){
        var btns = [].slice.call(card.querySelectorAll(".pc-seg button")), p = (card.getAttribute("data-p") || "").split(",");
        function setN(n){
            btns.forEach(function(b){ b.classList.toggle("on", Number(b.getAttribute("data-n")) === n); });
            card.querySelector("[data-price]").textContent = fmt(Number(p[n - 1]));
            card.querySelector("[data-note]").textContent = words[n];
            var full = Number(p[0]) * n, now = Number(p[n - 1]), old = card.querySelector("[data-old]"), save = card.querySelector("[data-save]");   // «было» — столько стоили бы n отдельных рассылок
            if(n > 1 && full > now){ old.hidden = false; old.textContent = fmt(full); save.hidden = false; save.textContent = "Выгоднее на " + fmt(full - now) + " (−" + Math.round((full - now) / full * 100) + "%)"; }
            else { old.hidden = true; save.hidden = true; }
            card.querySelector("[data-order]").setAttribute("href", "/order?s=" + slugs[n] + card.getAttribute("data-b"));
        }
        btns.forEach(function(b){ b.addEventListener("click", function(){ setN(Number(b.getAttribute("data-n"))); }); });
    });
})();

/* карусель отзывов */
(function(){
    var car = document.querySelector("[data-rv]"); if(!car) return;
    var tr = car.querySelector(".rv-track"), cards = tr.children;
    function step(){ var c = cards[0]; return c ? c.getBoundingClientRect().width + 16 : 300; }
    function go(d){
        var max = tr.scrollWidth - tr.clientWidth;
        if(d > 0 && tr.scrollLeft >= max - 4) tr.scrollTo({left: 0, behavior: "smooth"});
        else if(d < 0 && tr.scrollLeft <= 4) tr.scrollTo({left: max, behavior: "smooth"});
        else tr.scrollBy({left: d * step(), behavior: "smooth"});
    }
    var pr = car.querySelector(".rv-prev"), nx = car.querySelector(".rv-next");
    if(pr) pr.addEventListener("click", function(){ go(-1); });
    if(nx) nx.addEventListener("click", function(){ go(1); });
    var hold = false;
    ["mouseenter", "touchstart", "focusin"].forEach(function(e){ car.addEventListener(e, function(){ hold = true; }, {passive: true}); });
    ["mouseleave", "touchend", "focusout"].forEach(function(e){ car.addEventListener(e, function(){ hold = false; }, {passive: true}); });
    if(cards.length > 1 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) setInterval(function(){ if(!hold && !document.hidden) go(1); }, 5000);
})();

/* пример резюме с водяным знаком: открывается по кнопке, копировать и сохранять картинку не даём (знак вшит в сами файлы) */
(function(){
    var lb = document.getElementById("rexlb"); if(!lb) return;
    function open(){ [].forEach.call(lb.querySelectorAll("img[data-src]"), function(i){ i.src = i.getAttribute("data-src"); i.removeAttribute("data-src"); }); lb.hidden = false; document.body.classList.add("lb-open"); lb.scrollTop = 0; }
    function close(){ lb.hidden = true; document.body.classList.remove("lb-open"); }
    [].forEach.call(document.querySelectorAll("[data-rex]"), function(b){ b.addEventListener("click", open); });
    lb.addEventListener("click", function(e){ if(e.target === lb || (e.target.classList && e.target.classList.contains("lb-x"))) close(); });
    document.addEventListener("keydown", function(e){ if(e.key === "Escape" && !lb.hidden) close(); });
    ["contextmenu", "dragstart", "copy"].forEach(function(t){ lb.addEventListener(t, function(e){ e.preventDefault(); }); });
})();
