// Start the isolated H2 server documented in TEST_REPORT.md before running this test.
const assert = require('node:assert/strict');
const base = 'http://127.0.0.1:18081';

async function request(path, {method = 'GET', body, token} = {}) {
  const headers = body ? {'Content-Type': 'application/json'} : {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(base + path, {
    method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000)
  });
  assert.ok(response.ok, `${method} ${path} returned HTTP ${response.status}`);
  return response;
}

async function connect(token, port = 18081) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws/websocket`, ['v12.stomp']);
  const events = [];
  socket.addEventListener('message', event => events.push(...event.data.split('\0').map(frame => frame.trimStart())));
  function waitFor(prefix) {
    return new Promise((resolve, reject) => {
      const end = Date.now() + 6000;
      const poll = setInterval(() => {
        const index = events.findIndex(frame => frame.startsWith(prefix));
        if (index >= 0 || Date.now() >= end || socket.readyState === WebSocket.CLOSED) {
          clearInterval(poll);
          if (index >= 0) resolve(events.splice(index, 1)[0]);
          else reject(new Error(`No ${prefix.trim()} frame received`));
        }
      }, 25);
    });
  }
  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('WebSocket open timed out')), 6000);
      socket.addEventListener('open', () => { clearTimeout(timeout); resolve(); }, {once:true});
      socket.addEventListener('error', () => { clearTimeout(timeout); reject(new Error('WebSocket failed to open')); }, {once:true});
    });
    socket.send(`CONNECT\naccept-version:1.2\nhost:localhost\nAuthorization:Bearer ${token}\n\n\0`);
    await waitFor('CONNECTED\n');
    return { socket, waitFor };
  } catch (error) {
    socket.close();
    throw error;
  }
}

async function checkSockJsPolling(token) {
  const session = `/ws/000/${crypto.randomUUID().replaceAll('-', '')}`;
  const open = await request(`${session}/xhr`, {method:'POST'});
  assert.equal((await open.text()).trim(), 'o');
  const frame = `CONNECT\naccept-version:1.2\nhost:localhost\nAuthorization:Bearer ${token}\n\n\0`;
  await request(`${session}/xhr_send`, {method:'POST',body:[frame]});
  const connected = await request(`${session}/xhr`, {method:'POST'});
  const envelope = (await connected.text()).trim();
  assert.ok(envelope.startsWith('a'), 'SockJS did not return an array frame');
  assert.ok(JSON.parse(envelope.slice(1)).some(message => message.startsWith('CONNECTED')), 'No STOMP CONNECTED on XHR');
}

async function main() {
  assert.equal(process.argv[2], '--isolated-h2', 'Run only on the isolated H2 test server');
  const info = await request('/ws/info');
  assert.equal((await info.json()).websocket, true);
  const account = {username:`qa${Date.now()}`, password:`fixture-${crypto.randomUUID()}`,
    fullName:'Fixture user', phoneNumber:'0901234567'};
  await request('/api/accounts/register', {method:'POST', body:account});
  const token = await (await request('/api/accounts/login', {method:'POST', body:account})).text();
  await checkSockJsPolling(token);
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 19);
  const order = await (await request('/api/orders', {method:'POST', token,
    body:{orderType:'RESERVATION', customerName:account.fullName, customerPhone:account.phoneNumber, reservationTime:future, items:[]}})).json();

  async function exchange(content) {
    const {socket, waitFor} = await connect(token);
    try {
      socket.send(`SUBSCRIBE\nid:chat\ndestination:/topic/order.${order.id}\n\n\0`);
      // The simple broker has no subscription receipt. Give it a bounded processing interval.
      await new Promise(resolve => setTimeout(resolve, 250));
      socket.send(`SEND\ndestination:/app/chat.send\ncontent-type:application/json\n\n${JSON.stringify({orderId:order.id,content})}\0`);
      const frame = await waitFor('MESSAGE\n');
      assert.equal(JSON.parse(frame.slice(frame.indexOf('\n\n') + 2)).content, content);
    } finally { socket.close(); }
  }
  await exchange('QA message one');
  await exchange('QA message after reconnect');
  const history = await (await request(`/api/chat/history?orderId=${order.id}`, {token})).json();
  assert.deepEqual(history.map(entry => entry.content), ['QA message one', 'QA message after reconnect']);
  console.log('PASS SockJS info and XHR polling, STOMP connect/subscribe/send/reconnect and chat history');
}
if (require.main === module) {
  main().catch(error => { console.error(`FAIL local WebSocket smoke: ${error.name}`); process.exitCode = 1; });
}
module.exports = { connect };
