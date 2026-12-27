export const markets = {
  in: ['India', 'INR', /^(?:₹|INR\b)/i],
  us: ['United States', 'USD', /^(?:US\$|\$|USD\b)/i],
  gb: ['United Kingdom', 'GBP', /^(?:£|GBP\b)/i],
  au: ['Australia', 'AUD', /^(?:A\$|AU\$|AUD\b)/i]
};
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export async function report(query, countries, key, request = fetch, rates = [], rows = []) {
  if (!query?.trim() || !countries.length || countries.some(c=>!Object.hasOwn(markets,c)))
    throw Error('Usage: node scripts/aspn-shopping.mjs "product model" in us gb au');
  if (!key) throw Error('Set SERPAPI_KEY in the host environment. No searches sent.');
  const products = [];
  let html = '<!doctype html><meta charset="utf-8"><title>ASPN price report</title><style>body{max-width:850px;margin:3rem auto;font:16px system-ui;padding:1rem}li{padding:.6rem;border-bottom:1px solid #ddd}</style>';
  html += '<h1>'+escape(query)+'</h1><p>Google Shopping via SerpApi · '+new Date().toISOString()+'</p><p>Only INR listings enter ASPN. Check variants, tax and delivery separately.</p>';
  for (const country of new Set(countries)) {
    const [name,currency,match] = markets[country];
    const url = new URL('https://serpapi.com/search.json');
    url.search = new URLSearchParams({engine:'google_shopping',gl:country,hl:'en',location:name,q:query,api_key:key});
    let data;
    try {
      const res = await request(url,{redirect:'error',signal:AbortSignal.timeout(30000)});
      if (!res.ok) throw Error();
      data = await res.json();
      if (data.error || !Array.isArray(data.shopping_results)) throw Error();
    } catch { throw Error('Search failed for '+name+'. Check key, quota, connection and product query.'); }
    const seen = new Set();
    html += '<h2>'+name+' · '+currency+'</h2><ol>';
    for (const row of data.shopping_results) {
      const price = row?.extracted_price;
      const inferred = country==='au' && data.search_parameters?.gl==='au' &&
        data.search_parameters?.location_used==='Australia' && /^\$[0-9]/.test(row?.price);
      if (!row?.title || !row.source || (!inferred && !match.test(String(row.price).trim())) ||
          !Number.isFinite(price) || price<=0 || /\/(mo|month|week|day)|per month/i.test(row.price)) continue;
      const label = row.title+' — '+row.source;
      if (seen.has(label)) continue;
      seen.add(label);
      const fx = rates.find(r=>r.base==='INR' && r.quote===currency && Number.isFinite(r.rate) && r.rate>0);
      const amount = currency+' '+price+(inferred?' (assumed AUD)':'');
      const link=[row.product_link,row.link].find(value=>typeof value==='string'&&/^https:\/\//i.test(value));
      rows.push({name:label,price,currency,amount,source:row.source,url:link||'',approx:fx?Math.round(price/fx.rate):null,date:fx?.date});
      const converted = fx ? ' (≈ ₹'+Math.round(price/fx.rate).toLocaleString('en-IN')+' · Frankfurter '+escape(fx.date)+')' : '';
      html += '<li><strong>'+amount+converted+'</strong> '+escape(label)+'</li>';
      if (country==='in') products.push({'@type':'Product',name:label,offers:{'@type':'Offer',priceCurrency:'INR',price}});
    }
    html += '</ol>'+(seen.size?'':'No listings with an explicit matching currency.');
  }
  return html+'<script type="application/ld+json">'+JSON.stringify(products).replaceAll('<','\\u003c')+'</script>';
}
