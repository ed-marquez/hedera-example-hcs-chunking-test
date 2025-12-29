const { Status } = require("@hashgraph/sdk");
const code = 4;
const status = Object.values(Status).find(s => s._code === code);
console.log(`Status Code ${code} is: ${status ? status.toString() : "Unknown"}`);
