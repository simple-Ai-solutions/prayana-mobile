// Runs the app's plain logic (lib/*) in Node for `npm test`. A few modules
// only exist on the phone (storage, React, the API client); this hands the
// tests small stand-ins instead (see ./stubs). Test-only: never in the app.
const Module = require('module');
const path = require('path');

const STUBS = {
  '@react-native-async-storage/async-storage': 'async-storage.cjs',
  zustand: 'zustand.cjs',
  react: 'react.cjs',
  'react-native': 'react-native.cjs',
  '@prayana/shared-services': 'shared-services.cjs',
};

const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (STUBS[request]) return path.join(__dirname, 'stubs', STUBS[request]);
  return resolve.call(this, request, ...rest);
};
