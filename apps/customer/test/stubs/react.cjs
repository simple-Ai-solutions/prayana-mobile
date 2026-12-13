// Hooks are not exercised by the logic tests; these keep imports working.
const useState = (v) => [typeof v === 'function' ? v() : v, () => {}];
const useEffect = () => {};
const useMemo = (f) => f();
const useRef = (v) => ({ current: v });
const useCallback = (f) => f;
const React = { useState, useEffect, useMemo, useRef, useCallback };
module.exports = { ...React, default: React };
