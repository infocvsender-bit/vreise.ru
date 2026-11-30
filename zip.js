"use strict";
/* Простой ZIP-архив без библиотек: файлы [{name, data:Buffer}] → Buffer. Имена в UTF-8 (кириллица открывается в Windows и macOS). */
const zlib = require("zlib");
let T = null;
const crc32 = buf => {
    if(typeof zlib.crc32 === "function") return zlib.crc32(buf) >>> 0;
    if(!T){ T = new Uint32Array(256); for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; for(let i = 0; i < buf.length; i++) c = T[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0;
};
function make(files, when = new Date()){
    const dosT = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), dosD = ((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
    const used = new Set(), parts = [], central = []; let off = 0;
    for(const f of files){
        let name = String(f.name || "file").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim() || "file"; const dot = name.lastIndexOf("."), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
        for(let i = 2; used.has(name.toLowerCase()); i++) name = `${base} (${i})${ext}`;
        used.add(name.toLowerCase());
        const nb = Buffer.from(name, "utf8"), raw = Buffer.isBuffer(f.data) ? f.data : Buffer.from(f.data || ""), comp = zlib.deflateRawSync(raw), crc = crc32(raw);
        const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8); lh.writeUInt16LE(dosT, 10); lh.writeUInt16LE(dosD, 12);
        lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nb.length, 26); lh.writeUInt16LE(0, 28);
        const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt16LE(dosT, 12); ch.writeUInt16LE(dosD, 14);
        ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
        parts.push(lh, nb, comp); central.push(ch, nb); off += lh.length + nb.length + comp.length;
    }
    const cd = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
    return Buffer.concat([...parts, cd, end]);
}
module.exports = {make, crc32};
