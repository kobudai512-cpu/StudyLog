import base from "/home/user/StudyLog/playwright.config";
export default {...base, testDir:"/home/user/StudyLog/tests/browser", outputDir: process.env.OUT, use:{...base.use, trace:"off", baseURL:process.env.URL, launchOptions:{executablePath:"/opt/pw-browsers/chromium"}}};
