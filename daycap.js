/* Общий дневной лимит приёма рассылок: считаем и свои заказы, и заказы второго сервиса (по общему ключу, только числа по датам).
   День = день, на который выпадает отправка (дата старта; при старте с 08:00 — ещё и следующий рабочий день).
   Второй сервис недоступен — считаем только свои (приём не блокируем). Клиенту показывается только «на ДД.ММ нет свободных мест». */
module.exports = function makeDayCap({q, env}){
    const DEF = () => Number(env("DAY_LIMIT_ALL")) > 0 ? Number(env("DAY_LIMIT_ALL")) : 9;
    const nextWork = d => { let t = Date.parse(d + "T00:00:00Z"); do { t += 864e5; } while([0, 6].includes(new Date(t).getUTCDay())); return new Date(t).toISOString().slice(0, 10); };
    const ddmm = d => d.slice(8, 10) + "." + d.slice(5, 7);
    const daysOf = arr => { const s = new Set(); for(const x of arr){ const m = /^(\d{4}-\d{2}-\d{2})T(\d{2})/.exec(String(x)); if(!m) continue; s.add(m[1]); if(+m[2] >= 8) s.add(nextWork(m[1])); } return s; };

    async function own(exceptId){
        const load = {};
        for(const o of await q(`SELECT id, schedule FROM orders WHERE schedule IS NOT NULL AND status <> 'cancelled'`)){
            if(o.id === exceptId) continue;
            let a = []; try { a = JSON.parse(o.schedule || "[]"); } catch(e){}
            for(const d of daysOf(a)) load[d] = (load[d] || 0) + 1;
        }
        return load;
    }

    let R = {at: 0, d: null};
    async function remote(force){
        if(!force && Date.now() - R.at < 45e3) return R.d;
        const base = String(env("ADMIN_HOOK_URL") || "").replace(/\/+$/, ""), key = String(env("ADMIN_HOOK_KEY") || "");
        let d = null;
        if(base && key.length >= 16){
            try { const r = await fetch(base + "/day-load", {headers: {"x-hook-key": key}, signal: AbortSignal.timeout(4000)}); const j = await r.json(); if(j && j.load) d = j; } catch(e){}
        }
        R = {at: Date.now(), d}; return d;
    }

    // сводка: {full: [даты без мест], load: {дата: всего}, limit: {дата: лимит}}
    async function summary(exceptId){
        const [a, r] = await Promise.all([own(exceptId), remote()]), load = {}, lim = {};
        for(const d of Object.keys(a)) load[d] = a[d];
        if(r) for(const d of Object.keys(r.load || {})) load[d] = (load[d] || 0) + Number(r.load[d]);
        const full = [];
        for(const d of Object.keys(load)){ lim[d] = r && r.cap && d in r.cap ? Number(r.cap[d]) : r && r.limit ? Number(r.limit) : DEF(); if(load[d] >= lim[d]) full.push(d); }
        // дни, закрытые вручную в другом сервисе (лимит 0), даже без заказов
        if(r && r.cap) for(const d of Object.keys(r.cap)) if(Number(r.cap[d]) <= 0 && !full.includes(d)) full.push(d);
        return {full: full.sort(), load, limit: lim, def: r && r.limit ? Number(r.limit) : DEF()};
    }

    // даты старта (массив «YYYY-MM-DDTHH:MM») → текст ошибки или ""
    async function problem(starts, exceptId){
        const S = await summary(exceptId);
        for(const d of [...new Set(starts.map(x => String(x).slice(0, 10)))]){
            const need = daysOf(starts.filter(x => String(x).slice(0, 10) === d));
            for(const dd of need) if(S.full.includes(dd)) return `На ${ddmm(dd)} нет свободных мест — выберите другой день.`;
        }
        return "";
    }
    return {own, remote, summary, problem};
};
