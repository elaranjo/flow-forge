'use strict';

const dotenv = {
  config: function () { process.env = process.env || {}; },
};

dotenv.__esModule = true;
dotenv.default = dotenv;
module.exports = dotenv;
