// =========================================================================
// Blockchain-Based Large Data Cooperation Between Companies — DApp Frontend
// =========================================================================

const DAPP_CONFIG = window.DAPP_CONFIG || {
  contractAddress: "",
  chainId: 31337,
  chainIdHex: "0x7a69",
  networkName: "Hardhat Localhost",
  rpcUrl: "http://127.0.0.1:8545",
  defaultCompanyA: "",
  defaultCompanyB: "",
  contractABI: [
    "function getData(string key) view returns (string)",
    "function setData(string key, string value)",
    "function setDocumentHash(string documentName, string hash)",
    "function getDocumentHash(string documentName) view returns (string)",
    "function getDocumentOwner(string documentName) view returns (address)",
    "function grantAccess(string documentName, address company)",
    "function revokeAccess(string documentName, address company)",
    "function checkAccess(string documentName, address company) view returns (bool)",
  ],
};

// Automatically point to the server serving this page (works on localhost AND Wi-Fi/LAN/Tailscale)
const BACKEND_URL =
  window.location.protocol.startsWith("http") && window.location.port === "5000"
    ? window.location.origin
    : `http://${window.location.hostname || "localhost"}:5000`;

// Automatically point MetaMask's Hardhat RPC to Laptop A's IP when opened from Laptop B
const ACTIVE_RPC_URL =
  window.location.hostname &&
  window.location.hostname !== "localhost" &&
  window.location.hostname !== "127.0.0.1"
    ? `http://${window.location.hostname}:8545`
    : DAPP_CONFIG.rpcUrl || "http://127.0.0.1:8545";

let provider = null;
let signer = null;
let contract = null;
let connectedAddress = "";
let selectedDocumentHash = "";
let selectedDocumentFileName = "";
let ethereumListenersAttached = false;

// =========================================================================
// UI HELPERS
// =========================================================================

function setOutput(id, text, variant = "") {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.className = variant ? `output-box ${variant}` : "output-box";
}

function setBadge(id, text, variant) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.className = `badge ${variant}`;
}

function showBanner(text, showSwitchBtn = false) {
  const banner = document.getElementById("global-warning");
  const msg = document.getElementById("global-warning-text");
  const btn = document.getElementById("banner-fix-network-btn");
  if (!banner || !msg) return;
  msg.textContent = text;
  banner.classList.add("show");
  if (btn) btn.style.display = showSwitchBtn ? "inline-block" : "none";
}

function hideBanner() {
  const banner = document.getElementById("global-warning");
  if (banner) banner.classList.remove("show");
}

function shortAddr(addr) {
  if (!addr || addr.length < 12) return addr || "-";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso || "-";
  }
}

function setBusy(btnId, busy, busyText) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  if (busy) {
    if (!btn.dataset.origText) btn.dataset.origText = btn.textContent;
    btn.disabled = true;
    if (busyText) btn.textContent = busyText;
  } else {
    btn.disabled = false;
    if (btn.dataset.origText) btn.textContent = btn.dataset.origText;
  }
}

function explainError(error) {
  if (!error) return "Unknown error.";
  if (error.code === "ACTION_REJECTED" || error.code === 4001) {
    return "Transaction rejected in MetaMask.";
  }
  if (error.reason) return error.reason;
  if (error.shortMessage) return error.shortMessage;
  if (error.info && error.info.error && error.info.error.message) {
    return error.info.error.message;
  }
  return error.message || String(error);
}

// =========================================================================
// SHA-256 HASHING (Web Crypto API + Pure-JS fallback for plain HTTP on LAN)
// =========================================================================

function sha256Fallback(buffer) {
  const bytes = new Uint8Array(buffer);
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const rotr = (n, x) => (x >>> n) | (x << (32 - n));

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = view.getUint32(i + t * 4, false);
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3);
      const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, "0"))
    .join("");
}

async function computeSha256Hex(file) {
  const arrayBuffer = await file.arrayBuffer();
  if (window.crypto && window.crypto.subtle && typeof window.crypto.subtle.digest === "function") {
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", arrayBuffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return sha256Fallback(arrayBuffer);
}

// =========================================================================
// BACKEND HELPERS (Health, Upload, Docs, Access History)
// =========================================================================

async function logAccessHistory({ company, documentName, action, result, walletAddress, txHash }) {
  try {
    await fetch(`${BACKEND_URL}/access-history`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company: company || "-",
        documentName: documentName || "-",
        action,
        result,
        walletAddress: walletAddress || connectedAddress || "-",
        txHash: txHash || "",
      }),
    });
    await loadAccessHistory();
  } catch (err) {
    console.warn("Could not save access history:", err.message);
  }
}

