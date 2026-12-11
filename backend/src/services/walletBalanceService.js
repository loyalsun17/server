function parseRpcUrlList(envValue, fallbacks) {
  const fromEnv = String(envValue || '')
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const url of [...fromEnv, ...fallbacks]) {
    if (seen.has(url)) continue;
    seen.add(url);
    out.push(url);
  }
  return out;
}

const EVM_RPC_URLS = parseRpcUrlList(process.env.ETH_RPC_URL, [
  'https://ethereum.publicnode.com',
  'https://1rpc.io/eth',
  'https://eth.drpc.org',
  'https://rpc.mevblocker.io',
]);

const SOL_RPC_URLS = parseRpcUrlList(process.env.SOL_RPC_URL, [
  'https://api.mainnet-beta.solana.com',
  'https://solana.publicnode.com',
]);

const BTC_API = process.env.BTC_API_URL || 'https://blockstream.info/api';
const ZERION_API_KEY = String(process.env.ZERION_API_KEY || '').trim();
const ZERION_API_BASE = 'https://api.zerion.io/v1';

/** @type {Map<string, { usd: number | null, error: string | null }>} */
let zerionLookupCache = null;

function zerionAuthHeader() {
  if (!ZERION_API_KEY) return null;
  return `Basic ${Buffer.from(`${ZERION_API_KEY}:`).toString('base64')}`;
}

function zerionCacheKey(chain, address) {
  const a = chain === 'evm' ? String(address).trim().toLowerCase() : String(address).trim();
  return `${chain}:${a}`;
}

async function fetchZerionPortfolioUsd(chain, address) {
  const auth = zerionAuthHeader();
  if (!auth) return null;

  const cacheKey = zerionCacheKey(chain, address);
  if (zerionLookupCache?.has(cacheKey)) {
    return zerionLookupCache.get(cacheKey);
  }

  let walletAddress = address;
  if (chain === 'evm') {
    walletAddress = normalizeEvmAddress(address);
  }

  const url = new URL(`${ZERION_API_BASE}/wallets/${encodeURIComponent(walletAddress)}/portfolio`);
  url.searchParams.set('currency', 'usd');
  url.searchParams.set('filter[positions]', 'no_filter');

  let result;
  try {
    const res = await fetch(url.toString(), {
      headers: { Authorization: auth, accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    if (!res.ok) {
      const msg = res.status === 429 ? 'Zerion rate limit' : `Zerion HTTP ${res.status}`;
      result = { usd: null, error: msg };
    } else {
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        result = { usd: null, error: 'Zerion returned non-JSON' };
      }
      if (!result) {
        const total = json?.data?.attributes?.total?.positions;
        const usd = total != null && Number.isFinite(Number(total)) ? Number(total) : 0;
        result = { usd, error: null };
      }
    }
  } catch (err) {
    result = {
      usd: null,
      error: err instanceof Error ? err.message : 'Zerion request failed',
    };
  }

  zerionLookupCache?.set(cacheKey, result);
  return result;
}

async function rpcPost(url, body, timeoutMs = 12_000) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('RPC returned non-JSON response');
  }
}

async function fetchSimplePrices() {
  try {
    const res = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=ethereum,solana,bitcoin&vs_currencies=usd',
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return { eth: null, sol: null, btc: null };
    const data = await res.json();
    return {
      eth: data?.ethereum?.usd ?? null,
      sol: data?.solana?.usd ?? null,
      btc: data?.bitcoin?.usd ?? null,
    };
  } catch {
    return { eth: null, sol: null, btc: null };
  }
}

function weiToEth(weiHex) {
  try {
    const wei = BigInt(weiHex);
    const eth = Number(wei) / 1e18;
    return Number.isFinite(eth) ? eth : 0;
  } catch {
    return 0;
  }
}

function lamportsToSol(lamports) {
  const n = Number(lamports);
  return Number.isFinite(n) ? n / 1e9 : 0;
}

function satsToBtc(sats) {
  const n = Number(sats);
  return Number.isFinite(n) ? n / 1e8 : 0;
}

function normalizeEvmAddress(address) {
  const a = String(address).trim().toLowerCase();
  if (!/^0x[a-f0-9]{40}$/.test(a)) {
    throw new Error('Invalid EVM address');
  }
  return a;
}

