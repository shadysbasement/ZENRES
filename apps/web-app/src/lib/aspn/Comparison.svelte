<script lang="ts">
 import type {Review} from './review';
 import {money} from './currency';
 let {row}:{row:Review}=$props();
</script>
{#if row.checkedAt}
 <p>{row.evidence} · {row.offers.length} sources · {new Date(row.checkedAt).toLocaleString()}</p>
 {#if row.offers.length}
  <details>
   <summary>View prices and sources</summary>
   <table aria-label="Competitor prices and sources">
    <thead><tr><th>Source</th><th>Product</th><th>Price</th><th>Listing</th></tr></thead>
    <tbody>
     {#each row.offers as offer}
      <tr>
       <th scope="row">{offer.sourceLabel}</th>
       <td>{offer.name}</td>
       <td class="amount">{money(offer.price,row.market,row.fx)}</td>
       <td>{#if /^https?:\/\//i.test(offer.url)}<a href={offer.url} target="_blank" rel="noreferrer">View offer</a>{:else}Unavailable{/if}</td>
      </tr>
     {/each}
    </tbody>
   </table>
  </details>
 {/if}
{/if}
<style>
 details{min-width:0;container-type:inline-size}
 summary{cursor:pointer;font-size:14px;padding:8px 0}
 table{width:100%;border-collapse:collapse;font-size:14px;margin-top:8px;line-height:1.5}
 th,td{text-align:left;vertical-align:top;padding:12px;border-bottom:1px solid var(--border);overflow-wrap:anywhere}
 thead{background:var(--surface-3);color:var(--text-2)}
 .amount{font-variant-numeric:tabular-nums;font-weight:600}
 a{text-decoration:underline;text-underline-offset:3px;white-space:nowrap}
 @container (max-width:640px){
  thead{position:absolute;clip-path:inset(100%);width:1px;height:1px;overflow:hidden}
  table,tbody{display:block}
  tr{display:grid;gap:6px;padding:14px 0;border-top:1px solid var(--border)}
  th,td{padding:0;border:0}
  .amount{font-size:16px}
 }
</style>
