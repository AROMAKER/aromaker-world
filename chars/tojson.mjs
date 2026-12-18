// glTF binary -> self-contained glTF JSON (buffers and images as data URIs)
import fs from 'fs';
const [src, out] = process.argv.slice(2);
const b = fs.readFileSync(src);
const jl = b.readUInt32LE(12); const json = JSON.parse(b.slice(20, 20 + jl).toString());
const bin = b.slice(20 + jl + 8);
const views = json.bufferViews;
// images become data URIs; everything else stays in one base64 buffer
for (const im of json.images || []) { if (im.bufferView === undefined) continue; const v = views[im.bufferView]; im.uri = 'data:' + im.mimeType + ';base64,' + bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength).toString('base64'); delete im.bufferView; delete im.mimeType; }
json.buffers[0].uri = 'data:application/octet-stream;base64,' + bin.toString('base64');
fs.writeFileSync(out, JSON.stringify(json));
