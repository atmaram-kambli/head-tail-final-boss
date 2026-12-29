const { createClient } = require('redis');
const KEY = 'coin-game';
let connecting;

// Reuse one connection while the function stays warm
function db() {
  if (!process.env.REDIS_URL) throw new Error('REDIS_URL is missing');
  if (!connecting) {
    const client = createClient({ url: process.env.REDIS_URL });
    client.on('error', console.error);
    connecting = client.connect().then(() => client).catch(e => { connecting = null; throw e; });
  }
  return connecting;
}

function totals(h) {
  const t = { headScore: 0, tailScore: 0, headCount: 0, tailCount: 0 };
  for (const k in h) t[k] = Number(h[k]);
  return t;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const redis = await db();
    if (req.method === 'GET') {
      return res.status(200).json(totals(await redis.hGetAll(KEY)));
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const pick = req.body && req.body.pick;
    if (pick !== 'head' && pick !== 'tail') return res.status(400).json({ error: 'Choose heads or tails' });

    // One flip every 2 seconds per visitor
    const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
    const lock = await redis.set(`cooldown:${ip}`, '1', { NX: true, EX: 2 });
    if (lock !== 'OK') return res.status(429).json({ error: 'Wait a moment, then flip again' });

    const side = require('crypto').randomInt(2) ? 'head' : 'tail';
    const points = side === pick ? 1 : 0.5;
    const out = await redis.multi()
      .hIncrByFloat(KEY, `${side}Score`, points)
      .hIncrBy(KEY, `${side}Count`, 1)
      .hGetAll(KEY)
      .exec();
    res.status(200).json({ side, points, totals: totals(out[2]) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'The scoreboard is unavailable. Try again shortly.' });
  }
};
