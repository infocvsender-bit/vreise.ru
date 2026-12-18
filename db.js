"use strict";
/* База данных: Postgres на Railway (DATABASE_URL), локально — SQLite (node:sqlite). Запросы с $1, $2 … */
const path = require("path");

module.exports = async function openDb(){
    const url = String(process.env.DATABASE_URL || "").trim();
    let db;
    if(url){
        const {Pool} = require("pg");
        const ssl = /railway\.internal|localhost|127\.0\.0\.1/.test(url) ? false : {rejectUnauthorized: false};
        const pool = new Pool({connectionString: url, ssl, max: 8});
        db = {kind: "pg", query: async (s, p = []) => (await pool.query(s, p)).rows};
    } else {
        const {DatabaseSync} = require("node:sqlite");
        const d = new DatabaseSync(process.env.SQLITE_FILE || path.join(__dirname, "data.db"));
        d.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
        db = {kind: "sqlite", query: async (s, p = []) => {
            const q = s.replace(/\$(\d+)/g, "?$1"), st = d.prepare(q), a = p.map(x => x === undefined ? null : x);
            if(/^\s*(SELECT|WITH|PRAGMA)/i.test(q) || /RETURNING/i.test(q)) return st.all(...a);
            st.run(...a); return [];
        }};
    }
    db.one = async (s, p) => (await db.query(s, p))[0];
    for(const s of [
        `CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, num INTEGER NOT NULL, token TEXT NOT NULL, kind TEXT NOT NULL, slug TEXT NOT NULL, title TEXT NOT NULL,
            base TEXT, times INTEGER NOT NULL DEFAULT 1, price INTEGER NOT NULL, status TEXT NOT NULL, first_name TEXT, last_name TEXT, email TEXT NOT NULL, phone TEXT,
            position TEXT, vessel TEXT, letter TEXT, exclude TEXT, comment TEXT, cv_name TEXT, cv_b64 TEXT, res_name TEXT, res_b64 TEXT, ip TEXT,
            created_at TEXT NOT NULL, claimed_at TEXT, paid_at TEXT, done_at TEXT)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_num ON orders(num)`,
        `CREATE TABLE IF NOT EXISTS client_mails(id TEXT PRIMARY KEY, order_id TEXT, num INTEGER, email TEXT NOT NULL, subject TEXT NOT NULL, btn TEXT, url TEXT, sent_at TEXT NOT NULL, status TEXT NOT NULL, error TEXT, opened_at TEXT, opens INTEGER NOT NULL DEFAULT 0, clicked_at TEXT, clicks INTEGER NOT NULL DEFAULT 0)`,
        `CREATE INDEX IF NOT EXISTS idx_client_mails_at ON client_mails(sent_at)`,
        `CREATE INDEX IF NOT EXISTS idx_client_mails_order ON client_mails(order_id)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_token ON orders(token)`,
        `CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY, order_id TEXT NOT NULL, at TEXT NOT NULL, author TEXT, text TEXT NOT NULL)`,
        `CREATE INDEX IF NOT EXISTS idx_notes_order ON notes(order_id)`,
        `CREATE TABLE IF NOT EXISTS base_rows(email TEXT PRIMARY KEY, company TEXT, country TEXT, fleets TEXT, bases TEXT NOT NULL, added_at TEXT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS test_rows(email TEXT PRIMARY KEY, company TEXT, added_at TEXT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, order_id TEXT NOT NULL, m INTEGER NOT NULL, status TEXT NOT NULL, total INTEGER NOT NULL DEFAULT 0,
            sent INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, start_at TEXT NOT NULL, started_at TEXT, finished_at TEXT, last_error TEXT, rr INTEGER NOT NULL DEFAULT 0, boxes_deleted_at TEXT)`,
        `CREATE INDEX IF NOT EXISTS idx_jobs_order ON jobs(order_id)`,
        `CREATE TABLE IF NOT EXISTS queue(id TEXT PRIMARY KEY, job_id TEXT NOT NULL, email TEXT NOT NULL, company TEXT, country TEXT, ord REAL NOT NULL,
            status TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, error TEXT, box TEXT, sent_at TEXT)`,
        `CREATE INDEX IF NOT EXISTS idx_queue_job ON queue(job_id, status, ord)`,
        `CREATE TABLE IF NOT EXISTS boxes(id TEXT PRIMARY KEY, order_id TEXT, job_id TEXT, email TEXT NOT NULL, domain TEXT, host TEXT, port INTEGER, pass_enc TEXT,
            insecure INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, sent INTEGER NOT NULL DEFAULT 0, last_error TEXT, created_at TEXT NOT NULL, deleted_at TEXT)`,
        `CREATE TABLE IF NOT EXISTS names(name_key TEXT NOT NULL, local TEXT NOT NULL, at TEXT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS order_docs(id TEXT PRIMARY KEY, order_id TEXT NOT NULL, name TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, b64 TEXT NOT NULL, added_at TEXT NOT NULL)`,
        `CREATE INDEX IF NOT EXISTS idx_docs_order ON order_docs(order_id)`,
        `CREATE TABLE IF NOT EXISTS promo(code TEXT PRIMARY KEY, email TEXT NOT NULL, order_id TEXT, pct INTEGER NOT NULL, created_at TEXT NOT NULL, used_at TEXT, used_order_id TEXT)`,
        `CREATE TABLE IF NOT EXISTS reviews(id TEXT PRIMARY KEY, order_id TEXT NOT NULL, name TEXT NOT NULL, position TEXT, stars INTEGER NOT NULL, text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL, decided_at TEXT)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_order ON reviews(order_id)`,
        `CREATE TABLE IF NOT EXISTS ai_resumes(order_id TEXT PRIMARY KEY, status TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0, data TEXT, feedbacks TEXT, error TEXT, started_at TEXT, updated_at TEXT)`,
        `CREATE TABLE IF NOT EXISTS replies(id TEXT PRIMARY KEY, order_id TEXT NOT NULL, box TEXT NOT NULL, uid INTEGER NOT NULL, from_email TEXT, from_name TEXT, subject TEXT, text TEXT,
            kind TEXT NOT NULL, at TEXT NOT NULL, created_at TEXT NOT NULL)`,
        `CREATE INDEX IF NOT EXISTS idx_replies_order ON replies(order_id, at)`,
        `CREATE TABLE IF NOT EXISTS imap_state(box_id TEXT PRIMARY KEY, last_uid INTEGER NOT NULL DEFAULT 0, checked_at TEXT, error TEXT)`,
        `CREATE TABLE IF NOT EXISTS crm_letters(id TEXT PRIMARY KEY, at TEXT NOT NULL, to_email TEXT NOT NULL, subject TEXT, body TEXT, file_name TEXT, ok INTEGER NOT NULL, error TEXT)`,
        `CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY, uid INTEGER NOT NULL, from_email TEXT, from_name TEXT, subject TEXT, text TEXT, kind TEXT NOT NULL, at TEXT NOT NULL, created_at TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0)`,
        `CREATE INDEX IF NOT EXISTS idx_inbox_at ON inbox(at)`,
        `CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT)`,
        `CREATE TABLE IF NOT EXISTS chat_msgs(id TEXT PRIMARY KEY, sid TEXT NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL, at TEXT NOT NULL)`,
        `CREATE INDEX IF NOT EXISTS idx_chat_sid ON chat_msgs(sid, at)`,
        `CREATE TABLE IF NOT EXISTS chat_info(sid TEXT PRIMARY KEY, name TEXT, email TEXT, status TEXT NOT NULL DEFAULT 'open', upd TEXT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS chat_contacts(email TEXT PRIMARY KEY, name TEXT, first_at TEXT NOT NULL, last_at TEXT NOT NULL, chats INTEGER NOT NULL DEFAULT 1, msgs INTEGER NOT NULL DEFAULT 1, last_sid TEXT)`,
        `CREATE TABLE IF NOT EXISTS reply_fwd(reply_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, comment TEXT, at TEXT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS mail_log(id TEXT PRIMARY KEY, at TEXT NOT NULL, to_email TEXT, subject TEXT, ok INTEGER NOT NULL, error TEXT)`
    ]) await db.query(s);
    for(const c of ["subject TEXT", "letter_ok TEXT", "email_ok TEXT", "details TEXT", "extra_base TEXT", "cover INTEGER DEFAULT 0", "cover_ok TEXT", "draft_subject TEXT", "draft_letter TEXT", "schedule TEXT", "reply_to TEXT", "res_ok TEXT"]) await db.query(`ALTER TABLE orders ADD COLUMN ${c}`).catch(() => {});
    try { await db.query(`ALTER TABLE orders ADD COLUMN start_ok TEXT`); await db.query(`UPDATE orders SET start_ok = created_at`); } catch(e){}     // «Старт рассылки» клиентом: при первом добавлении колонки у всех уже оформленных заказов считаем нажатым
    try { await db.query(`ALTER TABLE orders ADD COLUMN review_ask TEXT`); await db.query(`UPDATE orders SET review_ask = created_at`); } catch(e){}     // просьба об отзыве: у уже существующих заказов считаем отправленной (старым клиентам не пишем)
    try { await db.query(`ALTER TABLE replies ADD COLUMN notified TEXT`); await db.query(`UPDATE replies SET notified = created_at`); } catch(e){}     // при первом добавлении колонки старые письма считаем уже показанными
    await db.query(`INSERT INTO chat_contacts(email, name, first_at, last_at, chats, msgs, last_sid) SELECT i.email, i.name, i.upd, i.upd, 1, 1, i.sid FROM chat_info i WHERE i.email <> '' AND NOT EXISTS (SELECT 1 FROM chat_contacts c WHERE c.email = i.email) GROUP BY i.email`).catch(() => {});     // контакты из уже существующих чатов
    await db.query(`ALTER TABLE jobs ADD COLUMN pause_until TEXT`).catch(() => {});
    try { await db.query(`ALTER TABLE orders ADD COLUMN replies_ntf TEXT`); await db.query(`UPDATE orders SET replies_ntf = created_at WHERE (SELECT COUNT(*) FROM replies r WHERE r.order_id = orders.id AND r.kind IN ('reply', 'auto')) >= 10`); } catch(e){}
    await db.query(`ALTER TABLE jobs ADD COLUMN notif_pct INTEGER NOT NULL DEFAULT 0`).catch(() => {});
    await db.query(`UPDATE orders SET title = REPLACE(title, ' «Стандарт»', '') WHERE title LIKE '%«Стандарт»%'`).catch(() => {});     // название услуги без слова «Стандарт» (решение владельца 30.11)
    try { await db.query(`ALTER TABLE orders ADD COLUMN promo_ask TEXT`); await db.query(`UPDATE orders SET promo_ask = created_at`); } catch(e){}     // промокод через 3 дня после рассылки: старым заказам не шлём
    try { await db.query(`ALTER TABLE orders ADD COLUMN hold TEXT`); } catch(e){}      // заморозка заказа менеджером: текст для клиента, пока не снята
    try { await db.query(`ALTER TABLE orders ADD COLUMN hold_at TEXT`); } catch(e){}
    await db.query(`ALTER TABLE orders ADD COLUMN promo TEXT`).catch(() => {});     // какой промокод применён к заказу
    await db.query(`ALTER TABLE orders ADD COLUMN nag_ask TEXT`).catch(() => {});     // дата (МСК) последнего напоминания «рассылка не стартует — не подтверждено»
    await db.query(`ALTER TABLE orders ADD COLUMN pay_bank TEXT`).catch(() => {});     // на какую карту/банк клиент сообщил об оплате
    for(const c of ["moved_at TEXT", "moved_to TEXT", "moved_note TEXT"]) await db.query(`ALTER TABLE jobs ADD COLUMN ${c}`).catch(() => {});     // «рассылка перенесена» менеджером: когда, на какую дату, причина
    /* 10.12–11.12: адреса убраны из баз по просьбе владельца: из base_rows, тестовой базы и ещё не отправленных очередей */
    for(const e of ["ruslan@lerus-online.com", "%@seawell.com.ua", "%@bluemarineoffshore.co.uk", "sylvia@proteamaritimeconnection.com", "chekanova.lg@pbtf.ru", "support@vos.com.ng", "milen.a@sirmargroup.com", "timesheets.aberdeen@atlasnextwave.com", "timesheets.bristol@atlasnextwave.com", "oncall@etpm.co.uk", "accounts@texorecruitment.co.uk", "uk.accounts@preciseconsultants.com", "ap@hydroeg.com", "privacyofficer@atlasnextwave.com", "info@eastwind.gr", "sara@crewandconcierge.com", "igodzhek@sgmship.ch", "jim.iskes@iskestugs.nl", "anne@blavatten.no", "kn@nesmaritime.no", "deck@crewandconcierge.com", "info@agrl.co.uk", "drilling@agrl.co.uk", "logistics@hydroeg.com", "operation.jakarta@atlasnextwave.com"]){      // 11.12: весь домен Seawell
        for(const t of ["base_rows", "test_rows"]) await db.query(`DELETE FROM ${t} WHERE LOWER(email) LIKE $1`, [e]).catch(() => {});
        await db.query(`DELETE FROM queue WHERE LOWER(email) LIKE $1 AND status = 'wait'`, [e]).catch(() => {});
    }
    /* 17.12: Delta Marine Crewing просит писать только на crew@ и ukraine@ — остальные адреса домена deltamarinecrewing.nl убраны из баз и из ещё не отправленных очередей */
    for(const t of ["base_rows", "test_rows"]) await db.query(`DELETE FROM ${t} WHERE LOWER(email) LIKE '%@deltamarinecrewing.nl' AND LOWER(email) NOT IN ('crew@deltamarinecrewing.nl', 'ukraine@deltamarinecrewing.nl', 'lithuania@deltamarinecrewing.nl')`).catch(() => {});
    await db.query(`DELETE FROM queue WHERE LOWER(email) LIKE '%@deltamarinecrewing.nl' AND LOWER(email) NOT IN ('crew@deltamarinecrewing.nl', 'ukraine@deltamarinecrewing.nl', 'lithuania@deltamarinecrewing.nl') AND status = 'wait'`).catch(() => {});
    /* 17.12: lithuania@ оставлен (решение владельца): если успели удалить — вернуть с теми же базами, что у crew@ */
    await db.query(`INSERT INTO base_rows(email, company, country, fleets, bases, added_at) SELECT 'lithuania@deltamarinecrewing.nl', company, country, fleets, bases, added_at FROM base_rows WHERE email = 'crew@deltamarinecrewing.nl' ON CONFLICT (email) DO NOTHING`).catch(() => {});
    return db;
};
