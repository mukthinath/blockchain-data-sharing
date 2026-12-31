import { network } from "hardhat";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function main() {
  const configJs = fs.readFileSync(
    path.join(projectRoot, "frontend", "config.js"),
    "utf8"
  );
  const match = configJs.match(/window\.DAPP_CONFIG\s*=\s*(\{[\s\S]*\});/);
  assert(match, "Could not parse frontend/config.js");
  const config = JSON.parse(match[1]);

  const { ethers } = await network.connect();
  const [companyA, companyB, intruder] = await ethers.getSigners();
  const registry = await ethers.getContractAt("DataRegistry", config.contractAddress);

  console.log("1) Testing key-value registry (setData / getData)...");
  await (await registry.connect(companyA).setData("CompanyA", "Hello Blockchain")).wait();
  const kvVal = await registry.getData("CompanyA");
  assert(kvVal === "Hello Blockchain", `Expected 'Hello Blockchain', got '${kvVal}'`);
  console.log("   PASS: CompanyA ->", kvVal);

  console.log("2) Testing document SHA-256 hash registration...");
  const testDocName = "__verify_demo_doc.txt";
  const originalContent = Buffer.from("Confidential cooperation payload v1", "utf8");
  const tamperedContent = Buffer.from("Confidential cooperation payload v2", "utf8");
  const originalHash = crypto.createHash("sha256").update(originalContent).digest("hex");
  const tamperedHash = crypto.createHash("sha256").update(tamperedContent).digest("hex");

  await (await registry.connect(companyA).setDocumentHash(testDocName, originalHash)).wait();
  const storedHash = await registry.getDocumentHash(testDocName);
  assert(storedHash === originalHash, "Stored document hash mismatch!");
  assert(storedHash !== tamperedHash, "Tampered hash unexpectedly matched!");
  console.log("   PASS: Hash stored & matches original, rejects tampered.");

  console.log("3) Testing access control (grant, check, unauthorized reject, revoke)...");
  const bAddr = await companyB.getAddress();
  assert((await registry.checkAccess(testDocName, bAddr)) === false, "Company B should initially lack access");

  // Intruder must NOT be allowed to grant access on Company A's doc
  let intruderBlocked = false;
  try {
    await (await registry.connect(intruder).grantAccess(testDocName, await intruder.getAddress())).wait();
  } catch (e) {
    intruderBlocked = true;
  }
  assert(intruderBlocked, "Intruder was unexpectedly allowed to grant access!");

  await (await registry.connect(companyA).grantAccess(testDocName, bAddr)).wait();
  assert((await registry.checkAccess(testDocName, bAddr)) === true, "Company B should now have access");

  await (await registry.connect(companyA).revokeAccess(testDocName, bAddr)).wait();
  assert((await registry.checkAccess(testDocName, bAddr)) === false, "Company B access should be revoked");

  // Re-grant to leave clean positive state? Better leave revoked for clean test record.
  console.log("   PASS: Owner enforcement, grant, check, and revoke all succeeded.");

  console.log("ALL SMART CONTRACT E2E CHECKS PASSED!");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
