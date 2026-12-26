const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const configDir = path.join(
  require("os").homedir(),
  ".config",
  "universal-agent"
);

const hostFile = path.join(configDir, "host-id");

if (!fs.existsSync(configDir)) {
  fs.mkdirSync(configDir, { recursive: true, mode: 0o700 });
}

let hostId;

if (fs.existsSync(hostFile)) {
  hostId = fs.readFileSync(hostFile, "utf8").trim();
} else {
  hostId = `urn:uuid:${crypto.randomUUID()}`;

  fs.writeFileSync(hostFile, hostId, {
    mode: 0o600,
    flag: "wx"
  });
}

console.log("Host ID:", hostId);

module.exports = hostId;