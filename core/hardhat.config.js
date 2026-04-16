require("dotenv").config();
require("@nomicfoundation/hardhat-ethers");   // ← 🔥 REQUIRED for ethers to work!

module.exports = {
  solidity: "0.8.19",
  networks: {
    amoy: {
      url: process.env.POLYGON_AMOY_URL,
      accounts: [process.env.PRIVATE_KEY],

      // 🔥 OPTIONAL BUT USEFUL
      timeout: 200000,
      gas: "auto",
      gasPrice: "auto",
      httpHeaders: {
        "Connection": "keep-alive"
      }
    }
  }
};
