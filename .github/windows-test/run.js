const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const exe = require("electron");
const done = (p) => new Promise((r) => p.on("exit", r));
(async () => {
	const rows = [];
	for (const COVER of ["full", "part"]) for (const MODE of ["old", "new"]) for (let n = 1; n <= 3; n++) {
		const base = path.join(os.tmpdir(), `${COVER}-${MODE}-${n}`);
		const env = { ...process.env, MODE, COVER, LOG: `${base}.log`, DATA: base };
		const watch = spawn("pwsh", ["-NoProfile", "-File", "watch.ps1", "-Out", `${base}.px`, "-Ms", "14000"], { stdio: "inherit" });
		const main = spawn(exe, ["main.js"], { env, stdio: "inherit" });
		const limit = setTimeout(() => main.kill(), 25000);
		await Promise.all([done(main), done(watch)]);
		clearTimeout(limit);
		const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim().split(/\r?\n/).filter(Boolean) : []);
		const all = [...read(`${base}.log`), ...read(`${base}.px`)].sort((a, b) => parseInt(a) - parseInt(b));
		const t0 = parseInt(all.find((l) => l.includes(" ready ")) ?? "0");
		console.log(`\n== cover=${COVER} code=${MODE} run=${n}`);
		for (const l of all) if (parseInt(l) >= t0 - 50) console.log(String(parseInt(l) - t0).padStart(6), l.slice(l.indexOf(" ") + 1));
		const px = all.filter((l) => l.includes(" screen ")).map((l) => { const [t, , a, p] = l.split(" "); return { t: +t, a, p }; });
		const c = px.map((x) => x.a === "cover" || x.p === "cover").lastIndexOf(true);
		const after = c < 0 ? [] : px.slice(c + 1);
		const app = after.find((x) => x.a === "app")?.t, page = after.find((x) => x.p === "page")?.t;
		rows.push(`| ${COVER} | ${MODE} | ${n} | ${app && page ? `${app - page} ms` : "not seen"} | ${all.some((l) => l.includes("app-asleep"))} | ${all.filter((l) => l.includes("app-resized")).length} | ${all.filter((l) => l.includes("window-height")).map((l) => l.split(" ")[2]).join(", ") || "none"} |`);
	}
	const table = ["| Other window | Code | Run | App after page | App slept | App resized | Window heights |", "|---|---|---|---|---|---|---|", ...rows].join("\n");
	console.log(`\n${table}`);
	if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
})();