async function checkBackendHealth() {
  document.getElementById("backend-url-display").textContent = BACKEND_URL;
  try {
    const res = await fetch(`${BACKEND_URL}/health`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    setBadge("backend-badge", "Online", "badge-ok");
    document.getElementById("backend-stats").textContent =
      `${data.documentsCount} file(s) stored • ${data.historyCount} audit log(s)`;
  } catch (err) {
    setBadge("backend-badge", "Offline", "badge-err");
    document.getElementById("backend-stats").textContent =
      "Start backend server (node backend/server.js)";
  }
}

async function loadDocumentsList() {
  const tbody = document.getElementById("documents-table-body");
  const datalist = document.getElementById("documents-datalist");
  try {
    const res = await fetch(`${BACKEND_URL}/documents`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const docs = await res.json();

    // Populate autocomplete datalist with unique document names
    const uniqueNames = [...new Set(docs.map((d) => d.originalName))];
    datalist.innerHTML = "";
    uniqueNames.forEach((name) => {
      const opt = document.createElement("option");
      opt.value = name;
      datalist.appendChild(opt);
    });

    if (docs.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-row">No documents uploaded yet.</td></tr>';
      return;
    }

    tbody.innerHTML = "";
    docs.slice(0, 20).forEach((doc) => {
      const tr = document.createElement("tr");

      const tdName = document.createElement("td");
      tdName.textContent = doc.originalName;

      const tdSize = document.createElement("td");
      tdSize.textContent = formatBytes(doc.size);

      const tdDate = document.createElement("td");
      tdDate.textContent = formatDate(doc.uploadDate);

      const tdHash = document.createElement("td");
      tdHash.className = "mono";
      tdHash.textContent = doc.sha256 ? `${doc.sha256.slice(0, 14)}...` : "—";
      if (doc.sha256) tdHash.title = doc.sha256;

      const tdAction = document.createElement("td");
      const useBtn = document.createElement("button");
      useBtn.className = "btn-outline btn-sm";
      useBtn.textContent = "Use";
      useBtn.addEventListener("click", () => {
        document.getElementById("document-name").value = doc.originalName;
        setOutput(
          "access-status",
          `Selected "${doc.originalName}" for access control or download.`,
          "info"
        );
      });
      tdAction.appendChild(useBtn);

      tr.append(tdName, tdSize, tdDate, tdHash, tdAction);
      tbody.appendChild(tr);
    });
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-row">Backend server unreachable.</td></tr>';
  }
}

async function loadAccessHistory() {
  const tbody = document.getElementById("history-table-body");
  try {
    const res = await fetch(`${BACKEND_URL}/access-history`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const entries = await res.json();

    if (entries.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-row">No access activity recorded yet.</td></tr>';
      return;
    }

    tbody.innerHTML = "";
    entries.slice(0, 30).forEach((entry) => {
      const tr = document.createElement("tr");

      const tdTime = document.createElement("td");
      tdTime.textContent = formatDate(entry.timestamp);

      const tdComp = document.createElement("td");
      tdComp.textContent = entry.company || "-";

      const tdDoc = document.createElement("td");
      tdDoc.textContent = entry.documentName || "-";

      const tdAction = document.createElement("td");
      tdAction.textContent = entry.action || "-";

      const tdResult = document.createElement("td");
      const resBadge = document.createElement("span");
      const rText = String(entry.result || "-");
      const rLower = rText.toLowerCase();
      resBadge.className =
        "badge " +
        (rLower.includes("deny") || rLower.includes("denied") || rLower.includes("fail") || rLower.includes("mismatch") || rLower.includes("revoked")
          ? "badge-err"
          : rLower.includes("grant") || rLower.includes("verified") || rLower.includes("success") || rLower.includes("allowed") || rLower.includes("uploaded") || rLower.includes("stored") || rLower.includes("downloaded")
            ? "badge-ok"
            : "badge-info");
      resBadge.textContent = rText;
      tdResult.appendChild(resBadge);

      const tdWallet = document.createElement("td");
      tdWallet.className = "mono";
      tdWallet.textContent = shortAddr(entry.walletAddress);
      tdWallet.title = entry.walletAddress || "";

      const tdTx = document.createElement("td");
      tdTx.className = "mono";
      tdTx.textContent = entry.txHash ? shortAddr(entry.txHash) : "—";
      if (entry.txHash) tdTx.title = entry.txHash;

      tr.append(tdTime, tdComp, tdDoc, tdAction, tdResult, tdWallet, tdTx);
      tbody.appendChild(tr);
    });
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-row">Backend server unreachable.</td></tr>';
  }
}

// =========================================================================
// METAMASK & NETWORK MANAGEMENT
// =========================================================================

async function switchToHardhatNetwork() {
  if (!window.ethereum) {
    showBanner("MetaMask is not installed in this browser.");
    return;
  }
  const chainIdHex = DAPP_CONFIG.chainIdHex || "0x7a69";
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: chainIdHex }],
    });
  } catch (switchErr) {
    if (switchErr.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: chainIdHex,
            chainName: DAPP_CONFIG.networkName || "Hardhat Localhost",
            rpcUrls: [ACTIVE_RPC_URL],
            nativeCurrency: { name: "Test ETH", symbol: "ETH", decimals: 18 },
          },
        ],
      });
    } else {
      showBanner(`Could not switch network: ${explainError(switchErr)}`, true);
      return;
    }
  }
  await syncWalletState(false);
}