async function fetchEvmBalanceNative(address) {
  const normalized = normalizeEvmAddress(address);
  let lastErr;
  for (const url of EVM_RPC_URLS) {
    try {
      const data = await rpcPost(url, {
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_getBalance',
        params: [normalized, 'latest'],
      });
      if (data.error) throw new Error(data.error.message || 'eth_getBalance failed');
      return weiToEth(data.result || '0x0');
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('All ETH RPC endpoints failed');
}

async function fetchSolBalanceNative(address) {
  let lastErr;
  for (const url of SOL_RPC_URLS) {
    try {
      const data = await rpcPost(url, {
        jsonrpc: '2.0',
        id: 1,
        method: 'getBalance',
        params: [address],
      });
      if (data.error) throw new Error(data.error.message || 'getBalance failed');
      return lamportsToSol(data.result?.value ?? 0);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('All Solana RPC endpoints failed');
}

async function fetchBtcBalanceNative(address) {
  const res = await fetch(`${BTC_API}/address/${encodeURIComponent(address)}`, {
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`BTC API HTTP ${res.status}`);
  const data = await res.json();
  const funded = Number(data.chain_stats?.funded_txo_sum ?? 0);
  const spent = Number(data.chain_stats?.spent_txo_sum ?? 0);
  return satsToBtc(Math.max(0, funded - spent));
}

async function lookupBalance(entry) {
  const chain = entry.chain;

  if (ZERION_API_KEY && (chain === 'evm' || chain === 'solana')) {
    const z = await fetchZerionPortfolioUsd(chain, entry.address);
    if (z && !z.error && z.usd != null) {
      return { native: null, symbol: null, usd: z.usd, error: null, balanceSource: 'zerion' };
    }
  }

  try {
    if (chain === 'evm') {
      const native = await fetchEvmBalanceNative(entry.address);
      return { native, symbol: 'ETH', usd: null, error: null, balanceSource: 'rpc' };
    }
    if (chain === 'solana') {
      const native = await fetchSolBalanceNative(entry.address);
      return { native, symbol: 'SOL', usd: null, error: null, balanceSource: 'rpc' };
    }
    if (chain === 'bitcoin') {
      const native = await fetchBtcBalanceNative(entry.address);
      return { native, symbol: 'BTC', usd: null, error: null, balanceSource: 'rpc' };
    }
    return { native: null, symbol: null, usd: null, error: 'Unsupported chain', balanceSource: null };
  } catch (err) {
    return {
      native: null,
      symbol: null,
      usd: null,
      balanceSource: 'rpc',
      error: err instanceof Error ? err.message : 'Balance lookup failed',
    };
  }
}

const MAX_BALANCE_LOOKUPS = 400;

async function enrichBalanceHarvestReport(harvest) {
  zerionLookupCache = new Map();
  const prices = await fetchSimplePrices();
  const wallets = [];
  let totalUsdEstimate = 0;
  const countedUsdKeys = new Set();

  const entries = Array.isArray(harvest.addresses)
    ? harvest.addresses.slice(0, MAX_BALANCE_LOOKUPS)
    : [];

  for (const entry of entries) {
    const bal = await lookupBalance(entry);
    await new Promise((r) => setTimeout(r, ZERION_API_KEY ? 120 : 80));
    let usdEstimate = bal.usd != null ? bal.usd : null;
    if (usdEstimate == null && bal.native != null && bal.native > 0) {
      const px =
        entry.chain === 'evm' ? prices.eth : entry.chain === 'solana' ? prices.sol : entry.chain === 'bitcoin' ? prices.btc : null;
      if (px != null) {
        usdEstimate = bal.native * px;
      }
    }
    const usdKey = zerionCacheKey(entry.chain, entry.address);
    if (usdEstimate != null && usdEstimate > 0 && !countedUsdKeys.has(usdKey)) {
      countedUsdKeys.add(usdKey);
      totalUsdEstimate += usdEstimate;
    }
    wallets.push({
      ...entry,
      balanceNative: bal.native,
      symbol: bal.symbol,
      balanceUsdEstimate: usdEstimate,
      balanceError: bal.error,
      balanceSource: bal.balanceSource ?? null,
    });
  }

  zerionLookupCache = null;

  const withBalance = wallets.filter(
    (w) =>
      (w.balanceUsdEstimate != null && w.balanceUsdEstimate > 0) ||
      (w.balanceNative != null && w.balanceNative > 0)
  ).length;

  return {
    ...harvest,
    wallets,
    addressCount: harvest.addressCount ?? wallets.length,
    walletsWithBalance: withBalance,
    totalUsdEstimate: totalUsdEstimate > 0 ? Math.round(totalUsdEstimate * 100) / 100 : 0,
    priceUsd: prices,
    balanceProvider: ZERION_API_KEY ? 'zerion' : 'rpc',
    summary:
      wallets.length > 0
        ? ZERION_API_KEY
          ? `Checked ${wallets.length} address(es) via Zerion; ${withBalance} with non-zero portfolio value.`
          : `Checked ${wallets.length} address(es); ${withBalance} with non-zero balance.`
        : harvest.summary,
  };
}

module.exports = { enrichBalanceHarvestReport };
