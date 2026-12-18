process.on('unhandledRejection', () => {
  // The broker dispatches handlers via unawaited microtasks.
  // Suppress unhandled rejections to prevent Jest worker crashes.
});
