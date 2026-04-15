const symbolsInput = document.getElementById('symbols');
const refreshButton = document.getElementById('refresh');
const statusEl = document.getElementById('status');
const rowsEl = document.getElementById('stock-rows');
const picksEl = document.getElementById('top-picks');

function formatPrice(value, currency) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 4
  }).format(value);
}

function renderRows(quotes) {
  rowsEl.innerHTML = '';

  for (const quote of quotes) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${quote.symbol}</td>
      <td>${quote.companyName}</td>
      <td>${quote.exchange}</td>
      <td>${formatPrice(quote.price, quote.currency)}</td>
      <td>${quote.asOf || 'N/A'}</td>
    `;
    rowsEl.appendChild(tr);
  }
}

function renderTopPicks(picks) {
  picksEl.innerHTML = '';

  for (const pick of picks) {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <h3>${pick.symbol}</h3>
      <div>${pick.companyName}</div>
      <div class="muted">${pick.exchange}</div>
      <div>${formatPrice(pick.price, pick.currency)}</div>
    `;
    picksEl.appendChild(card);
  }
}

async function refreshTopPicks() {
  const response = await fetch('/api/top-picks');
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload?.details || payload?.error || 'Top picks request failed.');
  }

  renderTopPicks(payload.picks);
}

async function refreshStocks() {
  statusEl.textContent = 'Loading live data...';
  statusEl.classList.remove('error');

  const params = new URLSearchParams({ symbols: symbolsInput.value.trim() });

  try {
    const response = await fetch(`/api/stocks?${params.toString()}`);
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload?.details || payload?.error || 'Request failed.');
    }

    renderRows(payload.quotes);
    await refreshTopPicks();
    statusEl.textContent = `Updated ${new Date(payload.fetchedAt).toLocaleString()}. Data source: Google Finance.`;
  } catch (error) {
    rowsEl.innerHTML = '';
    picksEl.innerHTML = '';
    statusEl.classList.add('error');
    statusEl.textContent = `Error loading live data: ${error.message}`;
  }
}

refreshButton.addEventListener('click', refreshStocks);
refreshStocks();