function attachEthereumListeners() {
  if (!window.ethereum || ethereumListenersAttached) return;
  ethereumListenersAttached = true;

  window.ethereum.on("accountsChanged", async (accounts) => {
    if (!accounts || accounts.length === 0) {
      signer = null;
      contract = null;
      connectedAddress = "";
      setBadge("wallet-badge", "Disconnected", "badge-warn");
      document.getElementById("wallet-status").textContent = "Not connected";
      document.getElementById("wallet-balance").textContent = "Reconnect MetaMask to continue";
      return;
    }
    await syncWalletState(false);
  });

  window.ethereum.on("chainChanged", async () => {
    await syncWalletState(false);
  });
}

async function syncWalletState(requestPrompt = false) {
  if (!window.ethereum) {
    setBadge("wallet-badge", "Missing", "badge-err");
    document.getElementById("wallet-status").textContent = "MetaMask not detected";
    document.getElementById("wallet-balance").textContent = "Install MetaMask browser extension";
    showBanner("MetaMask is not installed. Install the MetaMask extension to sign blockchain transactions.");
    return false;
  }

  if (typeof window.ethers === "undefined") {
    showBanner("Ethers.js failed to load. Check backend server is running.");
    return false;
  }

  attachEthereumListeners();

  try {
    const accounts = await window.ethereum.request({
      method: requestPrompt ? "eth_requestAccounts" : "eth_accounts",
    });

    if (!accounts || accounts.length === 0) {
      return false;
    }

    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner(accounts[0]);
    connectedAddress = await signer.getAddress();

    const network = await provider.getNetwork();
    const chainId = Number(network.chainId);
    const balanceWei = await provider.getBalance(connectedAddress);
    const balanceEth = Number(ethers.formatEther(balanceWei)).toFixed(4);

    setBadge("wallet-badge", "Connected", "badge-ok");
    document.getElementById("wallet-status").textContent = connectedAddress;
    document.getElementById("wallet-balance").textContent = `Balance: ${balanceEth} ETH`;
    document.getElementById("connect-wallet-btn").textContent = `Connected: ${shortAddr(connectedAddress)}`;

    const expectedChain = Number(DAPP_CONFIG.chainId || 31337);
    const switchBtn = document.getElementById("switch-network-btn");

    if (chainId !== expectedChain) {
      setBadge("chain-badge", `Wrong Chain: ${chainId}`, "badge-err");
      document.getElementById("contract-status").textContent = `Expected Chain ID ${expectedChain}`;
      if (switchBtn) switchBtn.style.display = "inline-block";
      showBanner(
        `MetaMask is connected to Chain ID ${chainId}. Switch to Hardhat Localhost (Chain ID ${expectedChain}) to interact with DataRegistry.`,
        true
      );
      contract = null;
      return false;
    }

    if (switchBtn) switchBtn.style.display = "none";
    setBadge("chain-badge", `Chain ${chainId}`, "badge-ok");

    if (!DAPP_CONFIG.contractAddress) {
      document.getElementById("contract-status").textContent = "Contract not deployed yet (missing config.js)";
      showBanner("No deployed contract address found. Run deploy script first.");
      return false;
    }

    const code = await provider.getCode(DAPP_CONFIG.contractAddress);
    if (!code || code === "0x") {
      document.getElementById("contract-status").textContent =
        "No contract code found at address — redeploy after restarting Hardhat!";
      showBanner(
        `No contract found at ${DAPP_CONFIG.contractAddress} on Chain ${chainId}. If you restarted Hardhat, run: npx hardhat run scripts/deploy.js --network localhost`
      );
      contract = null;
      return false;
    }

    contract = new ethers.Contract(
      DAPP_CONFIG.contractAddress,
      DAPP_CONFIG.contractABI,
      signer
    );

    document.getElementById("contract-status").textContent = "Contract verified on-chain";
    hideBanner();

    // Update target wallet field if user chose Company A preset
    if (document.getElementById("company-select").value === "Company A") {
      document.getElementById("target-wallet-address").value = connectedAddress;
    }

    return true;
  } catch (err) {
    console.error("Wallet sync error:", err);
    setBadge("wallet-badge", "Error", "badge-err");
    showBanner(`Wallet error: ${explainError(err)}`);
    return false;
  }
}

