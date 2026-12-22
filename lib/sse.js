// Server-Sent Events (SSE) broadcaster for real-time queue & notification updates (SCRUM-29)

const clients = new Set();

export function addSseClient(res, userId) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(': connected\n\n');

  const client = { res, userId: userId ? String(userId) : null };
  clients.add(client);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      clients.delete(client);
    }
  }, 25000);

  return () => {
    clearInterval(heartbeat);
    clients.delete(client);
  };
}

export function broadcastEvent(event, payload) {
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    try {
      client.res.write(data);
    } catch {
      clients.delete(client);
    }
  }
}

export function sendUserEvent(userId, event, payload) {
  const target = String(userId);
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    if (client.userId === target) {
      try {
        client.res.write(data);
      } catch {
        clients.delete(client);
      }
    }
  }
}

export function getConnectedClientCount() {
  return clients.size;
}
