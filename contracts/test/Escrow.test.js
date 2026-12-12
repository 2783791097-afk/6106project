const { expect } = require('chai');
const { ethers } = require('hardhat');

describe('Escrow and Dispute', function () {
  async function setup() {
    const [arbitrator, client, freelancer, other] = await ethers.getSigners();
    const Escrow = await ethers.getContractFactory('Escrow');
    const escrow = await Escrow.deploy();
    const Dispute = await ethers.getContractFactory('Dispute');
    const dispute = await Dispute.deploy(await escrow.getAddress(), arbitrator.address);
    await escrow.setDisputeContract(await dispute.getAddress());
    return { arbitrator, client, freelancer, other, escrow, dispute };
  }
  it('creates, submits and releases payment', async function () {
    const { client, freelancer, escrow } = await setup();
    const amount = ethers.parseEther('0.1');
    await escrow.connect(client).createOrder(freelancer.address, 'Build a website', { value: amount });
    await escrow.connect(freelancer).submitWork(1, 'ipfs://sample-work');
    await expect(escrow.connect(client).releasePayment(1)).to.changeEtherBalances([escrow, freelancer], [-amount, amount]);
    expect((await escrow.getOrder(1)).status).to.equal(3);
  });
  it('settles a dispute in favour of the client', async function () {
    const { arbitrator, client, freelancer, escrow, dispute } = await setup();
    const amount = ethers.parseEther('0.05');
    await escrow.connect(client).createOrder(freelancer.address, 'Design work', { value: amount });
    await escrow.connect(client).openDispute(1, 'Work not acceptable');
    await expect(dispute.connect(arbitrator).resolveDispute(1, false)).to.changeEtherBalances([escrow, client], [-amount, amount]);
    expect((await escrow.getOrder(1)).status).to.equal(4);
  });
  it('rejects payment release by a non-client', async function () {
    const { client, freelancer, other, escrow } = await setup();
    await escrow.connect(client).createOrder(freelancer.address, 'Task', { value: ethers.parseEther('0.01') });
    await escrow.connect(freelancer).submitWork(1, 'ipfs://work');
    await expect(escrow.connect(other).releasePayment(1)).to.be.revertedWith('Only client');
  });
});
