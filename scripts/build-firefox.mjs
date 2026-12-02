// Gera a versão para Firefox (desktop e Android) em dist/firefox.
// O manifest.json da raiz é o do Chrome; o Firefox precisa de background.scripts
// (ele não roda service worker em extensão) e de browser_specific_settings,
// chaves que o Chrome rejeita ou acusa como desconhecidas.
//
// Uso: node scripts/build-firefox.mjs

import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist", "firefox");

const IGNORAR = new Set([
  ".git", ".gitignore", ".claude", "dist", "scripts", "node_modules", "web-ext-artifacts",
  "manifest.json", "LEIAME.md", "preview.png",
]);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

for (const nome of readdirSync(root)) {
  if (IGNORAR.has(nome)) continue;
  cpSync(join(root, nome), join(out, nome), { recursive: true });
}

const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));

manifest.background = { scripts: [manifest.background.service_worker] };
manifest.browser_specific_settings = {
  gecko: {
    id: "chordcrush-atalhos@extensao",
    strict_min_version: "140.0",
    data_collection_permissions: { required: ["none"] },
  },
  gecko_android: { strict_min_version: "142.0" },
};

writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Firefox: ${out}`);
