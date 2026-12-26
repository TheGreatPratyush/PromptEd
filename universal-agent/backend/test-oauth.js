
const {
  generateOAuthValues,
  createAuthorizationUrl
} = require("./oauth-config");

const values = generateOAuthValues();

const url = createAuthorizationUrl(values);

console.log("Authorization URL generated successfully.");
console.log(url);
