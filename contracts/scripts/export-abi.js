const { artifacts, ethers } = require('hardhat');
const fs = require('node:fs/promises');
const path = require('node:path');

const directory = path.join(__dirname, '..', 'abi');

async function writeJson(name, data) {
  await fs.writeFile(path.join(directory, name + '.json'), JSON.stringify(data, null, 2) + '\n');
}

async function main() {
  await fs.mkdir(directory, { recursive: true });
  const errors = {};
  for (const name of ['MockUSDC', 'Escrow', 'DisputeResolution']) {
    const { abi } = await artifacts.readArtifact(name);
    await writeJson(name, abi);
    errors[name] = abi.filter(entry => entry.type === 'error').map(entry => {
      const fragment = ethers.ErrorFragment.from(entry);
      return { name: fragment.name, signature: fragment.format('sighash'), selector: fragment.selector };
    });
    console.log(name + ': ' + abi.length + ' ABI entries, ' + errors[name].length + ' errors');
  }
  await writeJson('errors', errors);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