async function connectWallet() {
  const ok = await syncWalletState(true);
  if (ok) {
    setOutput(
      "result",
      `MetaMask connected: ${connectedAddress}\nActive Contract: ${DAPP_CONFIG.contractAddress}`,
      "success"
    );
  }
}

async function ensureContract() {
  if (!contract) {
    const ok = await syncWalletState(true);
    if (!ok || !contract) {
      throw new Error(
        "Connect MetaMask to Hardhat Localhost (Chain ID 31337) and ensure DataRegistry is deployed."
      );
    }
  }
}

// =========================================================================
// TARGET WALLET PRESET HELPER
// =========================================================================

function syncTargetWalletPreset() {
  const preset = document.getElementById("company-select").value;
  const input = document.getElementById("target-wallet-address");
  const hint = document.getElementById("target-wallet-hint");

  if (preset === "Company B") {
    input.value = DAPP_CONFIG.defaultCompanyB || "";
    hint.textContent = "Pre-filled with Hardhat Account #1 (Company B). Replace with any imported MetaMask wallet if needed.";
  } else if (preset === "Company A") {
    input.value = connectedAddress || DAPP_CONFIG.defaultCompanyA || "";
    hint.textContent = "Using Company A (connected wallet / Hardhat Account #0).";
  } else {
    input.value = "";
    hint.textContent = "Enter any valid Ethereum wallet address (0x...).";
  }
}

function getTargetCompanyAndAddress() {
  const company = document.getElementById("company-select").value;
  const addr = document.getElementById("target-wallet-address").value.trim();
  if (!addr || !ethers.isAddress(addr)) {
    throw new Error("Please enter a valid target Ethereum wallet address (0x...).");
  }
  return { company, address: addr };
}

// =========================================================================
// STEP 1: DOCUMENT HASH, UPLOAD, STORE ON BLOCKCHAIN, VERIFY
// =========================================================================

async function onFileSelected() {
  const fileInput = document.getElementById("file-input");
  const file = fileInput.files[0];
  const meta = document.getElementById("selected-file-meta");
  const hashBox = document.getElementById("hash-display");

  selectedDocumentHash = "";
  selectedDocumentFileName = "";

  if (!file) {
    meta.textContent = "No file selected yet.";
    hashBox.classList.remove("show");
    hashBox.textContent = "";
    return;
  }

  selectedDocumentFileName = file.name;
  meta.textContent = `Selected: ${file.name} (${formatBytes(file.size)})`;
  document.getElementById("document-name").value = file.name;

  await hashFile();
}

