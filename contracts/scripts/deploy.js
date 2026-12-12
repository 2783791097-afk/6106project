const { ethers } = require('hardhat');
const assert = require('node:assert/strict');

async function deploy(name, ...args) {
  const contract = await ethers.deployContract(name, args);
  return contract.waitForDeployment();
}

async function main() {
  const token = await deploy('MockUSDC');
  const escrow = await deploy('Escrow', token.target);
  const dr = await deploy('DisputeResolution', escrow.target);
  await (await escrow.bindResolver(dr.target)).wait();

  assert.equal(await escrow.token(), token.target);
  assert.equal(await escrow.resolver(), dr.target);
  assert.equal(await dr.escrow(), escrow.target);
  console.log('MOCK_USDC_ADDRESS=' + token.target);
  console.log('ESCROW_ADDRESS=' + escrow.target);
  console.log('DISPUTE_RESOLUTION_ADDRESS=' + dr.target);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
