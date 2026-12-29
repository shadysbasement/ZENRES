// Only public vocabulary may leave the local ASPN pipeline. Never forward an
// unmatched name, customer identifier, price, margin, file path or model guess.
const terms = new Set(`
office home wooden wood table furniture desk executive conference computer writing
adjustable electric standing modern chair chairs stool bed cabinet sofa dining shelf
bottle mug cup glass steel stainless copper brass iron metal aluminium aluminum
valve pipe pump water industrial machine motor filter compressor cooling fan axial
coil bearing wheel tool tools drill screw nut bolt hydraulic fitting rubber plastic
ceramic cotton shirt t shirts shoes shoe running leather bag backpack jeans
phone smartphone laptop tablet mobile screen camera monitor wireless keyboard mouse
headphones speaker earphones charger cable adapter switch router drive ssd hdd
coffee maker toaster mixer blender refrigerator washing light bulb lamp led power
supply battery headphones watch printer paper box package cream shampoo detergent
rice flour tea coffee sugar oil salt soap chocolate milk pen pencil book notebook
black white silver red blue green grey gray brown small large portable folding
ergonomic rechargeable bluetooth digital mechanical electric electronic glass
`.trim().split(/\s+/));
const brands = new Set('logitech apple samsung dell lenovo hp asus acer sony nike adidas bosch philips ikea'.split(' '));
const publicModels = new Map([['logitech',new Set(['m185','m190','m170','m331','m650','mx'])]]);
/** @param {unknown} raw */
export function safeQuery(raw){
 if(typeof raw!=='string'||raw.length>120||/@|https?:|www\.|\d{7}|[\\/]|\.(pdf|csv|jpg|jpeg|png|webp)\b/i.test(raw))return null;
 const words=raw.toLowerCase().match(/[a-z0-9]+/g)??[];
 const allowedModels=words.flatMap(w=>[...(publicModels.get(w)??[])]);
 if(!words.some(w=>terms.has(w)))return null;
 const safe=words.filter(w=>terms.has(w)||brands.has(w)||allowedModels.includes(w));
 return [...new Set([...(words[0]==='buy'?['buy']:[]),...safe])].join(' ');
}
/** @param {{plan_name:string,plan_searches_left:number}|null} account @param {number} count */
export function freeQuota(account,count){
 return account?.plan_name==='Free Plan'&&Number.isSafeInteger(count)&&count>0&&
  Number.isSafeInteger(account.plan_searches_left)&&account.plan_searches_left>=count;
}
