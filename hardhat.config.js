require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const BESU_RPC = process.env.BESU_RPC_URL || "http://127.0.0.1:8545";
const BESU_KEY = process.env.DEPLOYER_PRIVATE_KEY;

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "paris" },
  },
  networks: {
    besu: {
      url: BESU_RPC,
      accounts: BESU_KEY ? [BESU_KEY] : [],
      gasPrice: 0,
      chainId: Number(process.env.CHAIN_ID || 1337),
    },
  },
};
