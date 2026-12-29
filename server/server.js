#!/usr/bin/env node
// BLACKOUT: OAKHAVEN — Optional Lightweight LAN / Self-Host 4-Player WebSocket Relay Server
// Zero npm dependencies! Run with: node server.js [port]

const http = require('http');
const crypto = require('crypto');

const PORT = parseInt(process.argv[2] || process.env.PORT || '8080', 10);
const MAX_PER_ROOM = 4;
const rooms = new Map(); // roomCode -> Set<client>

function buildWsFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.from([0x81, 126, (len >> 8) & 0xff, len & 0xff]);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('BLACKOUT: OAKHAVEN LAN WebSocket Relay Server Online\n');
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  const client = { socket, room: null, id: null, buf: Buffer.alloc(0) };

  const removeClient = () => {
    if (client.room && rooms.has(client.room)) {
      const set = rooms.get(client.room);
      set.delete(client);
      if (client.id) {
        const leaveMsg = buildWsFrame(JSON.stringify({ t: 'leave', id: client.id, room: client.room }));
        for (const peer of set) {
          try { peer.socket.write(leaveMsg); } catch {}
        }
      }
      if (set.size === 0) rooms.delete(client.room);
    }
  };

  socket.on('data', (chunk) => {
    client.buf = Buffer.concat([client.buf, chunk]);
    while (client.buf.length >= 2) {
      const b0 = client.buf[0];
      const b1 = client.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;

      if (len === 126) {
        if (client.buf.length < 4) return;
        len = client.buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (client.buf.length < 10) return;
        len = Number(client.buf.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (client.buf.length < offset + maskLen + len) return;

      const mask = masked ? client.buf.subarray(offset, offset + 4) : null;
      const raw = Buffer.from(client.buf.subarray(offset + maskLen, offset + maskLen + len));
      client.buf = client.buf.subarray(offset + maskLen + len);

      if (opcode === 0x08) { socket.end(); removeClient(); return; }
      if (opcode === 0x09) { // Ping -> Pong
        socket.write(Buffer.from([0x8a, 0x00]));
        continue;
      }
      if (opcode !== 0x01) continue;

      if (mask) {
        for (let i = 0; i < raw.length; i++) raw[i] ^= mask[i & 3];
      }

      try {
        const text = raw.toString('utf8');
        const msg = JSON.parse(text);
        if (msg.t === 'join_room' && msg.room) {
          client.id = msg.id;
          const roomCode = String(msg.room).toUpperCase().slice(0, 8);
          if (!rooms.has(roomCode)) rooms.set(roomCode, new Set());
          const set = rooms.get(roomCode);
          if (set.size >= MAX_PER_ROOM) {
            socket.write(buildWsFrame(JSON.stringify({ t: 'room_full', id: 'server', target: msg.id })));
            continue;
          }
          client.room = roomCode;
          set.add(client);
          continue;
        }
        if (client.room && rooms.has(client.room)) {
          const frame = buildWsFrame(text);
          for (const peer of rooms.get(client.room)) {
            if (peer !== client) {
              try { peer.socket.write(frame); } catch {}
            }
          }
        }
      } catch {}
    }
  });

  socket.on('close', removeClient);
  socket.on('error', removeClient);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[BLACKOUT: OAKHAVEN] LAN Multiplayer Relay listening on ws://0.0.0.0:${PORT}`);
});
