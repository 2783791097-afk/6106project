import { useState } from 'react';
import { ethers } from 'ethers';
import { getEscrowContract } from './contract.js';
const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
export default function App() {
  const [account, setAccount] = useState('');
  const [status, setStatus] = useState('Connect MetaMask to get started.');
  const [freelancer, setFreelancer] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('0.01');
  const [orderId, setOrderId] = useState('1');
  const [workURI, setWorkURI] = useState('');
  const [reason, setReason] = useState('');
  async function connect() {
    try { if (!window.ethereum) throw new Error('Install MetaMask first.'); const [a] = await window.ethereum.request({ method: 'eth_requestAccounts' }); setAccount(a); setStatus(`Connected: ${a}`); }
    catch (e) { setStatus(e.message); }
  }
  async function create(e) {
    e.preventDefault();
    try {
      const { contract, signer } = await getEscrowContract();
      const tx = await contract.createOrder(freelancer, description, { value: ethers.parseEther(amount) });
      setStatus('Transaction submitted. Waiting for confirmation...');
      const receipt = await tx.wait(); let id = '';
      for (const log of receipt.logs) { try { const parsed = contract.interface.parseLog(log); if (parsed?.name === 'OrderCreated') id = parsed.args.orderId.toString(); } catch {} }
      if (id) {
        setOrderId(id);
        try { await fetch(`${API}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, client: await signer.getAddress(), freelancer, description }) }); } catch {}
      }
      setStatus(`Order created${id ? ` — ID ${id}` : ''}.`);
    } catch (e) { setStatus(e.shortMessage || e.message); }
  }
  async function action(kind) {
    try {
      const { contract } = await getEscrowContract(); let tx;
      if (kind === 'submit') tx = await contract.submitWork(orderId, workURI);
      if (kind === 'release') tx = await contract.releasePayment(orderId);
      if (kind === 'dispute') tx = await contract.openDispute(orderId, reason);
      setStatus('Transaction submitted. Waiting for confirmation...'); await tx.wait(); setStatus(`${kind} completed.`);
    } catch (e) { setStatus(e.shortMessage || e.message); }
  }
  return <main className="wrap">
    <header><div><p className="eyebrow">SC6106 · BLOCKCHAIN FINANCIAL DAPP</p><h1>Freelance Escrow</h1><p className="muted">A transparent workflow for client–freelancer payments.</p></div><button onClick={connect}>{account ? `${account.slice(0,6)}…${account.slice(-4)}` : 'Connect MetaMask'}</button></header>
    <section className="status"><b>Application status</b><p>{status}</p></section>
    <section className="grid">
      <article className="card"><h2>Create an order</h2><form onSubmit={create}>
        <label>Freelancer wallet address<input value={freelancer} onChange={e=>setFreelancer(e.target.value)} placeholder="0x…" required /></label>
        <label>Work description<textarea value={description} onChange={e=>setDescription(e.target.value)} required /></label>
        <label>Deposit amount (ETH)<input type="number" min="0.000001" step="any" value={amount} onChange={e=>setAmount(e.target.value)} required /></label>
        <button type="submit">Create & deposit</button></form></article>
      <article className="card"><h2>Manage an order</h2>
        <label>Order ID<input value={orderId} onChange={e=>setOrderId(e.target.value)} /></label>
        <label>Work evidence URI<input value={workURI} onChange={e=>setWorkURI(e.target.value)} placeholder="ipfs://… or https://…" /></label>
        <button onClick={()=>action('submit')}>Submit work</button><button className="secondary" onClick={()=>action('release')}>Release payment</button>
        <hr/><label>Dispute reason<textarea value={reason} onChange={e=>setReason(e.target.value)} /></label><button className="danger" onClick={()=>action('dispute')}>Open dispute</button>
      </article>
    </section><footer>Coursework starter only · Use testnet funds only · Never share your seed phrase.</footer>
  </main>;
}
