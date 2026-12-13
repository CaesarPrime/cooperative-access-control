const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { deployAll, addressBook } = require("./lib/deploy");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deployer (first Executive Officer):", deployer.address);
  const contracts = await deployAll(hre.ethers);
  const book = await addressBook(contracts);
  const out = { network: hre.network.name, deployer: deployer.address, contracts: book };
  const file = path.join(__dirname, "..", "deployments", `${hre.network.name}.json`);
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log(out.contracts);
  console.log("Saved to", file);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
