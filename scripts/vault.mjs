import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { snapshot, media, restore } from "./backup.mjs";
import { pool, hash, valid, uid } from "../api/db.mjs";
import { resolve } from "node:path";
import {
  readFileSync,
  writeFileSync,
  openSync,
  readSync,
  writeSync,
  fsyncSync,
  statSync,
  fstatSync,
  closeSync,
  renameSync,
  mkdirSync,
} from "node:fs";
import { gunzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
const root = resolve(".local/backups"),
  header = Buffer.from("SGVAULT1");
function hashes(data) {
  return [
    ...new Set(media(JSON.parse(gunzipSync(data)).d).map((x) => x[1])),
  ].sort();
}
export function generate(path) {
  writeFileSync(path, randomBytes(32), { mode: 0o600, flag: "wx" });
}
function key(path) {
  let info = statSync(path);
  valid(
    info.isFile() && info.size === 32 && !(info.mode & 0o077),
    "密钥需为私有的 32 字节文件",
  );
  return readFileSync(path);
}
export async function pack(team, path, secret) {
  let k = key(secret),
    { digest } = await snapshot(team),
    data = readFileSync(resolve(root, digest + ".gz")),
    files = hashes(data);
  let fd = openSync(path, "wx", 0o600),
    salt = randomBytes(16),
    seq = 0;
  function put(b) {
    for (let i = 0; i < b.length;) {
      let n = writeSync(fd, b, i, b.length - i);
      valid(n, "写入失败");
      i += n;
    }
  }
  function block(buf) {
    let iv = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", k, iv),
      size = Buffer.alloc(4);
    size.writeUInt32BE(buf.length);
    cipher.setAAD(Buffer.from(salt.toString("hex") + "-" + seq++));
    put(size);
    put(iv);
    put(cipher.update(buf));
    put(cipher.final());
    put(cipher.getAuthTag());
  }
  try {
    put(header);
    put(salt);
    block(data);
    for (let h of files) {
      let b = readFileSync(resolve(root, "objects", h));
      valid(hash(b) === h, "媒体损坏");
      block(b);
    }
    fsyncSync(fd);
    return { digest, objects: files.length };
  } finally {
    closeSync(fd);
  }
}
export async function unpack(path, secret, target) {
  let k = key(secret),
    fd = openSync(path, "r"),
    left = fstatSync(fd).size,
    seq = 0;
  function get(n) {
    valid(n >= 0 && n <= left && n <= 1024 ** 3, "文件截断或单对象超过 1 GiB");
    let buf = Buffer.alloc(n);
    for (let i = 0; i < n;) {
      let m = readSync(fd, buf, i, n - i);
      valid(m, "文件截断");
      i += m;
    }
    left -= n;
    return buf;
  }
  try {
    valid(get(8).equals(header), "加密包版本错误");
    let salt = get(16);
    function block() {
      let n = get(4).readUInt32BE(),
        dec = createDecipheriv("aes-256-gcm", k, get(12)),
        payload = get(n);
      dec.setAAD(Buffer.from(salt.toString("hex") + "-" + seq++));
      dec.setAuthTag(get(16));
      return Buffer.concat([dec.update(payload), dec.final()]);
    }
    let data = block(),
      digest = hash(data),
      files = hashes(data);
    function save(name, b) {
      let dest = resolve(root, name),
        tmp = dest + "." + uid();
      writeFileSync(tmp, b, { mode: 0o600, flag: "wx" });
      renameSync(tmp, dest);
    }
    if (target)
      mkdirSync(resolve(root, "objects"), { recursive: true, mode: 0o700 });
    for (let h of files) {
      let b = block();
      valid(hash(b) === h, "媒体摘要不符");
      if (target) save("objects/" + h, b);
    }
    valid(!left, "存在多余数据");
    if (!target) return { digest, objects: files.length };
    save(digest + ".gz", data);
    return await restore(digest, target);
  } finally {
    closeSync(fd);
  }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  let [op, ...args] = process.argv.slice(2);
  try {
    if (op === "key") generate(args[0]);
    else if (op === "pack") console.log(await pack(...args));
    else if (op === "verify") console.log(await unpack(args[0], args[1]));
    else if (op === "restore" && args[2]) console.log(await unpack(...args));
    else throw Error("请选择 key / pack / verify / restore");
  } finally {
    await pool.end();
  }
}
