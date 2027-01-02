const { app, BaseWindow } = require("electron");
app.setPath("userData", `${process.env.DATA}-cover`);
app.whenReady().then(() => {
	const win = new BaseWindow({ x: 150, y: 100, width: 724, height: 560, backgroundColor: "#ff0000" });
	if (process.env.COVER === "full") win.maximize();
	win.show();
	win.focus();
	setTimeout(() => app.exit(0), 3000);
});
