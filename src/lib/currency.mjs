// Editable indicative rates (per 1 unit -> INR). Verify before tender; not live FX.
export const CURRENCIES={INR:{symbol:'₹',toINR:1},SAR:{symbol:'﷼',toINR:22.5},AED:{symbol:'د.إ',toINR:23},USD:{symbol:'$',toINR:84},GBP:{symbol:'£',toINR:107},EUR:{symbol:'€',toINR:91}};
export const round2=n=>Math.round((n+Number.EPSILON)*100)/100;
export function convert(amount,from,to,rates=CURRENCIES){if(!rates[from]||!rates[to])throw new Error('unknown currency');return round2(amount*rates[from].toINR/rates[to].toINR)}
export function formatMoney(amount,currency='INR'){return `${CURRENCIES[currency]?.symbol||currency} ${Number(amount).toLocaleString(currency==='INR'?'en-IN':'en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`}
