import {useState} from 'react';
import {Droplet,ChevronRight,ArrowDownCircle,ArrowUpCircle,Activity,Microscope} from 'lucide-react';

const icons={doMin:ArrowDownCircle,doMax:ArrowUpCircle,bodMean:Activity,fecalMean:Microscope};
const metrics={doMin:'Minimum dissolved oxygen',doMax:'Maximum dissolved oxygen',
  bodMean:'Mean biochemical oxygen demand',fecalMean:'Mean fecal coliform'};
function value(site,key){
  return Number.isFinite(site[key])?site[key].toLocaleString('en-IN',{maximumFractionDigits:4})+' '+site.units[key]:'Data unavailable';
}

// Fixed zero baseline. Length compares like measurements, not safety.
export function SiteBars({items,read,label,details}){
  const max=Math.max(0,...items.map(s=>read(s)).filter(Number.isFinite));
  return <div className="site-bars">{items.map(site=>{
    const n=read(site);
    return <details key={site.id}>
      <summary><strong>{site.name}</strong> · {label(site)}
        {Number.isFinite(n)&&<span aria-hidden="true"><i style={{width:(max?100*n/max:0)+'%'}}/></span>}
      </summary>
      {details(site)}
    </details>;
  })}</div>;
}

export default function AnnualWater({water,analytics=false,simple=false}){
  const {result,active,choose,change}=water;
  const {items,dates,date,missing}=result;
  const [metric,set]=useState('doMin');
  const years=Array.from({length:dates[0]-dates.at(-1)+1},(_,i)=>String(dates[0]-i));
  return <div className={analytics?'annual-water':'water annual-water'}>
    <div className="ends">
      <strong>Yamuna · Annual water quality</strong>
      <label>Year <select value={date} onChange={e=>change(e.target.value)}>
        {years.map(y=><option key={y} value={y} disabled={!dates.includes(y)}>{y}{!dates.includes(y)&&' · unavailable'}</option>)}
      </select></label>
    </div>
    <p><a href={items[0].source} target="_blank" rel="noreferrer">NWMP via OGD India ↗</a> · {dates.at(-1)}–{dates[0]}</p>
    <p role="status">{items.length} of {items.length+missing.length} sites reported in {date}{!analytics&&' · '+items.filter(s=>s.position).length+' mapped'}.</p>
    {missing.length>0&&<p>No record for {date}: {missing.join('; ')}.</p>}
    <p>Annual ranges and means are not individual tests or a safety rating. Oxygen lows and average demand may reflect different days.</p>
    {analytics?<section className="sample-section">
      <label>Compare sites <select value={metric} onChange={e=>set(e.target.value)}>
        {Object.entries(metrics).map(([key,title])=><option key={key} value={key}>{title}</option>)}
      </select></label>
      <SiteBars key={date} items={items} read={s=>s[metric]} label={s=>value(s,metric)}
        details={s=><><b>Annual · {s.year}</b>{Object.entries(metrics).map(([key,title])=>
          <p key={key}>{title}: {value(s,key)}</p>)}</>}/>
    </section>:!active&&<>
      <p>Choose a site. Pins show approximate locations, not water safety.</p>
      {items.map(s=><button className="water-row" key={s.id} onClick={()=>choose(s)}>
        <Droplet size={17}/><span>{s.name}{!s.position&&<small>No corroborated map point</small>}</span><ChevronRight size={15}/>
      </button>)}
    </>}
    {!analytics&&active&&<button onClick={()=>choose(null)}>← All sites</button>}
    {(analytics?(simple?[]:items):active?[active]:[]).map(s=><section key={s.id}>
      <h3>{s.name} · {s.year}</h3>
      {analytics?Object.entries(metrics).map(([key,title])=><p key={key}>{title}<br/><strong>{value(s,key)}</strong></p>):
        <div className="annual-parameters">{Object.entries(metrics).map(([key,title])=>{
          const Icon=icons[key];
          return <div key={key}><Icon size={18} aria-hidden="true"/><span>{title}</span><strong>{value(s,key)}</strong></div>;
        })}</div>}
      {!analytics&&(s.reference?<a href={s.reference} target="_blank" rel="noreferrer">Map reference only · DPCC {s.mapName} ↗</a>:<p>No corroborated map point</p>)}
    </section>)}
  </div>;
}
