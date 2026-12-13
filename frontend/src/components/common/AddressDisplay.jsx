import React, { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { shortenAddress } from '../../utils/format.js';
import { getExplorerAddressUrl } from '../../constants/networks.js';

export default function AddressDisplay({
  address,
  full = false,
  boxed = false,
  chainId = null,
  showExplorer = false,
  label = 'wallet address',
}) {
  const [copied, setCopied] = useState(false);

  if (!address) {
    return <span className="mono" style={{ color: 'var(--text-muted)' }}>—</span>;
  }

  const display = full ? address : shortenAddress(address);
  const explorerUrl = showExplorer && chainId ? getExplorerAddressUrl(chainId, address) : null;

  const handleCopy = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <span
      className={`address-chip ${boxed ? 'address-chip-boxed' : ''} ${full ? 'address-chip-full' : ''}`}
      title={address}
    >
      <span className={full ? 'wrap-anywhere' : ''}>{display}</span>
      <button
        type="button"
        className="copy-btn"
        onClick={handleCopy}
        aria-label={copied ? `Copied ${label}` : `Copy ${label}`}
        title={copied ? 'Copied' : `Copy ${address}`}
      >
        {copied ? <Check size={13} color="var(--success-solid)" /> : <Copy size={13} />}
      </button>
      {explorerUrl && (
        <a
          href={explorerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="copy-btn"
          aria-label={`View ${label} on block explorer`}
          title="View on block explorer"
        >
          <ExternalLink size={13} />
        </a>
      )}
    </span>
  );
}
