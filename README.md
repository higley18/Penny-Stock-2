# Penny-Stock-2

A lightweight penny stock tracker that now uses **live stock data** (scraped from Google Finance quote pages) instead of mock data.

## Run locally

```bash
npm install
npm start
```

Then open <http://localhost:3000>.

## Usage

- The app starts with a few penny-stock symbols.
- You can enter your own comma-separated list in this format:
  - `SYMBOL:EXCHANGE` (example: `SNDL:NASDAQ`)
  - Exchange is optional; the server will try `NASDAQ`, `NYSE`, then `AMEX`.

## API

`GET /api/stocks?symbols=SNDL:NASDAQ,TLRY:NASDAQ`

`GET /api/top-picks`

Response shape:

```json
{
  "fetchedAt": "2026-04-15T00:00:00.000Z",
  "count": 2,
  "quotes": [
    {
      "symbol": "SNDL",
      "exchange": "NASDAQ",
      "companyName": "Sundial Growers Inc",
      "price": 1.52,
      "currency": "USD",
      "asOf": "Apr 15, 3:58:11 PM EDT",
      "source": "https://www.google.com/finance/quote/SNDL:NASDAQ?hl=en"
    }
  ]
}
```

## Notes

- Data is live, but source HTML can change; if Google Finance markup changes, the parser may need updates.
- This implementation intentionally avoids paid APIs and API keys.
- "Top 5 best picks" are generated from a predefined penny-stock watchlist and ranked by lowest current live price (not financial advice).
