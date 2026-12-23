'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { MODAL_STATE, transition } = require('../lib/modal');

test('modal FSM transitions across open, loaded, saving, error, settings, and close', () => {
  assert.equal(transition(MODAL_STATE.IDLE, { type: 'OPEN_UNCONFIGURED' }), MODAL_STATE.SETTINGS);
  assert.equal(transition(MODAL_STATE.IDLE, { type: 'OPEN' }), MODAL_STATE.LOADING);
  assert.equal(transition(MODAL_STATE.LOADING, { type: 'LOADED' }), MODAL_STATE.READY);
  assert.equal(transition(MODAL_STATE.LOADING, { type: 'FAIL' }), MODAL_STATE.ERROR);
  assert.equal(transition(MODAL_STATE.READY, { type: 'SUBMIT' }), MODAL_STATE.SAVING);
  assert.equal(transition(MODAL_STATE.SAVING, { type: 'FAIL' }), MODAL_STATE.ERROR);
  assert.equal(transition(MODAL_STATE.SAVING, { type: 'SAVED' }), MODAL_STATE.IDLE);
  assert.equal(transition(MODAL_STATE.READY, { type: 'OPEN_SETTINGS' }), MODAL_STATE.SETTINGS);
  assert.equal(transition(MODAL_STATE.SETTINGS, { type: 'SAVED' }), MODAL_STATE.LOADING);
  assert.equal(transition(MODAL_STATE.SETTINGS, { type: 'OPEN_SIGN_IN' }), MODAL_STATE.SIGN_IN);
  assert.equal(transition(MODAL_STATE.SIGN_IN, { type: 'SAVED' }), MODAL_STATE.LOADING);
  assert.equal(transition(MODAL_STATE.SIGN_IN, { type: 'OPEN_SETTINGS' }), MODAL_STATE.SETTINGS);
  assert.equal(transition(MODAL_STATE.SIGN_IN, { type: 'CLOSE' }), MODAL_STATE.IDLE);
  assert.equal(transition(MODAL_STATE.ERROR, { type: 'RETRY' }), MODAL_STATE.LOADING);
  assert.equal(transition(MODAL_STATE.READY, { type: 'CLOSE' }), MODAL_STATE.IDLE);
  assert.equal(transition(MODAL_STATE.ERROR, { type: 'CLOSE' }), MODAL_STATE.IDLE);
});

test('modal FSM ignores invalid transitions', () => {
  assert.equal(transition(MODAL_STATE.IDLE, { type: 'SUBMIT' }), MODAL_STATE.IDLE);
  assert.equal(transition(MODAL_STATE.IDLE, { type: 'LOADED' }), MODAL_STATE.IDLE);
  assert.equal(transition(MODAL_STATE.SETTINGS, { type: 'SUBMIT' }), MODAL_STATE.SETTINGS);
});
