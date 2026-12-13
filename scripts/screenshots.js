// Drives the web interface in a headless browser and saves the figures for Chapter 4.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { ethers } = require("ethers");

const BASE = process.env.BASE_URL || "http://127.0.0.1:4000";
const OUT = path.join(__dirname, "..", "screenshots");
fs.mkdirSync(OUT, { recursive: true });

// Hardhat's default development accounts (public test keys, never used for real funds).
const MNEMONIC = "test test test test test test test test test test test junk";
const key = (i) => ethers.HDNodeWallet.fromPhrase(MNEMONIC, undefined, `m/44'/60'/0'/0/${i}`).privateKey;
const address = (i) => new ethers.Wallet(key(i)).address;
const didOf = (i) => `did:coop:${address(i).slice(2, 12).toLowerCase()}`;

let current = null;

async function open(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  page.on("console", (m) => console.log("[browser]", m.text()));
  page.on("pageerror", (e) => console.log("[pageerror]", e.message));
  await page.goto(BASE);
  await page.waitForSelector("#btn-test");
  current = page;
  return page;
}
async function login(page, i) {
  current = page;
  await page.fill("#test-key", key(i));
  await page.click("#btn-test");
}
async function shot(page, name) {
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, name) });
  console.log("saved", name);
}
const nav = (page, id) => page.click(`[data-nav="${id}"]`);

(async () => {
  const browser = await chromium.launch();
  try {
    // Figure 4.2: login page
    const pExec = await open(browser);
    await shot(pExec, "figure_4_2_login.png");

    // Figure 4.3: registration page for a new wallet
    const pNew = await open(browser);
    await login(pNew, 5);
    await pNew.waitForSelector("#reg-name");
    await pNew.fill("#reg-name", "Ifeoma Nwosu");
    await pNew.fill("#reg-email", "ifeoma@example.com");
    await pNew.fill("#reg-phone", "+2348055555555");
    await shot(pNew, "figure_4_3_registration.png");
    await pNew.click("#btn-register");
    await pNew.waitForSelector("text=Registration submitted");

    // Figure 4.5: Executive Officer approves the member and issues a credential
    await login(pExec, 0);
    await pExec.waitForSelector('[data-nav="members"]');
    await nav(pExec, "members");
    const row = pExec.locator("tr", { hasText: didOf(5) });
    await row.waitFor();
    await shot(pExec, "figure_4_5_credential_issuance.png");
    await row.getByRole("button", { name: "Approve as Member" }).click();
    await pExec.waitForSelector("text=Member approved.");
    await row.getByRole("button", { name: "Issue credential" }).click();
    await pExec.waitForSelector("text=Credential issued.");

    // Figure 4.4: member dashboard
    const pAlice = await open(browser);
    await login(pAlice, 1);
    await pAlice.waitForSelector('[data-nav="elections"]');
    await shot(pAlice, "figure_4_4_member_dashboard.png");

    // Figure 4.6: voting
    await nav(pAlice, "elections");
    await pAlice.waitForSelector("text=Chairperson 2027 Election");
    await pAlice.getByRole("button", { name: /Candidate One/ }).click();
    await pAlice.waitForSelector("text=You have voted");
    await shot(pAlice, "figure_4_6_election_voting.png");

    // Figure 4.7: attendance
    await nav(pAlice, "meetings");
    await pAlice.waitForSelector("text=Annual General Meeting 2027");
    await pAlice.getByRole("button", { name: "Mark attendance" }).click();
    await pAlice.waitForSelector("text=You attended");
    await shot(pAlice, "figure_4_7_meeting_attendance.png");

    // Figure 4.8: audit log
    const pAud = await open(browser);
    await login(pAud, 3);
    await pAud.waitForSelector('[data-nav="audit"]');
    await nav(pAud, "audit");
    await pAud.waitForSelector("table tr:nth-child(5)");
    await shot(pAud, "figure_4_8_audit_log.png");
  } catch (e) {
    console.error("Screenshot run failed:", e.message);
    if (current) await current.screenshot({ path: path.join(OUT, "failure.png") }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
