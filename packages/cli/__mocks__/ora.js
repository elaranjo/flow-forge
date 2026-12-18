'use strict';

function ora() {
  return {
    start: function () { return this; },
    succeed: function () {},
    fail: function () {},
    info: function () { return this; },
    warn: function () { return this; },
  };
}

ora.__esModule = true;
ora.default = ora;
module.exports = ora;
