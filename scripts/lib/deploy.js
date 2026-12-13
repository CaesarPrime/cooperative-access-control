// Shared deployment routine used by the tests, the deploy script and the measurement script.
async function deployAll(ethers) {
  const deploy = async (name, ...args) => {
    const factory = await ethers.getContractFactory(name);
    const c = await factory.deploy(...args);
    await c.waitForDeployment();
    return c;
  };

  const access = await deploy("AccessManager");
  const accessAddr = await access.getAddress();

  const audit = await deploy("AuditLog", accessAddr);
  const auditAddr = await audit.getAddress();
  await (await access.setAuditLog(auditAddr)).wait();

  const identity = await deploy("IdentityRegistry", accessAddr, auditAddr);
  const identityAddr = await identity.getAddress();

  const credentials = await deploy("CredentialRegistry", accessAddr, identityAddr, auditAddr);
  const credentialsAddr = await credentials.getAddress();

  const voting = await deploy("Voting", accessAddr, credentialsAddr, auditAddr);
  const attendance = await deploy("Attendance", accessAddr, credentialsAddr, auditAddr);

  for (const c of [access, identity, credentials, voting, attendance]) {
    await (await audit.authorise(await c.getAddress())).wait();
  }

  return { access, audit, identity, credentials, voting, attendance };
}

async function addressBook(contracts) {
  const out = {};
  for (const [k, c] of Object.entries(contracts)) out[k] = await c.getAddress();
  return out;
}

module.exports = { deployAll, addressBook };
