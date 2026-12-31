// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title DataRegistry
 * @notice Decentralized registry for inter-company data cooperation.
 *         Stores lightweight key-value records, SHA-256 document digests,
 *         and per-document access permissions on-chain while keeping large
 *         data files off-chain.
 */
contract DataRegistry {
    // General key-value storage (CompanyA -> value)
    mapping(string => string) private data;

    // Document name => SHA-256 hex digest
    mapping(string => string) private documentHashes;

    // Document name => owner wallet address (Company A)
    mapping(string => address) private documentOwners;

    // Document name => company wallet address => allowed
    mapping(string => mapping(address => bool)) private accessPermissions;

    // Audit events for transparency & traceability
    event DataStored(bytes32 indexed keyHash, string key, string value, address indexed sender, uint256 timestamp);
    event DocumentHashStored(bytes32 indexed docKeyHash, string documentName, string hashValue, address indexed owner, uint256 timestamp);
    event AccessGranted(bytes32 indexed docKeyHash, string documentName, address indexed company, address indexed grantedBy, uint256 timestamp);
    event AccessRevoked(bytes32 indexed docKeyHash, string documentName, address indexed company, address indexed revokedBy, uint256 timestamp);

    // ============================================
    // KEY-VALUE DATA FUNCTIONS
    // ============================================

    function setData(string memory key, string memory value) public {
        data[key] = value;
        emit DataStored(keccak256(bytes(key)), key, value, msg.sender, block.timestamp);
    }

    function getData(string memory key) public view returns (string memory) {
        return data[key];
    }

    // ============================================
    // DOCUMENT HASH & OWNERSHIP FUNCTIONS
    // ============================================

    function setDocumentHash(string memory documentName, string memory hash) public {
        require(bytes(documentName).length > 0, "Document name is required");
        require(bytes(hash).length > 0, "Document hash is required");

        address currentOwner = documentOwners[documentName];
        require(
            currentOwner == address(0) || currentOwner == msg.sender,
            "Only the document owner can update its hash"
        );

        if (currentOwner == address(0)) {
            documentOwners[documentName] = msg.sender;
            accessPermissions[documentName][msg.sender] = true;
        }

        documentHashes[documentName] = hash;
        emit DocumentHashStored(keccak256(bytes(documentName)), documentName, hash, msg.sender, block.timestamp);
    }

    function getDocumentHash(string memory documentName) public view returns (string memory) {
        return documentHashes[documentName];
    }

    function getDocumentOwner(string memory documentName) public view returns (address) {
        return documentOwners[documentName];
    }

    // ============================================
    // BLOCKCHAIN ACCESS PERMISSION FUNCTIONS
    // ============================================

    function grantAccess(string memory documentName, address company) public {
        require(bytes(documentName).length > 0, "Document name is required");
        require(company != address(0), "Invalid company wallet address");

        address currentOwner = documentOwners[documentName];
        require(
            currentOwner == address(0) || currentOwner == msg.sender,
            "Only the document owner can grant access"
        );

        if (currentOwner == address(0)) {
            documentOwners[documentName] = msg.sender;
            accessPermissions[documentName][msg.sender] = true;
        }

        accessPermissions[documentName][company] = true;
        emit AccessGranted(keccak256(bytes(documentName)), documentName, company, msg.sender, block.timestamp);
    }

    function revokeAccess(string memory documentName, address company) public {
        require(bytes(documentName).length > 0, "Document name is required");
        require(company != address(0), "Invalid company wallet address");

        address currentOwner = documentOwners[documentName];
        require(currentOwner != address(0), "Document not registered yet");
        require(currentOwner == msg.sender, "Only the document owner can revoke access");

        accessPermissions[documentName][company] = false;
        emit AccessRevoked(keccak256(bytes(documentName)), documentName, company, msg.sender, block.timestamp);
    }

    function checkAccess(string memory documentName, address company) public view returns (bool) {
        return accessPermissions[documentName][company];
    }
}
