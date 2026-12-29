const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = 'coin-game';

async function redis(path, body) {
  const r = await fetch(URL_ + path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok || data.error) throw new Error(data.error || 'Database error');
  return data;
}

function totals(flat) {
  const t = { headScore: 0, tailScore: 0, headCount: 0, tailCount: 0 };
  for (let i = 0; i < (flat || []).length; i += 2) t[flat[i]] = Number(flat[i + 1]);
  return t;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!URL_ || !TOKEN) throw new Error('Database is not connected');
    if (req.method === 'GET') {
      const { result } = await redis('', ['HGETALL', KEY]);
      return res.status(200).json(totals(result));
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const pick = req.body && req.body.pick;
    if (pick !== 'head' && pick !== 'tail') return res.status(400).json({ error: 'Choose heads or tails' });

    // One flip every 2 seconds per visitor
    const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
    const lock = await redis('', ['SET', `cooldown:${ip}`, '1', 'NX', 'EX', '2']);
    if (lock.result !== 'OK') return res.status(429).json({ error: 'Wait a moment, then flip again' });

    const side = require('crypto').randomInt(2) ? 'head' : 'tail';
    const points = side === pick ? 1 : 0.5;
    const out = await redis('/multi-exec', [
      ['HINCRBYFLOAT', KEY, `${side}Score`, points],
      ['HINCRBY', KEY, `${side}Count`, 1],
      ['HGETALL', KEY],
    ]);
    res.status(200).json({ side, points, totals: totals(out[2].result) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'The scoreboard is unavailable. Try again shortly.' });
  }
};
