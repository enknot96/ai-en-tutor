// Copies the files the browser VAD needs into public/vad/ (the library looks for them on our own site).
// The WASM file is about 15 MB, so public/vad/ is not committed. This runs before `dev` and `build`.
import { copyFileSync, mkdirSync, realpathSync } from "node:fs";
import path from "node:path";

const vadDir = realpathSync("node_modules/@ricky0123/vad-web");
// With pnpm, the dependencies of vad-web sit next to it in the same node_modules folder
const ortDir = path.join(vadDir, "..", "..", "onnxruntime-web", "dist");

const files = [
  [path.join(vadDir, "dist", "silero_vad_v6.onnx"), "silero_vad_v6.onnx"],
  [path.join(vadDir, "dist", "vad.worklet.bundle.min.js"), "vad.worklet.bundle.min.js"],
  [path.join(ortDir, "ort-wasm-simd-threaded.mjs"), "ort-wasm-simd-threaded.mjs"],
  [path.join(ortDir, "ort-wasm-simd-threaded.wasm"), "ort-wasm-simd-threaded.wasm"],
];

mkdirSync("public/vad", { recursive: true });
for (const [from, name] of files) {
  copyFileSync(from, path.join("public", "vad", name));
}
console.log(`copied ${files.length} VAD files to public/vad/`);
