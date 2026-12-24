// C2PA manifests live in JPEG APP11 (JUMBF) segments; display copies drop them.
/** Removes APP11 segments (where C2PA/JUMBF manifests live) from a JPEG; other bytes unchanged. */
export function stripC2pa(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return { buf, stripped: 0 };
  const parts = [buf.subarray(0, 2)];
  let i = 2; let stripped = 0;
  while (i + 4 <= buf.length && buf[i] === 0xff) {
    const marker = buf[i + 1];
    if (marker === 0xda) break; // start of scan: the rest is image data
    const len = buf.readUInt16BE(i + 2);
    if (marker === 0xeb) stripped += len + 2; else parts.push(buf.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  parts.push(buf.subarray(i));
  return { buf: Buffer.concat(parts), stripped };
}
