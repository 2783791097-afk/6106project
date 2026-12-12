const hre = require('hardhat');
async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const Escrow = await hre.ethers.getContractFactory('Escrow');
  const escrow = await Escrow.deploy(); await escrow.waitForDeployment();
  const Dispute = await hre.ethers.getContractFactory('Dispute');
  const dispute = await Dispute.deploy(await escrow.getAddress(), deployer.address); await dispute.waitForDeployment();
  await (await escrow.setDisputeContract(await dispute.getAddress())).wait();
  console.log('ESCROW_ADDRESS=', await escrow.getAddress());
  console.log('DISPUTE_ADDRESS=', await dispute.getAddress());
  console.log('ARBITRATOR_ADDRESS=', deployer.address);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
