const { ethers } = require("ethers");

/** Hash of a member profile. Only this hash is written to the blockchain. */
function profileHash({ did, name, email, phone }) {
  return ethers.id(JSON.stringify({ did, name, email, phone }));
}

module.exports = { profileHash };
