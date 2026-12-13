const { ethers } = require("ethers");

const DID_PATTERN = /^did:coop:[A-Za-z0-9._-]{1,100}$/;
// Letters, digits, spaces and a small set of punctuation. Characters used in SQL and script
// injection (; = < > " ` $ { } \ / * |) are not allowed.
const TEXT_PATTERN = /^[A-Za-z0-9 .,()&:?!'-]+$/;

function validateAddress(value) {
  if (typeof value !== "string" || !ethers.isAddress(value)) {
    throw new Error("Invalid address");
  }
  return ethers.getAddress(value);
}

function validateDid(value) {
  if (typeof value !== "string" || !DID_PATTERN.test(value)) {
    throw new Error("Invalid DID");
  }
  return value;
}

function validateText(value, maxLength = 120) {
  if (typeof value !== "string") throw new Error("Invalid text");
  const text = value.trim();
  if (text.length === 0 || text.length > maxLength || !TEXT_PATTERN.test(text)) {
    throw new Error("Invalid text");
  }
  return text;
}

module.exports = { validateAddress, validateDid, validateText };
