import { network } from "hardhat";

const { ethers } = await network.connect();

const walletAddress =
  process.env.TARGET_WALLET || "0x504C54De64774E04b9874Fee8d966bACeca43dA1";

if (!ethers.isAddress(walletAddress)) {
  throw new Error(`Invalid wallet address: ${walletAddress}`);
}

const [sender] = await ethers.getSigners();
const tx = await sender.sendTransaction({
  to: walletAddress,
  value: ethers.parseEther("100"),
});

await tx.wait();
const balance = await ethers.provider.getBalance(walletAddress);

console.log(`Sent 100 test ETH to ${walletAddress}`);
console.log(`Transaction hash: ${tx.hash}`);
console.log(`New balance: ${ethers.formatEther(balance)} ETH`);