async function hashFile() {
  const file = document.getElementById("file-input").files[0];
  const hashBox = document.getElementById("hash-display");

  if (!file) {
    setOutput("file-result", "Please select a document first.", "warn");
    return "";
  }

  try {
    setBusy("hash-file-btn", true, "Hashing...");
    const hash = await computeSha256Hex(file);
    selectedDocumentHash = hash;
    selectedDocumentFileName = file.name;

    hashBox.textContent = `SHA-256 Digest: ${hash}`;
    hashBox.classList.add("show");

    setOutput(
      "file-result",
      `SHA-256 hash calculated successfully.\n\nFile: ${file.name}\nSize: ${formatBytes(file.size)}\nSHA-256: ${hash}`,
      "info"
    );
    return hash;
  } catch (err) {
    console.error(err);
    setOutput("file-result", `Error calculating hash:\n${explainError(err)}`, "error");
    return "";
  } finally {
    setBusy("hash-file-btn", false);
  }
}

async function uploadDocument() {
  const file = document.getElementById("file-input").files[0];
  if (!file) {
    setOutput("file-result", "Please select a document first.", "warn");
    return;
  }

  try {
    setBusy("upload-document-btn", true, "Uploading...");
    setOutput("file-result", "Uploading document to off-chain shared storage...", "info");

    const formData = new FormData();
    formData.append("document", file);

    const response = await fetch(`${BACKEND_URL}/upload`, {
      method: "POST",
      body: formData,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || `Upload failed (HTTP ${response.status})`);
    }

    document.getElementById("document-name").value = data.file.originalName;
    if (data.file.sha256) {
      selectedDocumentHash = data.file.sha256;
      selectedDocumentFileName = data.file.originalName;
      const hashBox = document.getElementById("hash-display");
      hashBox.textContent = `SHA-256 Digest: ${data.file.sha256}`;
      hashBox.classList.add("show");
    }

    setOutput(
      "file-result",
      `DOCUMENT UPLOADED TO OFF-CHAIN STORAGE\n\n` +
        `Original Name: ${data.file.originalName}\n` +
        `Stored File ID: ${data.file.storedName}\n` +
        `Size: ${formatBytes(data.file.size)}\n` +
        `SHA-256: ${data.file.sha256}`,
      "success"
    );

    await logAccessHistory({
      company: "Company A",
      documentName: data.file.originalName,
      action: "UPLOAD",
      result: "UPLOADED",
      walletAddress: connectedAddress || "-",
    });
    await loadDocumentsList();
    await checkBackendHealth();
  } catch (err) {
    console.error(err);
    setOutput("file-result", `Upload failed:\n${explainError(err)}`, "error");
  } finally {
    setBusy("upload-document-btn", false);
  }
}

async function storeHashOnBlockchain() {
  const file = document.getElementById("file-input").files[0];
  if (!file) {
    setOutput("file-result", "Please select a document first.", "warn");
    return;
  }

  try {
    setBusy("store-hash-btn", true, "Confirm in MetaMask...");
    await ensureContract();

    // Always recompute if file changed
    const hash =
      selectedDocumentHash && selectedDocumentFileName === file.name
        ? selectedDocumentHash
        : await computeSha256Hex(file);

    selectedDocumentHash = hash;
    selectedDocumentFileName = file.name;

    setOutput("file-result", "Sending hash to DataRegistry contract...\nPlease confirm in MetaMask.", "info");

    const tx = await contract.setDocumentHash(file.name, hash);
    setOutput("file-result", `Transaction sent (${shortAddr(tx.hash)}).\nWaiting for confirmation...`, "info");
    const receipt = await tx.wait();

    document.getElementById("document-name").value = file.name;

    setOutput(
      "file-result",
      `DOCUMENT HASH STORED ON BLOCKCHAIN\n\n` +
        `Document: ${file.name}\n` +
        `Owner Wallet: ${connectedAddress}\n` +
        `Block #: ${receipt.blockNumber}\n` +
        `Tx Hash: ${tx.hash}\n` +
        `SHA-256: ${hash}`,
      "success"
    );

    await logAccessHistory({
      company: "Company A",
      documentName: file.name,
      action: "STORE_HASH",
      result: "STORED",
      walletAddress: connectedAddress,
      txHash: tx.hash,
    });
    await syncWalletState(false);
  } catch (err) {
    console.error(err);
    setOutput("file-result", `Error storing hash:\n${explainError(err)}`, "error");
  } finally {
    setBusy("store-hash-btn", false);
  }
}

