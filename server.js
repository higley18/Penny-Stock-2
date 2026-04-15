const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);
const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';

const DEFAULT_STOCKS = [
  { symbol: 'SNDL', exchange: 'NASDAQ' },
  { symbol: 'TLRY', exchange: 'NASDAQ' },
  { symbol: 'WKHS', exchange: 'NASDAQ' },
  { symbol: 'CTRM', exchange: 'NASDAQ' },
  { symbol: 'HSDT', exchange: 'NASDAQ' }
];

const TOP_PICK_UNIVERSE = [
  { symbol: 'SNDL', exchange: 'NASDAQ' },
  { symbol: 'TLRY', exchange: 'NASDAQ' },
  { symbol: 'WKHS', exchange: 'NASDAQ' },
  { symbol: 'CTRM', exchange: 'NASDAQ' },
  { symbol: 'HSDT', exchange: 'NASDAQ' },
  { symbol: 'GOEV', exchange: 'NASDAQ' },
  { symbol: 'MULN', exchange: 'NASDAQ' },
  { symbol: 'BBIG', exchange: 'NASDAQ' },
  { symbol: 'NNDM', exchange: 'NASDAQ' },
  { symbol: 'SENS', exchange: 'NYSE' }
];

const EXCHANGE_FALLBACKS = ['NASDAQ', 'NYSE', 'AMEX'];

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function serveFile(res, filePath, contentType = 'text/html; charset=utf-8') {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      sendJson(res, 500, { error: 'Failed to load file.' });
      return;
    }

    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
}

function extractAttr(html, attrName) {
  const regex = new RegExp(`${attrName}="([^"]+)"`);
  const match = html.match(regex);
  return match?.[1] ?? null;
}

function extractName(html) {
  const match = html.match(/<div class="zzDege">([^<]+)<\/div>/);
  return match?.[1]?.trim() ?? null;
}

async function fetchHtmlWithCurl(url) {
  const { stdout } = await execFileAsync(
    'curl',
    ['-sL', '--max-time', '20', '-H', 'User-Agent: Mozilla/5.0 (compatible; PennyStockBot/1.0)', url],
    { maxBuffer: 8 * 1024 * 1024 }
  );

  if (!stdout || !stdout.includes('<html')) {
    throw new Error('Empty or invalid HTML response.');
  }

  return stdout;
}

async function fetchGoogleFinanceQuote(symbol, exchange) {
  const url = `https://www.google.com/finance/quote/${encodeURIComponent(symbol)}:${encodeURIComponent(exchange)}?hl=en`;
  const html = await fetchHtmlWithCurl(url);

  const lastPrice = extractAttr(html, 'data-last-price');
  if (!lastPrice) {
    throw new Error('Price not found in response.');
  }

  return {
    symbol,
    exchange: extractAttr(html, 'data-exchange') || exchange,
    companyName: extractName(html) || symbol,
    price: Number(lastPrice),
    currency: extractAttr(html, 'data-currency-code') || 'USD',
    asOf: extractAttr(html, 'data-last-normal-market-timestamp') || null,
    source: url
  };
}

async function fetchQuoteWithFallback(symbol, preferredExchange) {
  const candidates = preferredExchange
    ? [preferredExchange, ...EXCHANGE_FALLBACKS.filter((e) => e !== preferredExchange)]
    : EXCHANGE_FALLBACKS;

  let lastError = null;

  for (const exchange of candidates) {
    try {
      return await fetchGoogleFinanceQuote(symbol, exchange);
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(`Unable to fetch ${symbol}: ${lastError?.message ?? 'Unknown error'}`);
}

function parseSymbolsParam(symbolsParam) {
  if (!symbolsParam) {
    return DEFAULT_STOCKS;
  }

  return symbolsParam
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean)
    .map((token) => {
      const [symbolRaw, exchangeRaw] = token.split(':').map((s) => s.trim());
      return {
        symbol: symbolRaw.toUpperCase(),
        exchange: exchangeRaw?.toUpperCase() || null
      };
    });
}

function chooseTopPicks(quotes, maxPicks = 5) {
  return quotes
    .filter((quote) => Number.isFinite(quote.price) && quote.price > 0)
    .sort((a, b) => a.price - b.price)
    .slice(0, maxPicks);
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host}`);

  if (reqUrl.pathname === '/') {
    return serveFile(res, path.join(__dirname, 'public', 'index.html'));
  }

  if (reqUrl.pathname === '/app.js') {
    return serveFile(res, path.join(__dirname, 'public', 'app.js'), 'application/javascript; charset=utf-8');
  }

  if (reqUrl.pathname === '/api/stocks') {
    try {
      const requestedSymbols = parseSymbolsParam(reqUrl.searchParams.get('symbols'));
      const quotes = await Promise.all(requestedSymbols.map(({ symbol, exchange }) => fetchQuoteWithFallback(symbol, exchange)));

      return sendJson(res, 200, {
        fetchedAt: new Date().toISOString(),
        count: quotes.length,
        quotes
      });
    } catch (error) {
      return sendJson(res, 502, {
        error: 'Failed to fetch live stock data.',
        details: error.message
      });
    }
  }

  if (reqUrl.pathname === '/api/top-picks') {
    try {
      const quoteResults = await Promise.allSettled(
        TOP_PICK_UNIVERSE.map(({ symbol, exchange }) => fetchQuoteWithFallback(symbol, exchange))
      );
      const quotes = quoteResults
        .filter((result) => result.status === 'fulfilled')
        .map((result) => result.value);
      const picks = chooseTopPicks(quotes, 5);

      return sendJson(res, 200, {
        fetchedAt: new Date().toISOString(),
        methodology: 'Top picks are selected from a predefined penny-stock watchlist and ranked by lowest current price.',
        count: picks.length,
        picks
      });
    } catch (error) {
      return sendJson(res, 502, {
        error: 'Failed to fetch top picks.',
        details: error.message
      });
    }
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, HOST, () => {
  console.log(`Penny stock app listening on http://${HOST}:${PORT}`);
});
