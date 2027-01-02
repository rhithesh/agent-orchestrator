const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const electron = require("electron");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const done = (p) => new Promise((r) => p.on("exit", r));
const shots = process.env.SHOTS;
fs.mkdirSync(shots, { recursive: true });
async function connect() {
	for (let i = 0; i < 90; i++) {
		try {
			const list = await (await fetch("http://127.0.0.1:9333/json/list")).json();
			const page = list.find((t) => t.type === "page" && t.url.startsWith("app://renderer"));
			if (page) {
				const ws = new WebSocket(page.webSocketDebuggerUrl);
				await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
				let id = 0;
				const waiting = new Map();
				ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); waiting.delete(d.id); };
				return async (expression) => {
					const d = await new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
					if (d.error || d.result.exceptionDetails) throw new Error(JSON.stringify(d.error ?? d.result.exceptionDetails.exception?.description));
					return d.result.result.value;
				};
			}
		} catch {}
		await wait(1000);
	}
	throw new Error("the app never offered its window");
}
function shot(name) {
	execFileSync("pwsh", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $i.Save('${path.join(shots, name)}.png')`]);
}
(async () => {
	const site = http.createServer((_q, r) => { r.setHeader("content-type", "text/html"); r.end("<title>page</title><style>html,body{margin:0;height:100%;background:#00f}</style>"); });
	await new Promise((r) => site.listen(0, "127.0.0.1", r));
	const rows = [];
	for (const code of ["old", "new"]) {
		const home = path.join(os.tmpdir(), `home-${code}`);
		for (const d of ["Downloads", "Desktop", "Documents", "Pictures", "AppData/Roaming", "AppData/Local"]) fs.mkdirSync(path.join(home, d), { recursive: true });
		const env = { ...process.env, USERPROFILE: home, AO_PORT: "3977", AO_TELEMETRY_RENDERER: "off", AO_TELEMETRY_REMOTE: "off" };
		const app = spawn(path.join(process.env[code.toUpperCase()], "app", "agent-orchestrator.exe"), ["--remote-debugging-port=9333"], { env, stdio: "ignore" });
		const run = await connect();
		await wait(15000);
		shot(`${code}-1-started`);
		await run(`window.ao.menu.action("view.fullscreen")`);
		await wait(2500);
		console.log(`\n==== ${code}: full screen ${await run("window.ao.window.isFullScreen()")}, size ${await run("innerWidth+'x'+innerHeight")}`);
		await run(`(async()=>{const s=await window.ao.browser.ensure("windows-check");window.__view=s.viewId;
			await window.ao.browser.navigate({viewId:s.viewId,url:"http://127.0.0.1:${site.address().port}/"});
			const d=document.createElement("div");d.style.cssText="position:fixed;inset:0;background:lime;z-index:2147483647";document.body.append(d);
			window.ao.browser.setBounds({viewId:s.viewId,revision:1e9,rect:{x:600,y:50,width:innerWidth-600,height:innerHeight-150},visible:true});
			window.ao.browser.setOverlayOpen(false);
			window.__ev=[];window.__busy=0;
			const b=()=>{const e=performance.now()+window.__busy;while(performance.now()<e);};
			addEventListener("resize",()=>{__ev.push(Date.now()+" app-resized "+innerHeight);b()});
			document.addEventListener("visibilitychange",()=>{__ev.push(Date.now()+" app-"+(document.hidden?"asleep":"awake"));if(!document.hidden)b()});})()`);
		await wait(2000);
		shot(`${code}-2-page-open`);
		for (const busy of [0, 250]) for (let n = 1; n <= 3; n++) {
			await run(`window.__ev.length=0;window.__busy=${busy};0`);
			const px = path.join(os.tmpdir(), `${code}-${busy}-${n}.px`);
			const watch = spawn("pwsh", ["-NoProfile", "-File", "watch.ps1", "-Out", px, "-Ms", "9000"], { stdio: "inherit" });
			for (let i = 0; i < 100 && !(fs.existsSync(px) && fs.statSync(px).size); i++) await wait(100);
			const cover = spawn(electron, ["cover.js"], { env: { ...process.env, COVER: "full", DATA: path.join(os.tmpdir(), "cover") }, stdio: "ignore" });
			await Promise.all([done(cover), done(watch)]);
			const ev = await run("window.__ev");
			const screen = fs.readFileSync(px, "utf8").trim().split(/\r?\n/);
			const all = [...ev, ...screen].sort((a, b) => parseInt(a) - parseInt(b));
			const t0 = parseInt(all[0]);
			console.log(`\n== ${code} busy=${busy} run=${n}`);
			for (const l of all) console.log(String(parseInt(l) - t0).padStart(6), l.slice(l.indexOf(" ") + 1));
			const s = screen.map((l) => { const [t, , a, p] = l.split(" "); return { t: +t, a, p }; });
			const from = s.map((x) => x.a === "cover" || x.p === "cover").lastIndexOf(true);
			let alone = 0;
			for (let i = from + 1; i < s.length - 1; i++) if (s[i].p === "page" && s[i].a !== "app") alone += s[i + 1].t - s[i].t;
			const end = s.at(-1);
			rows.push(`| ${code} | ${busy} ms | ${n} | ${from < 0 ? "not covered" : `${alone} ms`} | ${ev.some((l) => l.includes("asleep"))} | ${ev.filter((l) => l.includes("resized")).length} | ${end.a}+${end.p} |`);
		}
		shot(`${code}-3-end`);
		app.kill();
		try { execFileSync("taskkill", ["/F", "/IM", "agent-orchestrator.exe", "/T"]); } catch {}
		try { execFileSync("taskkill", ["/F", "/IM", "ao.exe", "/T"]); } catch {}
		await wait(4000);
	}
	const table = ["| App | Added slowness | Run | Page showing alone | App slept | App resized | Ends with |", "|---|---|---|---|---|---|---|", ...rows].join("\n");
	console.log(`\n${table}`);
	fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
	process.exit(0);
})().catch((e) => { console.error(e); try { shot("failed"); } catch {} process.exit(1); });
