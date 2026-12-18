'use strict';

let nextResponse = {};

function prompts() {
  const res = typeof nextResponse === 'function' ? nextResponse() : nextResponse;
  nextResponse = {};
  return Promise.resolve(res);
}

prompts.__esModule = true;
prompts.default = prompts;
prompts.__setNextResponse = function (r) {
  nextResponse = r;
};

module.exports = prompts;
