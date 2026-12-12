const { ethers } = require('hardhat');
const assert = require('node:assert/strict');

async function deploy(name, ...args) {
  const contract = await ethers.deployContract(name, args);
  const tx = contract.deploymentTransaction();
  const receipt = await tx.wait();
  await contract.waitForDeployment();
  console.log(`${name}_ADDRESS=${contract.target}`);
  console.log(`${name}_DEPLOY_TX=${tx.hash}`);
  console.log(`${name}_DEPLOY_BLOCK=${receipt.blockNumber}`);
  return contract;
}

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  console.log('NETWORK=' + network.name);
  console.log('CHAIN_ID=' + network.chainId.toString());
  console.log('DEPLOYER_ADDRESS=' + deployer.address);
  console.log('DEPLOYER_BALANCE_BEFORE_ETH=' + ethers.formatEther(await ethers.provider.getBalance(deployer.address)));

  const token = await deploy('MockUSDC');
  const escrow = await deploy('Escrow', token.target);
  const dr = await deploy('DisputeResolution', escrow.target);
  const bindTx = await escrow.bindResolver(dr.target);
  const bindReceipt = await bindTx.wait();
  console.log('BIND_RESOLVER_TX=' + bindTx.hash);
  console.log('BIND_RESOLVER_BLOCK=' + bindReceipt.blockNumber);

  assert.equal(await escrow.token(), token.target);
  assert.equal(await escrow.resolver(), dr.target);
  assert.equal(await dr.escrow(), escrow.target);
  console.log('BINDINGS_VERIFIED=true');
  console.log('MOCK_USDC_ADDRESS=' + token.target);
  console.log('ESCROW_ADDRESS=' + escrow.target);
  console.log('DISPUTE_RESOLUTION_ADDRESS=' + dr.target);
  console.log('DEPLOYER_BALANCE_AFTER_ETH=' + ethers.formatEther(await ethers.provider.getBalance(deployer.address)));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
