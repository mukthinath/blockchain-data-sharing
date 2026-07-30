// SPDX-License-Identifier: MIT

pragma solidity ^0.8.20;



contract DataRegistry {

    mapping(string => string) private data;



    function setData(string memory key, string memory value) public {

        data[key] = value;

    }



    function getData(string memory key) public view returns (string memory) {

        return data[key];

    }

} 