async function verifyDocumentHash() {
  const file = document.getElementById("file-input").files[0];
  if (!file) {
    setOutput("file-result", "Please select the document file you want to verify.", "warn");
    return;
  }

  try {
    setBusy("verify-document-btn", true, "Verifying...");
    await ensureContract();

    const docNameKey = document.getElementById("document-name").value.trim() || file.name;
    const currentHash = await computeSha256Hex(file);
    const blockchainHash = await contract.getDocumentHash(docNameKey);
    const owner = await contract.getDocumentOwner(docNameKey);

    if (!blockchainHash) {
      setOutput(
        "file-result",
        `NO ON-CHAIN HASH FOUND\n\nNo SHA-256 hash is registered on the blockchain for "${docNameKey}".\nRegister the hash first in Step 1.3.`,
        "warn"
      );
      return;
    }

    const matched = currentHash.toLowerCase() === blockchainHash.toLowerCase();

    if (matched) {
      setOutput(
        "file-result",
        `DOCUMENT VERIFIED — AUTHENTIC (NO TAMPERING DETECTED)\n\n` +
          `Document Key: ${docNameKey}\n` +
          `Selected File: ${file.name}\n` +
          `Owner Wallet: ${owner}\n\n` +
          `Local SHA-256:      ${currentHash}\n` +
          `Blockchain SHA-256: ${blockchainHash}`,
        "success"
      );
    } else {
      setOutput(
        "file-result",
        `INTEGRITY FAILURE — HASH MISMATCH (POSSIBLE TAMPERING!)\n\n` +
          `Document Key: ${docNameKey}\n` +
          `Selected File: ${file.name}\n` +
          `Owner Wallet: ${owner}\n\n` +
          `Local SHA-256:      ${currentHash}\n` +
          `Blockchain SHA-256: ${blockchainHash}`,
        "error"
      );
    }

    await logAccessHistory({
      company: connectedAddress === owner ? "Company A" : "Company B",
      documentName: docNameKey,
      action: "VERIFY_HASH",
      result: matched ? "VERIFIED" : "MISMATCH",
      walletAddress: connectedAddress,
    });
  } catch (err) {
    console.error(err);
    setOutput("file-result", `Error verifying document:\n${explainError(err)}`, "error");
  } finally {
    setBusy("verify-document-btn", false);
  }
}

// =========================================================================
// STEP 2: ACCESS CONTROL (GRANT, REVOKE, CHECK, DOWNLOAD)
// =========================================================================

async function grantAccess() {
  const documentName = document.getElementById("document-name").value.trim();
  if (!documentName) {
    setOutput("access-status", "Please enter a document name.", "warn");
    return;
  }

  try {
    setBusy("grant-access-btn", true, "Granting...");
    await ensureContract();
    const { company, address } = getTargetCompanyAndAddress();

    setOutput("access-status", `Granting access to ${company} (${shortAddr(address)})...\nConfirm in MetaMask.`, "info");
    const tx = await contract.grantAccess(documentName, address);
    const receipt = await tx.wait();

    setOutput(
      "access-status",
      `ACCESS GRANTED\n\n` +
        `Document: ${documentName}\n` +
        `Company: ${company}\n` +
        `Wallet: ${address}\n` +
        `Block #: ${receipt.blockNumber}\n` +
        `Tx Hash: ${tx.hash}`,
      "success"
    );

    await logAccessHistory({
      company,
      documentName,
      action: "GRANT_ACCESS",
      result: "GRANTED",
      walletAddress: address,
      txHash: tx.hash,
    });
    await syncWalletState(false);
  } catch (err) {
    console.error(err);
    setOutput("access-status", `Error granting access:\n${explainError(err)}`, "error");
  } finally {
    setBusy("grant-access-btn", false);
  }
}

