# Blockchain-Based Large Data Cooperation Between Companies

A hybrid blockchain and off-chain data cooperation platform enabling independent companies to share large documents securely with **on-chain SHA-256 integrity verification**, **owner-controlled wallet permissions**, and **auditable access history**.

> **Scope:** Enterprise inter-company data sharing and verification using Ethereum-compatible smart contracts (not an IoT or fog computing project).

---

## Architecture & Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Blockchain** | Hardhat v3 (Local Ethereum-compatible node, Chain ID `31337`, port `8545`) |
| **Smart Contract** | Solidity `^0.8.24` (`contracts/DataRegistry.sol`) |
| **Web3 & Wallet** | Ethers.js v6 (served locally offline) & MetaMask |
| **Off-Chain Backend** | Node.js, Express v5, Multer, CORS (port `5000`) |
| **Frontend** | HTML5, CSS3, JavaScript |
| **Integrity Verification** | SHA-256 (Web Crypto API with pure-JS fallback over plain HTTP) |
| **Cross-Network Demo** | Wi-Fi LAN / Tailscale (for connecting Company B across any Wi-Fi) |

---

## Key Features (Implemented)

- **Hybrid Storage:** Large files stay off-chain in `backend/uploads/` while only lightweight SHA-256 digests, document ownership, and access permissions are stored on-chain.
- **Smart Contract (`DataRegistry.sol`):**
  - `setDocumentHash()` / `getDocumentHash()` / `getDocumentOwner()`
  - Owner-only `grantAccess()` / `revokeAccess()` and read-only `checkAccess()`
  - Legacy key-value demo methods: `setData()` / `getData()`
  - Audit events: `DataStored`, `DocumentHashStored`, `AccessGranted`, `AccessRevoked`
- **Tamper Detection:** Re-hashes any downloaded document client-side and compares against the immutable blockchain digest (`AUTHENTIC` vs `HASH MISMATCH`).
- **Off-Chain API (`backend/server.js`):** Serves both the web UI and REST API (`/health`, `/upload`, `/documents`, `/document/:name`, `/download/:storedName`, `/access-history`).
- **Two-Laptop Cooperation:** Verified end-to-end across two separate laptops over Tailscale / Wi-Fi LAN.
- **Auto-Sync Deployment:** `scripts/deploy.js` deploys `DataRegistry` to `localhost` and automatically generates `frontend/config.js` with the latest contract address and ABI.

---

## Quick Start

### Prerequisites
- Node.js (v18+ / v24 tested)
- MetaMask browser extension

### 1. Install Dependencies
```powershell
npm install
cd backend
npm install
cd ..
```

### 2. One-Click Startup (Windows)
Double-click `start-demo.bat` or run:
```powershell
.\start-demo.ps1
```

### 3. Manual Startup
**Terminal 1 — Hardhat Local Blockchain:**
```powershell
npx hardhat node --hostname 0.0.0.0
```
**Terminal 2 — Compile, Deploy & Verify:**
```powershell
npx hardhat compile
npx hardhat run scripts/deploy.js --network localhost
npx hardhat run scripts/verify-demo.js --network localhost
```
**Terminal 3 — Express Backend & Web Frontend:**
```powershell
cd backend
node server.js
```
Open **`http://localhost:5000`** in your browser.

> **MetaMask Tip:** Connect to Chain ID `31337` (`http://127.0.0.1:8545`). If you restart Hardhat and encounter a nonce error, go to **MetaMask → Settings → Transactions → Delete activity and nonce data**.
>
> **Fund a Custom Wallet:**
> ```powershell
> $env:TARGET_WALLET="0xYourWalletAddress"; npx hardhat run scripts/fund.js --network localhost
> ```

---

## Two-Laptop Demo (Company A → Company B)
1. Allow inbound TCP ports `5000` and `8545` in Windows Firewall on Company A's laptop.
2. Connect both laptops on the same Wi-Fi/hotspot **or** via **Tailscale** (recommended across different Wi-Fi networks).
3. On Laptop B, open `http://<LaptopA-IP>:5000`, connect MetaMask, and switch to Chain ID `31337` pointing to `http://<LaptopA-IP>:8545`.
4. Company A uploads a file, registers its SHA-256 hash on-chain, and grants access to Company B's wallet address.
5. Company B checks access, downloads the file, and verifies its SHA-256 hash against the blockchain.

---

## Limitations & Future Enhancements
- Currently runs on a local Hardhat development chain (`31337`) with local Express storage and JSON metadata (`documents.json`, `access-history.json`).
- Planned enhancements:
  - Decentralized off-chain storage (**IPFS / Arweave**)
  - Client-side **AES-256 encryption** prior to upload
  - **MongoDB** integration for enterprise metadata indexing
  - Public testnet (**Sepolia**) or **Layer-2 rollup** deployment
  - Role-based / attribute-based access control (**RBAC / ABAC**)

---

## Project Team
**Course:** BCS786 — Major Project Phase 2  
**Institution:** Department of Computer Science and Engineering, Jyothy Institute of Technology, Bangalore (2026–2027)

- **Mukthinath Pradyumna BV**
- **Raghu**
- **Praveen Kumar M**
- **Project Guide:** Dr. Krishna Prasad
