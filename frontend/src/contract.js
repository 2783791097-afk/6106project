import { ethers } from 'ethers';
export const escrowAbi = [
  'function createOrder(address freelancer,string description) payable returns (uint256)',
  'function submitWork(uint256 orderId,string workURI)',
  'function releasePayment(uint256 orderId)',
  'function openDispute(uint256 orderId,string reason)',
  'function getOrder(uint256 orderId) view returns (address,address,uint256,uint8,string,string)',
  'event OrderCreated(uint256 indexed orderId,address indexed client,address indexed freelancer,uint256 amount)'
];
export async function getEscrowContract() {
  if (!window.ethereum) throw new Error('MetaMask is not installed.');
  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  const address = import.meta.env.VITE_ESCROW_ADDRESS;
  if (!address || address === ethers.ZeroAddress) throw new Error('Set VITE_ESCROW_ADDRESS in frontend/.env.');
  return { provider, signer, contract: new ethers.Contract(address, escrowAbi, signer) };
}
