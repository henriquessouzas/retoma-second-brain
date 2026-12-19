// Grava em uma pasta o que o servidor local tem guardado. Uso: npm run export <pasta>
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";

const url = process.env.RETOMA_URL ?? "http://localhost:8787";

async function main() {
  const [destination] = process.argv.slice(2);
  if (!destination) throw new Error("Informe a pasta de destino: npm run export <pasta>");

  // Só em pasta nova ou vazia: misturar duas exportações deixaria arquivos antigos passarem por atuais.
  const root = resolve(destination);
  const existing = await readdir(root).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  if (existing.length) throw new Error(`A pasta ${root} não está vazia. Escolha uma pasta nova.`);

  const response = await fetch(`${url}/export`).catch(() => {
    throw new Error(`O Retoma não respondeu em ${url}. Abra o servidor com npm run dev.`);
  });
  if (!response.ok) throw new Error(`O servidor recusou a exportação (HTTP ${response.status}).`);
  const { files } = await response.json();

  for (const { path, content } of files) {
    const target = resolve(root, path);
    if (!target.startsWith(root + sep)) throw new Error(`Caminho fora da pasta de destino: ${path}`);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, { flag: "wx" });
  }
  console.log(files.length ? `${files.length} arquivos gravados em ${root}` : "Não há nada guardado para exportar.");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