async function revokeAccess() {
  const documentName = document.getElementById("document-name").value.trim();
  if (!documentName) {
    setOutput("access-status", "Please enter a document name.", "warn");
    return;
  }

  try {
    setBusy("revoke-access-btn", true, "Revoking...");
    await ensureContract();
    const { company, address } = getTargetCompanyAndAddress();

    setOutput("access-status", `Revoking access for ${company} (${shortAddr(address)})...\nConfirm in MetaMask.`, "info");
    const tx = await contract.revokeAccess(documentName, address);
    const receipt = await tx.wait();

    setOutput(
      "access-status",
      `ACCESS REVOKED\n\n` +
        `Document: ${documentName}\n` +
        `Company: ${company}\n` +
        `Wallet: ${address}\n` +
        `Block #: ${receipt.blockNumber}\n` +
        `Tx Hash: ${tx.hash}`,
      "warn"
    );

    await logAccessHistory({
      company,
      documentName,
      action: "REVOKE_ACCESS",
      result: "REVOKED",
      walletAddress: address,
      txHash: tx.hash,
    });
    await syncWalletState(false);
  } catch (err) {
    console.error(err);
    setOutput("access-status", `Error revoking access:\n${explainError(err)}`, "error");
  } finally {
    setBusy("revoke-access-btn", false);
  }
}

async function checkAccess() {
  const documentName = document.getElementById("document-name").value.trim();
  if (!documentName) {
    setOutput("access-status", "Please enter a document name.", "warn");
    return;
  }

  try {
    setBusy("check-access-btn", true, "Checking...");
    await ensureContract();
    const { company, address } = getTargetCompanyAndAddress();

    const hasAccess = await contract.checkAccess(documentName, address);
    const owner = await contract.getDocumentOwner(documentName);

    if (hasAccess) {
      setOutput(
        "access-status",
        `ACCESS ALLOWED\n\n` +
          `${company} HAS blockchain permission to access "${documentName}".\n` +
          `Checked Wallet: ${address}\n` +
          `Document Owner: ${owner}`,
        "success"
      );
    } else {
      setOutput(
        "access-status",
        `ACCESS DENIED\n\n` +
          `${company} DOES NOT have blockchain permission to access "${documentName}".\n` +
          `Checked Wallet: ${address}\n` +
          `Document Owner: ${owner === ethers.ZeroAddress ? "(Not registered yet)" : owner}`,
        "error"
      );
    }

    await logAccessHistory({
      company,
      documentName,
      action: "CHECK_ACCESS",
      result: hasAccess ? "ALLOWED" : "DENIED",
      walletAddress: address,
    });
  } catch (err) {
    console.error(err);
    setOutput("access-status", `Error checking access:\n${explainError(err)}`, "error");
  } finally {
    setBusy("check-access-btn", false);
  }
}

async function downloadDocument() {
  const documentName = document.getElementById("document-name").value.trim();
  if (!documentName) {
    setOutput("access-status", "Please enter a document name.", "warn");
    return;
  }

  try {
    setBusy("download-document-btn", true, "Checking...");
    await ensureContract();
    const { company, address } = getTargetCompanyAndAddress();

    setOutput("access-status", "Verifying blockchain access permission...", "info");
    const hasAccess = await contract.checkAccess(documentName, address);

    if (!hasAccess) {
      setOutput(
        "access-status",
        `DOWNLOAD DENIED\n\n${company} (${address}) does not have blockchain permission to download "${documentName}".`,
        "error"
      );
      await logAccessHistory({
        company,
        documentName,
        action: "DOWNLOAD",
        result: "DENIED",
        walletAddress: address,
      });
      return;
    }

    setOutput("access-status", "Permission verified! Fetching metadata from backend...", "info");
    const metaRes = await fetch(`${BACKEND_URL}/document/${encodeURIComponent(documentName)}`);
    if (!metaRes.ok) {
      throw new Error(`Document "${documentName}" was not found in off-chain shared storage.`);
    }
    const docInfo = await metaRes.json();

    const downloadEndpoint = `${BACKEND_URL}/download/${encodeURIComponent(docInfo.storedName)}`;
    const fileRes = await fetch(downloadEndpoint);
    if (!fileRes.ok) {
      throw new Error("Could not retrieve stored file from backend.");
    }

    const blob = await fileRes.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = docInfo.originalName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setOutput(
      "access-status",
      `DOWNLOAD SUCCESSFUL\n\n` +
        `Company: ${company}\n` +
        `Downloaded: ${docInfo.originalName} (${formatBytes(docInfo.size)})\n` +
        `Tip: Re-select this downloaded file in Step 1 and click "Verify Document Integrity" to confirm its SHA-256 matches the blockchain!`,
      "success"
    );

    await logAccessHistory({
      company,
      documentName: docInfo.originalName,
      action: "DOWNLOAD",
      result: "DOWNLOADED",
      walletAddress: address,
    });
  } catch (err) {
    console.error(err);
    setOutput("access-status", `Download failed:\n${explainError(err)}`, "error");
  } finally {
    setBusy("download-document-btn", false);
  }
}

