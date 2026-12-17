'use strict';

// Default running order. The host can switch challenges off in the lobby.
module.exports = [
  require('./trivia'),
  require('./emoji'),
  require('./scramble'),
  require('./panel'),
  require('./wishes'),
  require('./perform'),
  require('./lineup'),
];
