const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const { ethers, artifacts, network } = hre;

  console.log("Deploying FarisAliSupplyChain to network:", network.name);

  const [deployer] = await ethers.getSigners();
  console.log("Deployer address:", deployer.address);

  const SupplyChain = await ethers.getContractFactory("FarisAliSupplyChain");
  const contract = await SupplyChain.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log("Contract deployed at:", address);

  const frontendDir = path.join(
    "..",
    "user-interface",
    "src",
    "frontend-contracts"
  );
  if (!fs.existsSync(frontendDir)) {
    fs.mkdirSync(frontendDir, { recursive: true });
  }

  const artifact = await artifacts.readArtifact("FarisAliSupplyChain");
  fs.writeFileSync(
    path.join(frontendDir, "FarisAliSupplyChain.json"),
    JSON.stringify(artifact.abi, null, 2)
  );
  fs.writeFileSync(
    path.join(frontendDir, "contract-address.json"),
    JSON.stringify({ FarisAliSupplyChain: address }, null, 2)
  );

  console.log("ABI + address written for frontend usage.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