// =========================================================================
// STEP 5: BASIC KEY-VALUE REGISTRY (setData / getData)
// =========================================================================

async function storeData() {
  const key = document.getElementById("data-key").value.trim();
  const value = document.getElementById("data-value").value.trim();
  if (!key || !value) {
    setOutput("result", "Please enter both a key and a value.", "warn");
    return;
  }

  try {
    setBusy("store-data-btn", true, "Storing...");
    await ensureContract();

    setOutput("result", "Sending setData() transaction...\nPlease confirm in MetaMask.", "info");
    const tx = await contract.setData(key, value);
    const receipt = await tx.wait();

    setOutput(
      "result",
      `DATA STORED SUCCESSFULLY ON BLOCKCHAIN\n\n` +
        `Key: ${key}\nValue: ${value}\nBlock #: ${receipt.blockNumber}\nTx Hash: ${tx.hash}`,
      "success"
    );

    await logAccessHistory({
      company: "Company A",
      documentName: `KV:${key}`,
      action: "SET_DATA",
      result: "STORED",
      walletAddress: connectedAddress,
      txHash: tx.hash,
    });
    await syncWalletState(false);
  } catch (err) {
    console.error(err);
    setOutput("result", `Error storing data:\n${explainError(err)}`, "error");
  } finally {
    setBusy("store-data-btn", false);
  }
}

async function getData() {
  const key = document.getElementById("get-key").value.trim();
  if (!key) {
    setOutput("result", "Please enter a key to retrieve.", "warn");
    return;
  }

  try {
    setBusy("get-data-btn", true, "Fetching...");
    await ensureContract();

    const value = await contract.getData(key);
    if (!value) {
      setOutput("result", `Key "${key}" has no value stored on the blockchain yet.`, "warn");
      return;
    }

    setOutput(
      "result",
      `RETRIEVED DATA FROM BLOCKCHAIN\n\nKey: ${key}\nValue: ${value}`,
      "success"
    );
  } catch (err) {
    console.error(err);
    setOutput("result", `Error retrieving data:\n${explainError(err)}`, "error");
  } finally {
    setBusy("get-data-btn", false);
  }
}

// =========================================================================
// INITIALIZATION
// =========================================================================

document.addEventListener("DOMContentLoaded", async () => {
  document.getElementById("contract-address-display").textContent =
    DAPP_CONFIG.contractAddress || "Not deployed yet";

  // Wire up controls
  document.getElementById("connect-wallet-btn").addEventListener("click", connectWallet);
  document.getElementById("switch-network-btn").addEventListener("click", switchToHardhatNetwork);
  document.getElementById("banner-fix-network-btn").addEventListener("click", switchToHardhatNetwork);

  document.getElementById("file-input").addEventListener("change", onFileSelected);
  document.getElementById("hash-file-btn").addEventListener("click", hashFile);
  document.getElementById("upload-document-btn").addEventListener("click", uploadDocument);
  document.getElementById("store-hash-btn").addEventListener("click", storeHashOnBlockchain);
  document.getElementById("verify-document-btn").addEventListener("click", verifyDocumentHash);

  document.getElementById("company-select").addEventListener("change", syncTargetWalletPreset);
  document.getElementById("grant-access-btn").addEventListener("click", grantAccess);
  document.getElementById("revoke-access-btn").addEventListener("click", revokeAccess);
  document.getElementById("check-access-btn").addEventListener("click", checkAccess);
  document.getElementById("download-document-btn").addEventListener("click", downloadDocument);

  document.getElementById("store-data-btn").addEventListener("click", storeData);
  document.getElementById("get-data-btn").addEventListener("click", getData);

  document.getElementById("refresh-docs-btn").addEventListener("click", loadDocumentsList);
  document.getElementById("refresh-history-btn").addEventListener("click", loadAccessHistory);

  // Set default Company B wallet preset
  syncTargetWalletPreset();

  // Initial checks
  await checkBackendHealth();
  await loadDocumentsList();
  await loadAccessHistory();
  await syncWalletState(false);
});
