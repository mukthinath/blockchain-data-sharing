import { network } from "hardhat";

async function main() {
  const { ethers } = await network.create();

  console.log("Deploying DataRegistry...");
  const dataRegistry = await ethers.deployContract("DataRegistry");
  await dataRegistry.waitForDeployment();

  const address = await dataRegistry.getAddress();
  console.log("--------------------------------------------------");
  console.log("DataRegistry successfully deployed to:", address);
  console.log("--------------------------------------------------");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});