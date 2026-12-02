const clientsByUser = new Map();

function subscribe(userId, res) {
  if (!userId) return () => {};
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  let set = clientsByUser.get(userId);
  if (!set) {
    set = new Set();
    clientsByUser.set(userId, set);
  }
  set.add(res);

  sendEvent(res, 'connected', { userId, connectedAt: new Date().toISOString() });

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      cleanup();
    }
  }, 25000);

  const cleanup = () => {
    clearInterval(heartbeat);
    const current = clientsByUser.get(userId);
    if (current) {
      current.delete(res);
      if (current.size === 0) clientsByUser.delete(userId);
    }
  };

  res.on('close', cleanup);
  return cleanup;
}

function sendEvent(res, eventName, data) {
  try {
    res.write(`event: ${eventName}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  } catch {
    // Ignore broken pipe
  }
}

function emitToUser(userId, eventName, data) {
  const set = clientsByUser.get(String(userId));
  if (!set || set.size === 0) return 0;
  for (const res of set) {
    sendEvent(res, eventName, data);
  }
  return set.size;
}

function getActiveConnectionCount(userId) {
  if (userId) return (clientsByUser.get(String(userId)) || new Set()).size;
  let total = 0;
  for (const set of clientsByUser.values()) total += set.size;
  return total;
}

module.exports = {
  subscribe,
  emitToUser,
  getActiveConnectionCount
};
