// 1. Contract Configuration
const CONTRACT_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

// Paste your actual ABI array from: artifacts/contracts/DataRegistry.sol/DataRegistry.json
const CONTRACT_ABI = [
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "key",
          "type": "string"
        }
      ],
      "name": "getData",
      "outputs": [
        {
          "internalType": "string",
          "name": "",
          "type": "string"
        }
      ],
      "stateMutability": "view",
      "type": "function"
    },
    {
      "inputs": [
        {
          "internalType": "string",
          "name": "key",
          "type": "string"
        },
        {
          "internalType": "string",
          "name": "value",
          "type": "string"
        }
      ],
      "name": "setData",
      "outputs": [],
      "stateMutability": "nonpayable",
      "type": "function"
    }
  ];

let provider, signer, dataRegistryContract;

// 2. Wallet Connection Logic
async function connectWallet() {
  if (typeof window.ethereum !== "undefined") {
    try {
      // Request account access from MetaMask
      const accounts = await window.ethereum.request({ 
        method: "eth_requestAccounts" 
      });
      const userAddress = accounts[0];
      
      // Initialize Ethers Provider & Signer (Web3 connection)
      provider = new ethers.BrowserProvider(window.ethereum);
      signer = await provider.getSigner();
      
      // Instantiate the Smart Contract
      dataRegistryContract = new ethers.Contract(
        CONTRACT_ADDRESS, 
        CONTRACT_ABI, 
        signer
      );

      // Update the UI
      const statusElement = document.getElementById("wallet-status");
      if (statusElement) {
        statusElement.innerText = `Connected: ${userAddress.substring(0, 6)}...${userAddress.substring(38)}`;
      }
      
      console.log("Wallet connected successfully:", userAddress);
      console.log("Contract loaded:", dataRegistryContract);
    } catch (error) {
      console.error("Connection failed:", error);
    }
  } else {
    alert("Please install MetaMask to use this application!");
  }
}

// 3. Attach Event Listener to your Button
window.addEventListener("DOMContentLoaded", () => {
  const connectBtn = document.getElementById("connect-wallet-btn");
  if (connectBtn) {
    connectBtn.addEventListener("click", connectWallet);
  }
});